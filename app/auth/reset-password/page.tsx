"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { authClient } from "@/lib/auth/client";

// Same minimum as sign-up (app/auth/sign-up).
const MIN_PASSWORD_LENGTH = 8;

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !token) return;
    setError(null);
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`
      );
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const { error: resetError } = await authClient.resetPassword({
        token,
        newPassword: password,
      });
      if (resetError) {
        setError(
          "This reset link is invalid or has expired. Request a new one below."
        );
        return;
      }
      setDone(true);
    } catch {
      setError(
        "This reset link is invalid or has expired. Request a new one below."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6 pb-8 pt-4">
      <div className="flex flex-col items-center text-center">
        <BrandLogo size="lg" />
        <h1 className="mt-4 text-2xl font-bold text-white">Reset password</h1>
        <p className="mt-2 text-sm text-[#8a8a8a]">
          Choose a new password for your KOLYNZO account.
        </p>
      </div>

      <div className="space-y-4 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-6">
        {done ? (
          <>
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-3 text-sm text-emerald-200">
              Your password has been reset. Sign in with your new password —
              for your security, you may need to sign in again on your other
              devices.
            </div>
            <Link
              href="/auth/sign-in"
              className="block w-full rounded-full bg-[#FF3038] px-4 py-2.5 text-center text-sm font-semibold text-white glow-red-sm hover:bg-[#c41e26]"
            >
              Sign in
            </Link>
          </>
        ) : !token ? (
          <>
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-3 text-sm text-red-200">
              This reset link is invalid or has expired. Reset links last 1
              hour — request a fresh one and use the newest email.
            </div>
            <Link
              href="/auth/forgot-password"
              className="block w-full rounded-full bg-[#FF3038] px-4 py-2.5 text-center text-sm font-semibold text-white glow-red-sm hover:bg-[#c41e26]"
            >
              Request a new reset link
            </Link>
          </>
        ) : (
          <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
            {error && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
                {error}
              </div>
            )}

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-[#c8c8c8]">
                New password
              </span>
              <div className="relative">
                <input
                  name="new-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2.5 pr-10 text-sm text-white outline-none focus:border-[#FF3038]/60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#8a8a8a] hover:text-white"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <span className="mt-1 block text-xs text-[#8a8a8a]">
                At least {MIN_PASSWORD_LENGTH} characters.
              </span>
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-[#c8c8c8]">
                Confirm new password
              </span>
              <input
                name="confirm-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2.5 text-sm text-white outline-none focus:border-[#FF3038]/60"
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-[#FF3038] px-4 py-2.5 text-sm font-semibold text-white glow-red-sm hover:bg-[#c41e26] disabled:opacity-60"
            >
              {busy ? "Resetting…" : "Reset password"}
            </button>

            <p className="text-center text-xs text-[#8a8a8a]">
              Link not working?{" "}
              <Link
                href="/auth/forgot-password"
                className="font-medium text-[#FF3038] hover:text-white"
              >
                Request a new reset link
              </Link>
            </p>
          </form>
        )}
      </div>

      <p className="text-center text-sm text-[#8a8a8a]">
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

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md pb-8 pt-4 text-center text-sm text-[#8a8a8a]">
          Loading…
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
