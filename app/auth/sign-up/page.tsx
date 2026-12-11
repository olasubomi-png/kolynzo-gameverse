import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";

export const metadata = { title: "Join KOLYNZO" };

export default function Page() {
  return (
    <div className="mx-auto max-w-md space-y-6 pb-8 pt-4">
      <div className="flex flex-col items-center text-center">
        <BrandLogo size="lg" />
        <h1 className="mt-4 text-2xl font-bold text-white">Join KOLYNZO</h1>
        <p className="mt-2 text-sm text-[#8a8a8a]">
          Different games, One passion, One community.
        </p>
        <p className="mt-3 text-xs text-[#c8c8c8]">Create-account layout only. No accounts are registered in Phase 1.</p>
      </div>

      <div className="space-y-4 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-6">
        <p className="rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-xs text-[#8a8a8a]">
          Authentication is not active yet. Forms are UI placeholders for Neon
          Auth integration.
        </p>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#c8c8c8]">Email</span>
          <input
            type="email"
            disabled
            placeholder="Coming soon"
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-sm text-white disabled:opacity-60"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#c8c8c8]">Password</span>
          <input
            type="password"
            disabled
            placeholder="Coming soon"
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-sm text-white disabled:opacity-60"
          />
        </label>
        <button
          type="button"
          disabled
          className="w-full rounded-full bg-[#FF3038]/50 px-4 py-2.5 text-sm font-semibold text-white"
        >
          Join KOLYNZO (soon)
        </button>
        <div className="grid gap-2">
          <button
            type="button"
            disabled
            className="w-full rounded-full border border-[#2a2a2a] px-4 py-2 text-sm text-[#8a8a8a]"
          >
            Continue with Google (soon)
          </button>
          <button
            type="button"
            disabled
            className="w-full rounded-full border border-[#2a2a2a] px-4 py-2 text-sm text-[#8a8a8a]"
          >
            Continue with Discord (soon)
          </button>
        </div>
      </div>

      <p className="text-center text-sm text-[#8a8a8a]">
        <Link href="/" className="text-[#FF3038] hover:text-white">
          Back to home
        </Link>
      </p>
    </div>
  );
}
