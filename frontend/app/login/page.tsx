import type { Metadata } from "next";
import Link from "next/link";

import LoginForm from "@/app/login/login-form";
import { getInitialSetupEnvironment, isGoogleOAuthConfigured } from "@/lib/initial-setup.mts";

import "../admin/admin.css";

export const metadata: Metadata = {
  title: "Sign in | Fabrielle",
  description: "Sign in to the Fabrielle administration workspace.",
};

export default function LoginPage() {
  const googleConfigured = isGoogleOAuthConfigured(getInitialSetupEnvironment());

  return (
    <main className="admin-login-root">
      <section className="admin-login-card" aria-labelledby="admin-login-title">
        <Link className="admin-login-brand" href="/" aria-label="Fabrielle home">
          FABRIELLE
        </Link>
        <p className="admin-page-kicker">Atelier administration</p>
        <h1 className="admin-login-title" id="admin-login-title">
          Welcome back.
        </h1>
        <p className="admin-login-copy">
          Sign in with your administrator account to continue.
        </p>
        <LoginForm
          callbackURL="/admin"
          errorCallbackURL="/login?error=google"
          googleConfigured={googleConfigured}
        />
        <p className="admin-login-footnote">
          Administrator access is provisioned by the Fabrielle team.
        </p>
      </section>
    </main>
  );
}
