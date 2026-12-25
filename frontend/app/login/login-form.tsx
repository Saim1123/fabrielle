"use client";

import { useState } from "react";

import { authClient } from "@/lib/auth-client";

type GoogleSignInButtonProps = {
  callbackURL: string;
  errorCallbackURL: string;
  googleConfigured: boolean;
};

export default function LoginForm({
  callbackURL,
  errorCallbackURL,
  googleConfigured,
}: GoogleSignInButtonProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function startGoogleSignIn() {
    if (pending || !googleConfigured) return;
    setPending(true);
    setError("");

    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL,
        errorCallbackURL,
      });

      if (result.error) {
        setError("Google sign-in could not be started. Please try again.");
        setPending(false);
      }
    } catch {
      setError("Sign-in is temporarily unavailable. Please try again.");
      setPending(false);
    }
  }

  if (!googleConfigured) {
    return <p className="admin-login-error" role="status">Google sign-in is not configured for this deployment.</p>;
  }

  return (
    <div className="admin-login-form">
      {error ? <p className="admin-login-error" role="alert">{error}</p> : null}
      <button
        className="admin-login-submit"
        type="button"
        disabled={pending}
        onClick={() => void startGoogleSignIn()}
      >
        {pending ? "Connecting to Google…" : "Continue with Google"}
      </button>
    </div>
  );
}
