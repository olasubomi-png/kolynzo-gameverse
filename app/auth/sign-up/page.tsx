"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { authClient } from "@/lib/auth/client";
import { signUpWithEmail } from "./actions";

export default function SignUpPage() {
  const [state, formAction, isPending] = useActionState(signUpWithEmail, null);
  const [showPassword, setShowPassword] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  async function onGoogle() {
    setGoogleError(null);
    setGoogleBusy(true);
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
      });
      if (error) {
        setGoogleError(error.message || "Google sign-in failed.");
        setGoogleBusy(false);
      }
    } catch {
      setGoogleError("Google sign-in could not start.");
      setGoogleBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6 pb-8 pt-4">
      <div className="flex flex-col items-center text-center">
        <BrandLogo size="lg" />
        <h1 className="mt-4 text-2xl font-bold text-white">Join KOLYNZO</h1>
        <p className="mt-2 text-sm text-[#8a8a8a]">
          Different games, One passion, One community.
        </p>
      </div>

      <form
        action={formAction}
        className="space-y-4 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-6"
      >
        {(state?.error || googleError) && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {state?.error || googleError}
          </div>
        )}

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#c8c8c8]">
            Display name
          </span>
          <input
            name="name"
            type="text"
            required
            autoComplete="name"
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2.5 text-sm text-white outline-none focus:border-[#FF3038]/60"
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#c8c8c8]">
            Username (optional)
          </span>
          <input
            name="username"
            type="text"
            autoComplete="username"
            pattern="[a-zA-Z0-9_]{3,20}"
            title="3–20 letters, numbers, or underscores"
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2.5 text-sm text-white outline-none focus:border-[#FF3038]/60"
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#c8c8c8]">Email</span>
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2.5 text-sm text-white outline-none focus:border-[#FF3038]/60"
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#c8c8c8]">Password</span>
          <div className="relative">
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              autoComplete="new-password"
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
        </label>

        <button
          type="submit"
          disabled={isPending}
          className="w-full rounded-full bg-[#FF3038] px-4 py-2.5 text-sm font-semibold text-white glow-red-sm hover:bg-[#c41e26] disabled:opacity-60"
        >
          {isPending ? "Creating account…" : "Create account"}
        </button>

        <div className="relative py-2 text-center text-xs text-[#8a8a8a]">
          <span className="bg-[#121212] px-2">OR CONTINUE WITH</span>
          <div className="absolute inset-x-0 top-1/2 -z-10 border-t border-[#2a2a2a]" />
        </div>

        <button
          type="button"
          onClick={() => void onGoogle()}
          disabled={googleBusy}
          className="w-full rounded-full border border-[#2a2a2a] bg-white px-4 py-2.5 text-sm font-semibold text-[#090909] hover:bg-[#f0f0f0] disabled:opacity-60"
        >
          {googleBusy ? "Redirecting…" : "Continue with Google"}
        </button>
      </form>

      <p className="text-center text-sm text-[#8a8a8a]">
        Already have an account?{" "}
        <Link href="/auth/sign-in" className="font-medium text-[#FF3038] hover:text-white">
          Sign in
        </Link>
      </p>
    </div>
  );
}
