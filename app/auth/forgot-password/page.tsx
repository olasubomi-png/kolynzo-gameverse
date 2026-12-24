"use client";

import Link from "next/link";
import { useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { authClient } from "@/lib/auth/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      // Neutral response either way: never reveal whether an account
      // exists for this email (no email enumeration).
      await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: `${window.location.origin}/auth/reset-password`,
      });
    } catch {
      // Swallow errors for the same reason; the neutral message below
      // is shown regardless.
    } finally {
      setBusy(false);
      setSent(true);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6 pb-8 pt-4">
      <div className="flex flex-col items-center text-center">
        <BrandLogo size="lg" />
        <h1 className="mt-4 text-2xl font-bold text-white">Forgot password?</h1>
        <p className="mt-2 text-sm text-[#8a8a8a]">
          Enter the email you signed up with and we&apos;ll send you a link to
          reset your password.
        </p>
      </div>

      <form
        onSubmit={(e) => void onSubmit(e)}
        className="space-y-4 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-6"
      >
        {sent ? (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-3 text-sm text-emerald-200">
            If an account exists for that email, we&apos;ve sent a reset link.
            It expires in 1 hour — check your spam folder too.
          </div>
        ) : (
          <>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-[#c8c8c8]">
                Email
              </span>
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2.5 text-sm text-white outline-none focus:border-[#FF3038]/60"
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-[#FF3038] px-4 py-2.5 text-sm font-semibold text-white glow-red-sm hover:bg-[#c41e26] disabled:opacity-60"
            >
              {busy ? "Sending…" : "Send reset link"}
            </button>
          </>
        )}

        <p className="text-center text-xs text-[#8a8a8a]">
          Signed up with Google? You don&apos;t have a KOLYNZO password — use
          &ldquo;Continue with Google&rdquo; on the sign-in page instead.
        </p>
      </form>

      <p className="text-center text-sm text-[#8a8a8a]">
        Remembered it?{" "}
        <Link
          href="/auth/sign-in"
          className="font-medium text-[#FF3038] hover:text-white"
        >
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
