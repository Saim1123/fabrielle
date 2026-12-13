import type { UserRole } from "@/app/generated/prisma/enums";

export const ADMIN_ROLES = [
  "ADMIN",
  "SUPER_ADMIN",
] as const satisfies readonly UserRole[];

export type AuthorizationUser = {
  id: string;
  role: UserRole;
  isActive: boolean;
};

export type AuthorizationDecision =
  | { ok: true; user: AuthorizationUser }
  | { ok: false; status: 401 | 403; error: "Unauthorized" | "Forbidden" };

export function evaluateAuthorization(
  sessionUserId: string | null,
  databaseUser: AuthorizationUser | null,
  allowedRoles?: readonly UserRole[],
): AuthorizationDecision {
  if (!sessionUserId || !databaseUser || databaseUser.id !== sessionUserId) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  if (!databaseUser.isActive) {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  if (allowedRoles && !allowedRoles.includes(databaseUser.role)) {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  return { ok: true, user: databaseUser };
}
