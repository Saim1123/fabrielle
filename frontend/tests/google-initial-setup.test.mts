import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";

import {
  authorizeInitialGoogleUserCreation,
  createInitialSetupToken,
  getGoogleOAuthCredentials,
  INITIAL_SETUP_COOKIE_NAME,
  isGoogleOAuthConfigured,
  isSameOriginRequest,
  resolveInitialSetupState,
  verifyInitialSetupToken,
  type InitialSetupEnvironment,
} from "../lib/initial-setup.mts";

const root = new URL("../", import.meta.url);
const now = 1_800_000_000_000;
const setupSecret = "test-only-signing-secret-not-for-production";
const readyEnvironment: InitialSetupEnvironment = {
  ENABLE_INITIAL_SETUP: "true",
  INITIAL_SETUP_EMAIL: "first-admin@example.com",
  GOOGLE_CLIENT_ID: "google-client-id",
  GOOGLE_CLIENT_SECRET: "google-client-secret",
  BETTER_AUTH_SECRET: setupSecret,
};

async function source(path: string): Promise<string> {
  return readFile(fileURLToPath(new URL(path, root)), "utf8");
}

function setupContext(provider = "google", token?: string) {
  const cookie = token ? `${INITIAL_SETUP_COOKIE_NAME}=${token}` : "";
  return {
    path: "/api/auth/sign-in/social",
    body: { provider },
    request: {
      url: "http://localhost:3000/api/auth/sign-in/social",
      headers: new Headers({ cookie }),
    },
  };
}

function setupCallbackContext(provider = "google", token?: string) {
  const cookie = token ? `${INITIAL_SETUP_COOKIE_NAME}=${token}` : "";
  return {
    path: "/api/auth/callback/:id",
    params: { id: provider },
    request: {
      url: `http://localhost:3000/api/auth/callback/${provider}`,
      headers: new Headers({ cookie }),
    },
  };
}

test("configures Google OAuth only when both server credentials exist", () => {
  assert.deepEqual(getGoogleOAuthCredentials(readyEnvironment), {
    clientId: "google-client-id",
    clientSecret: "google-client-secret",
  });
  assert.equal(isGoogleOAuthConfigured({ ...readyEnvironment, GOOGLE_CLIENT_SECRET: undefined }), false);
  assert.equal(getGoogleOAuthCredentials({ GOOGLE_CLIENT_ID: "only-client-id" }), null);
});

test("setup authorization requires a same-origin request", () => {
  assert.equal(isSameOriginRequest("http://localhost:3000", "http://localhost:3000/api/setup/authorize"), true);
  assert.equal(isSameOriginRequest("https://attacker.example", "http://localhost:3000/api/setup/authorize"), false);
  assert.equal(isSameOriginRequest(null, "http://localhost:3000/api/setup/authorize"), false);
});

test("allows setup only when enabled, configured, and the database has zero users", async () => {
  assert.equal(await resolveInitialSetupState(async () => 0, readyEnvironment), "ready");

  let countCalls = 0;
  const disabled = await resolveInitialSetupState(async () => { countCalls += 1; return 0; }, {
    ...readyEnvironment,
    ENABLE_INITIAL_SETUP: "false",
  });
  assert.equal(disabled, "disabled");
  assert.equal(countCalls, 0);

  assert.equal(await resolveInitialSetupState(async () => 1, readyEnvironment), "already-initialized");
  assert.equal(await resolveInitialSetupState(async () => 0, { ...readyEnvironment, INITIAL_SETUP_EMAIL: undefined }), "misconfigured");
  assert.equal(await resolveInitialSetupState(async () => { throw new Error("private database detail"); }, readyEnvironment), "unavailable");
});

test("creates a signed, expiring initial setup cookie token", () => {
  const token = createInitialSetupToken(setupSecret, now);
  assert.equal(verifyInitialSetupToken(token, setupSecret, now), true);
  assert.equal(verifyInitialSetupToken(token, setupSecret, now + 5 * 60 * 1000), false);
  assert.equal(verifyInitialSetupToken(`${token}x`, setupSecret, now), false);
  assert.equal(verifyInitialSetupToken(token, "different-secret", now), false);
});

test("a verified, allowlisted first Google account is created as CUSTOMER", () => {
  const token = createInitialSetupToken(setupSecret, now);
  const decision = authorizeInitialGoogleUserCreation({
    user: {
      name: "First Admin",
      email: "FIRST-ADMIN@example.com",
      emailVerified: true,
      role: "SUPER_ADMIN",
      isActive: false,
    },
    context: setupCallbackContext("google", token),
    existingUserCount: 0,
    environment: readyEnvironment,
    now,
  });

  assert.equal(decision.ok, true);
  if (!decision.ok) return;
  assert.equal(decision.data.role, "CUSTOMER");
  assert.equal(decision.data.isActive, true);
});

test("blocks OAuth registration without setup authorization, after setup, or for another account", () => {
  const token = createInitialSetupToken(setupSecret, now);
  const user = { name: "First Admin", email: "first-admin@example.com", emailVerified: true };
  const evaluate = (options: {
    context?: unknown;
    existingUserCount?: number;
    environment?: InitialSetupEnvironment;
    email?: string;
    emailVerified?: boolean;
  } = {}) => authorizeInitialGoogleUserCreation({
    user: { ...user, email: options.email ?? user.email, emailVerified: options.emailVerified ?? true },
    context: options.context ?? setupContext("google", token),
    existingUserCount: options.existingUserCount ?? 0,
    environment: options.environment ?? readyEnvironment,
    now,
  });

  assert.equal(evaluate().ok, true);
  assert.equal(evaluate({ context: setupContext("google") }).ok, false);
  assert.equal(evaluate({ context: setupCallbackContext("github", token) }).ok, false);
  assert.equal(evaluate({ existingUserCount: 1 }).ok, false);
  assert.equal(evaluate({ email: "someone-else@example.com" }).ok, false);
  assert.equal(evaluate({ emailVerified: false }).ok, false);
  assert.equal(evaluate({ environment: { ...readyEnvironment, ENABLE_INITIAL_SETUP: "false" } }).ok, false);
});

test("login uses Google only and the auth hook enforces CUSTOMER-only first-user creation", async () => {
  const [auth, login, setup, route] = await Promise.all([
    source("lib/auth.ts"),
    source("app/login/login-form.tsx"),
    source("app/setup/page.tsx"),
    source("app/api/setup/authorize/route.ts"),
  ]);

  assert.match(auth, /emailAndPassword:\s*\{\s*enabled:\s*false\s*\}/);
  assert.match(auth, /socialProviders:\s*\{\s*google:/);
  assert.match(auth, /databaseHooks:\s*\{\s*user:\s*\{/);
  assert.match(auth, /authorizeInitialGoogleUserCreation/);
  assert.match(login, /authClient\.signIn\.social\(\{[\s\S]*provider:\s*"google"/);
  assert.doesNotMatch(login, /signIn\.email/);
  assert.match(setup, /resolveInitialSetupState/);
  assert.match(route, /prisma\.user\.count\(\)/);
});

test("initial setup SQL documentation targets the existing PostgreSQL schema", async () => {
  const docs = await source("docs/google-oauth-setup.md");
  assert.match(docs, /http:\/\/localhost:3000\/api\/auth\/callback\/google/);
  assert.match(docs, /UPDATE "users"/);
  assert.match(docs, /'SUPER_ADMIN'::"UserRole"/);
  assert.match(docs, /lower\("email"\).*saimtahir3211@gmail\.com/);
  assert.match(docs, /application does not execute it/);
});
