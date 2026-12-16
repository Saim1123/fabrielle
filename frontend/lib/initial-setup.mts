import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const INITIAL_SETUP_COOKIE_NAME = "fabrielle_initial_setup";
export const INITIAL_SETUP_COOKIE_PATH = "/api/auth";
export const INITIAL_SETUP_TOKEN_TTL_SECONDS = 5 * 60;

export type InitialSetupEnvironment = {
  ENABLE_INITIAL_SETUP?: string;
  INITIAL_SETUP_EMAIL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  BETTER_AUTH_SECRET?: string;
};

export function getInitialSetupEnvironment(environment: NodeJS.ProcessEnv = process.env): InitialSetupEnvironment {
  return {
    ENABLE_INITIAL_SETUP: environment.ENABLE_INITIAL_SETUP,
    INITIAL_SETUP_EMAIL: environment.INITIAL_SETUP_EMAIL,
    GOOGLE_CLIENT_ID: environment.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: environment.GOOGLE_CLIENT_SECRET,
    BETTER_AUTH_SECRET: environment.BETTER_AUTH_SECRET,
  };
}

export type InitialSetupState =
  | "ready"
  | "disabled"
  | "already-initialized"
  | "misconfigured"
  | "unavailable";

export function getGoogleOAuthCredentials(environment: InitialSetupEnvironment) {
  const clientId = environment.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = environment.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function isGoogleOAuthConfigured(environment: InitialSetupEnvironment): boolean {
  return getGoogleOAuthCredentials(environment) !== null;
}

export function isSameOriginRequest(origin: string | null, requestUrl: string): boolean {
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(requestUrl).origin;
  } catch {
    return false;
  }
}

export async function resolveInitialSetupState(
  countUsers: () => Promise<number>,
  environment: InitialSetupEnvironment,
): Promise<InitialSetupState> {
  if (environment.ENABLE_INITIAL_SETUP !== "true") return "disabled";

  let existingUserCount: number;
  try {
    existingUserCount = await countUsers();
  } catch {
    return "unavailable";
  }

  if (existingUserCount > 0) return "already-initialized";

  const allowedEmail = environment.INITIAL_SETUP_EMAIL?.trim();
  if (
    !allowedEmail ||
    !allowedEmail.includes("@") ||
    !getGoogleOAuthCredentials(environment) ||
    !environment.BETTER_AUTH_SECRET?.trim()
  ) {
    return "misconfigured";
  }

  return "ready";
}

export function createInitialSetupToken(secret: string, now = Date.now()): string {
  const payload = `${now + INITIAL_SETUP_TOKEN_TTL_SECONDS * 1000}.${randomBytes(18).toString("base64url")}`;
  const encodedPayload = Buffer.from(payload).toString("base64url");
  const signature = createHmac("sha256", secret).update(encodedPayload).digest("base64url");
  return `${encodedPayload}.${signature}`;
}

export function verifyInitialSetupToken(token: string, secret: string, now = Date.now()): boolean {
  const [encodedPayload, suppliedSignature, extra] = token.split(".");
  if (!encodedPayload || !suppliedSignature || extra !== undefined) return false;

  const expectedSignature = createHmac("sha256", secret).update(encodedPayload).digest();
  let actualSignature: Buffer;
  try {
    actualSignature = Buffer.from(suppliedSignature, "base64url");
  } catch {
    return false;
  }
  if (actualSignature.length !== expectedSignature.length || !timingSafeEqual(actualSignature, expectedSignature)) {
    return false;
  }

  try {
    const payload = Buffer.from(encodedPayload, "base64url").toString("utf8");
    const [expiryText, nonce, extraPayload] = payload.split(".");
    const expiresAt = Number(expiryText);
    return Boolean(nonce) && extraPayload === undefined && Number.isSafeInteger(expiresAt) && expiresAt > now;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readCookie(cookieHeader: string, cookieName: string): string | null {
  for (const cookie of cookieHeader.split(";")) {
    const separator = cookie.indexOf("=");
    if (separator < 0 || cookie.slice(0, separator).trim() !== cookieName) continue;
    return cookie.slice(separator + 1).trim();
  }
  return null;
}

function getRequestCookie(context: unknown): string | null {
  if (!isRecord(context) || !isRecord(context.request)) return null;
  const headers = context.request.headers;
  if (!isRecord(headers) || typeof headers.get !== "function") return null;
  const value = (headers.get as (name: string) => unknown).call(headers, "cookie");
  return typeof value === "string" ? value : null;
}

function getProviderFromAuthContext(context: unknown): string | null {
  if (!isRecord(context)) return null;
  const path = typeof context.path === "string" ? context.path : "";
  const body = isRecord(context.body) ? context.body : null;
  const params = isRecord(context.params) ? context.params : null;

  if (path.endsWith("/sign-in/social")) {
    return typeof body?.provider === "string" ? body.provider : null;
  }

  if (path.includes("/callback/")) {
    if (typeof params?.id === "string") return params.id;
    const request = isRecord(context.request) ? context.request : null;
    const url = typeof request?.url === "string" ? request.url : "";
    try {
      const segments = new URL(url).pathname.split("/").filter(Boolean);
      const callbackIndex = segments.lastIndexOf("callback");
      return callbackIndex >= 0 ? segments[callbackIndex + 1] ?? null : null;
    } catch {
      return null;
    }
  }

  return null;
}

export type InitialGoogleUserInput = {
  id?: string;
  email?: string;
  emailVerified?: boolean;
  [key: string]: unknown;
};

export function authorizeInitialGoogleUserCreation(input: {
  user: InitialGoogleUserInput;
  context: unknown;
  existingUserCount: number;
  environment: InitialSetupEnvironment;
  now?: number;
}): { ok: true; data: InitialGoogleUserInput & { role: "CUSTOMER"; isActive: true } } | { ok: false } {
  const { user, context, existingUserCount, environment, now = Date.now() } = input;
  const expectedEmail = environment.INITIAL_SETUP_EMAIL?.trim().toLowerCase();
  const actualEmail = user.email?.trim().toLowerCase();
  const secret = environment.BETTER_AUTH_SECRET;
  const provider = getProviderFromAuthContext(context);
  const cookieHeader = getRequestCookie(context);
  const setupToken = cookieHeader ? readCookie(cookieHeader, INITIAL_SETUP_COOKIE_NAME) : null;

  if (
    environment.ENABLE_INITIAL_SETUP !== "true" ||
    existingUserCount !== 0 ||
    !expectedEmail ||
    !actualEmail ||
    expectedEmail !== actualEmail ||
    user.emailVerified !== true ||
    provider !== "google" ||
    !secret ||
    !setupToken ||
    !verifyInitialSetupToken(setupToken, secret, now)
  ) {
    return { ok: false };
  }

  return {
    ok: true,
    data: { ...user, role: "CUSTOMER", isActive: true },
  };
}
