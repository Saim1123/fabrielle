import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Account created | Fabrielle",
  description: "Your first Fabrielle account has been created.",
  robots: { index: false, follow: false },
};

export default function InitialSetupCompletePage() {
  return (
    <main className="admin-login-root">
      <section className="admin-login-card" aria-labelledby="setup-complete-title">
        <Link className="admin-login-brand" href="/" aria-label="Fabrielle home">
          FABRIELLE
        </Link>
        <p className="admin-page-kicker">Account created</p>
        <h1 className="admin-login-title" id="setup-complete-title">Your account is ready.</h1>
        <p className="admin-login-copy">
          Google sign-in created this account with the CUSTOMER role. Promote it to SUPER_ADMIN manually using the SQL in <code>docs/google-oauth-setup.md</code>, then open the admin workspace.
        </p>
        <Link className="admin-login-submit admin-login-submit--link" href="/admin">
          Continue to admin
        </Link>
        <p className="admin-login-footnote">
          Initial setup closes automatically after this first account exists. No administrator role was assigned during sign-in.
        </p>
      </section>
    </main>
  );
}
