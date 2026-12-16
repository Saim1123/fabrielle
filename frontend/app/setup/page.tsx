import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";

import LoginForm from "@/app/login/login-form";
import { prisma } from "@/lib/prisma";
import { getInitialSetupEnvironment, resolveInitialSetupState } from "@/lib/initial-setup.mts";

export const metadata: Metadata = {
  title: "Initial account setup | Fabrielle",
  description: "Create Fabrielle’s first account through the restricted Google setup flow.",
  robots: { index: false, follow: false },
};

const stateCopy = {
  disabled: {
    title: "Setup is disabled.",
    message: "Initial account setup is not enabled for this deployment.",
  },
  "already-initialized": {
    title: "Setup is complete.",
    message: "An account already exists. Sign in through the admin login page.",
  },
  misconfigured: {
    title: "Setup is unavailable.",
    message: "The required server configuration for initial setup is incomplete.",
  },
  unavailable: {
    title: "Setup status could not be checked.",
    message: "Please try again when the account service is available.",
  },
} as const;

export default function InitialSetupPage() {
  return (
    <main className="admin-login-root">
      <section className="admin-login-card" aria-labelledby="initial-setup-title">
        <Link className="admin-login-brand" href="/" aria-label="Fabrielle home">
          FABRIELLE
        </Link>
        <p className="admin-page-kicker">One-time account setup</p>
        <Suspense fallback={<p className="admin-login-copy" role="status">Checking setup availability…</p>}>
          <InitialSetupStatus />
        </Suspense>
      </section>
    </main>
  );
}

async function InitialSetupStatus() {
  await connection();
  const state = await resolveInitialSetupState(() => prisma.user.count(), getInitialSetupEnvironment());

  if (state !== "ready") {
    return (
      <>
        <h1 className="admin-login-title" id="initial-setup-title">{stateCopy[state].title}</h1>
        <p className="admin-login-copy">{stateCopy[state].message}</p>
        {state === "already-initialized" ? (
          <Link className="admin-login-submit admin-login-submit--link" href="/login">
            Go to admin sign in
          </Link>
        ) : null}
      </>
    );
  }

  return (
    <>
      <h1 className="admin-login-title" id="initial-setup-title">Create the first account.</h1>
      <p className="admin-login-copy">
        Continue with the Google account configured for initial setup. The account is created as a customer; administrator access is granted separately in PostgreSQL.
      </p>
      <LoginForm
        callbackURL="/setup/complete"
        errorCallbackURL="/setup?error=google"
        googleConfigured
        initialSetup
      />
      <p className="admin-login-footnote">
        This route closes after the first account is created. No role can be selected during sign-in.
      </p>
    </>
  );
}
