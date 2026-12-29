"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { applyActionCode, confirmPasswordReset, verifyPasswordResetCode } from "firebase/auth";
import { SignInLogo } from "@/components/auth/SignInLogo";
import { auth } from "@/lib/firebase";

/**
 * Where the links in the emails for signing in lead: set a new password, confirm an
 * address. Firebase puts this page into its emails once it's the "action URL" of the
 * email templates. Until then, and for everything that isn't handled here, the links
 * lead to Firebase's own page.
 */
type Step =
  | { name: "checking" | "saved" | "confirmed" }
  | { name: "password"; code: string; email: string }
  | { name: "failed"; reason: string };

const REASONS: Record<string, string> = {
  "auth/expired-action-code": "This link has expired.",
  "auth/invalid-action-code": "This link was already used, or a newer email has replaced it.",
  "auth/user-disabled": "This account has been disabled.",
  "auth/user-not-found": "This account doesn't exist anymore.",
  "auth/weak-password": "The password must have at least 6 characters.",
  "auth/network-request-failed": "No connection. Please try again.",
};
const reasonOf = (err: unknown) =>
  REASONS[(err as { code?: string }).code ?? ""] ?? "Something went wrong. Please try again.";
/** The link is still good after these. */
const canRetry = (err: unknown) => /weak-password|network-request-failed/.test((err as { code?: string }).code ?? "");

const BUTTON =
  "block w-full rounded-lg bg-fab-gold py-2.5 text-center font-semibold text-fab-bg transition-colors hover:bg-fab-gold-light disabled:opacity-50";

export default function EmailLinkPage() {
  const [step, setStep] = useState<Step>({ name: "checking" });
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    // A link works once: never open it a second time
    if (started.current) return;
    started.current = true;
    const query = new URLSearchParams(window.location.search);
    const code = query.get("oobCode") ?? "";
    const mode = query.get("mode");
    const failed = (err: unknown) => setStep({ name: "failed", reason: reasonOf(err) });
    if (!code || !mode) setStep({ name: "failed", reason: "This link isn't complete. Please open it from the email." });
    else if (mode === "resetPassword")
      verifyPasswordResetCode(auth, code).then((email) => setStep({ name: "password", code, email }), failed);
    else if (mode === "verifyEmail") applyActionCode(auth, code).then(() => setStep({ name: "confirmed" }), failed);
    else window.location.replace(`https://${auth.config.authDomain}/__/auth/action${window.location.search}`);
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (step.name !== "password") return;
    setError("");
    setSaving(true);
    try {
      await confirmPasswordReset(auth, step.code, password);
      setStep({ name: "saved" });
    } catch (err) {
      if (canRetry(err)) setError(reasonOf(err));
      else setStep({ name: "failed", reason: reasonOf(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center">
      <div className="w-full max-w-sm">
        <SignInLogo />
        <div role="status" className="space-y-4 text-center text-sm text-fab-muted">
          {step.name === "checking" && <p>Checking your link…</p>}
          {step.name === "saved" && (
            <>
              <h1 className="text-lg font-bold text-fab-text">Your new password is saved</h1>
              <Link href="/login" className={BUTTON}>
                Sign in
              </Link>
            </>
          )}
          {step.name === "confirmed" && (
            <>
              <h1 className="text-lg font-bold text-fab-text">Your email address is confirmed</h1>
              <Link href="/" className={BUTTON}>
                Go to FaB Stats
              </Link>
            </>
          )}
          {step.name === "failed" && (
            <>
              <h1 className="text-lg font-bold text-fab-text">{step.reason}</h1>
              <p>
                If you wanted a new password, enter your email address on the sign-in page and choose “Forgot
                password?”.
              </p>
              <Link href="/login" className={BUTTON}>
                To the sign-in page
              </Link>
            </>
          )}
        </div>
        {step.name === "password" && (
          <form onSubmit={save} className="space-y-4">
            <h1 className="text-center text-lg font-bold text-fab-text">Choose a new password</h1>
            <div>
              <label htmlFor="email" className="mb-1 block text-sm text-fab-muted">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="username"
                readOnly
                value={step.email}
                className="w-full rounded-lg border border-fab-border bg-fab-surface px-3 py-2 text-fab-muted focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="password" className="mb-1 block text-sm text-fab-muted">
                New password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-fab-border bg-fab-surface px-3 py-2 text-fab-text focus:border-fab-gold focus:outline-none"
                placeholder="At least 6 characters"
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-fab-loss">
                {error}
              </p>
            )}
            <button type="submit" disabled={saving} className={BUTTON}>
              {saving ? "Saving…" : "Save password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
