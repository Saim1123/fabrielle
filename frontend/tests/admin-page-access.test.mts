import assert from "node:assert/strict";
import test from "node:test";

import { resolveAdminPageAccess } from "../lib/admin-page-access.mts";

test("maps unauthenticated page access to the login flow", async () => {
  const access = await resolveAdminPageAccess(async () => ({
    ok: false,
    response: new Response(null, { status: 401 }),
  }));

  assert.deepEqual(access, { kind: "login-required" });
});

test("forbids authenticated users without admin access", async () => {
  const access = await resolveAdminPageAccess(async () => ({
    ok: false,
    response: new Response(null, { status: 403 }),
  }));

  assert.deepEqual(access, { kind: "forbidden" });
});

test("allows an active administrator returned by requireAdmin", async () => {
  const user = { id: "admin-1", role: "ADMIN", isActive: true };
  const access = await resolveAdminPageAccess(async () => ({ ok: true, user }));

  assert.deepEqual(access, { kind: "allowed", user });
});

test("fails closed when authorization is unavailable", async () => {
  assert.deepEqual(
    await resolveAdminPageAccess(async () => ({
      ok: false,
      response: new Response(null, { status: 500 }),
    })),
    { kind: "unavailable" },
  );
  assert.deepEqual(
    await resolveAdminPageAccess(async () => {
      throw new Error("internal details");
    }),
    { kind: "unavailable" },
  );
});
