import type { Metadata } from "next";
import Link from "next/link";

import LoginForm from "@/app/login/login-form";
import { Spotlight } from "@/components/ui/spotlight-new";
import { getInitialSetupEnvironment, isGoogleOAuthConfigured } from "@/lib/initial-setup.mts";

import "../admin/admin.css";
import "./login.css";

export const metadata: Metadata = {
  title: "Sign in | Fabrielle",
  description: "Sign in to the Fabrielle administration workspace.",
};

export default function LoginPage() {
  const googleConfigured = isGoogleOAuthConfigured(getInitialSetupEnvironment());

  return (
    <main className="admin-login-root">
      <Spotlight
        gradientFirst="radial-gradient(ellipse, rgb(142 36 84 / 12%), transparent 70%)"
        gradientSecond="radial-gradient(ellipse, rgb(142 36 84 / 7%), transparent 75%)"
        gradientThird="radial-gradient(ellipse, rgb(142 36 84 / 5%), transparent 75%)"
        xOffset={0}
      />
      <section className="admin-login-card" aria-labelledby="admin-login-title">
        <Link className="admin-login-brand" href="/" aria-label="Fabrielle home">
          Fabrielle
        </Link>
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
