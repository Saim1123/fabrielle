import "server-only";

import { headers } from "next/headers";
import { NextResponse } from "next/server";

import type { UserRole } from "@/app/generated/prisma/enums";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  ADMIN_ROLES,
  evaluateAuthorization,
  type AuthorizationUser,
} from "@/lib/authorization-policy.mts";

export type AuthorizationResult =
  | { ok: true; user: AuthorizationUser }
  | { ok: false; response: NextResponse };

function reject(status: 401 | 403 | 500, message: string): AuthorizationResult {
  return {
    ok: false,
    response: NextResponse.json({ error: message }, { status }),
  };
}

async function authorizeCurrentUser(
  allowedRoles?: readonly UserRole[],
): Promise<AuthorizationResult> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    const sessionUserId = session?.user.id ?? null;
    const databaseUser = sessionUserId
      ? await prisma.user.findUnique({
          where: { id: sessionUserId },
          select: { id: true, role: true, isActive: true },
        })
      : null;

    const decision = evaluateAuthorization(
      sessionUserId,
      databaseUser,
      allowedRoles,
    );

    if (!decision.ok) return reject(decision.status, decision.error);
    return decision;
  } catch {
    return reject(500, "Authorization check failed");
  }
}

export function requireAuthenticatedUser(): Promise<AuthorizationResult> {
  return authorizeCurrentUser();
}

export function requireRole(role: UserRole): Promise<AuthorizationResult> {
  return authorizeCurrentUser([role]);
}

export function requireAdmin(): Promise<AuthorizationResult> {
  return authorizeCurrentUser(ADMIN_ROLES);
}
