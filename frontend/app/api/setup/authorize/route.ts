import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import {
  createInitialSetupToken,
  getInitialSetupEnvironment,
  INITIAL_SETUP_COOKIE_NAME,
  INITIAL_SETUP_COOKIE_PATH,
  INITIAL_SETUP_TOKEN_TTL_SECONDS,
  isSameOriginRequest,
  resolveInitialSetupState,
} from "@/lib/initial-setup.mts";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request.headers.get("origin"), request.url)) {
    return NextResponse.json({ error: "Initial setup is unavailable." }, { status: 403 });
  }

  const environment = getInitialSetupEnvironment();
  const state = await resolveInitialSetupState(() => prisma.user.count(), environment);

  if (state !== "ready") {
    const status = state === "unavailable" || state === "misconfigured" ? 503 : 409;
    return NextResponse.json({ error: "Initial setup is unavailable." }, { status });
  }

  const secret = environment.BETTER_AUTH_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: "Initial setup is unavailable." }, { status: 503 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(INITIAL_SETUP_COOKIE_NAME, createInitialSetupToken(secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: INITIAL_SETUP_COOKIE_PATH,
    maxAge: INITIAL_SETUP_TOKEN_TTL_SECONDS,
  });
  return response;
}
