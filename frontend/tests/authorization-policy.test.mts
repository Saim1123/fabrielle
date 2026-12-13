import assert from "node:assert/strict";
import test from "node:test";

import {
  ADMIN_ROLES,
  evaluateAuthorization,
} from "../lib/authorization-policy.mts";

test("unauthenticated requests are unauthorized", () => {
  const result = evaluateAuthorization(null, null);

  assert.deepEqual(result, {
    ok: false,
    status: 401,
    error: "Unauthorized",
  });
});

test("inactive users are forbidden even with a valid session", () => {
  const user = { id: "user-1", role: "ADMIN" as const, isActive: false };
  const result = evaluateAuthorization(user.id, user, ["ADMIN"] as const);

  assert.deepEqual(result, {
    ok: false,
    status: 403,
    error: "Forbidden",
  });
});

test("customers cannot pass the admin role check", () => {
  const user = { id: "user-2", role: "CUSTOMER" as const, isActive: true };
  const result = evaluateAuthorization(user.id, user, ADMIN_ROLES);

  assert.deepEqual(result, {
    ok: false,
    status: 403,
    error: "Forbidden",
  });
});

test("active admins pass the admin role check", () => {
  const user = { id: "user-3", role: "ADMIN" as const, isActive: true };
  const result = evaluateAuthorization(user.id, user, ADMIN_ROLES);

  assert.deepEqual(result, { ok: true, user });
});

test("active super admins pass the admin role check", () => {
  const user = { id: "user-4", role: "SUPER_ADMIN" as const, isActive: true };
  const result = evaluateAuthorization(user.id, user, ADMIN_ROLES);

  assert.deepEqual(result, { ok: true, user });
});
