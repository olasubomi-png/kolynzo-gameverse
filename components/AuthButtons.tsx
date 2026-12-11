"use client";

import Link from "next/link";
import { User } from "lucide-react";
import { authClient } from "@/lib/auth/client";

export function AuthButtons() {
  const session = authClient.useSession?.();
  const user = session?.data?.user;
  const pending = session?.isPending;

  if (pending) {
    return (
      <span className="hidden text-xs text-[#8a8a8a] sm:inline">…</span>
    );
  }

  if (user) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/account"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#2a2a2a] px-2.5 py-1.5 text-sm text-[#c8c8c8] hover:border-[#FF3038]/50 hover:text-white"
        >
          <User className="h-4 w-4" aria-hidden />
          <span className="hidden max-w-[8rem] truncate sm:inline">
            {user.name || user.email}
          </span>
        </Link>
      </div>
    );
  }

  return (
    <Link
      href="/auth/sign-in"
      className="rounded-full bg-[#FF3038] px-3 py-1.5 text-sm font-semibold text-white glow-red-sm hover:bg-[#c41e26]"
    >
      Sign in
    </Link>
  );
}
