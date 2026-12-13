"use client";

import { useState, type FormEvent } from "react";

import { authClient } from "@/lib/auth-client";

export default function LoginForm({ callbackURL }: { callbackURL: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    try {
      const result = await authClient.signIn.email({ email, password });
      if (result.error) {
        setError("We could not sign you in with those details.");
        setPending(false);
        return;
      }

      window.location.assign(callbackURL);
    } catch {
      setError("Sign in is temporarily unavailable. Please try again.");
      setPending(false);
    }
  }

  return (
    <form className="admin-login-form" onSubmit={handleSubmit}>
      <label className="admin-login-field">
        Email address
        <input
          autoComplete="username"
          autoFocus
          name="email"
          type="email"
          required
        />
      </label>
      <label className="admin-login-field">
        Password
        <input
          autoComplete="current-password"
          name="password"
          type="password"
          required
        />
      </label>
      {error ? (
        <p className="admin-login-error" role="alert">
          {error}
        </p>
      ) : null}
      <button className="admin-login-submit" type="submit" disabled={pending}>
        {pending ? "Signing in" : "Sign in"}
      </button>
    </form>
  );
}
