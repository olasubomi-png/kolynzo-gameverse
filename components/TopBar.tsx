"use client";

import Link from "next/link";
import { Bell, Search, User } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

export function TopBar() {
  return (
    <header className="sticky top-0 z-30 border-b border-[#2a2a2a] bg-[#090909]/95 backdrop-blur">
      <div className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
        <div className="lg:hidden">
          <BrandLogo size="sm" />
        </div>

        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a8a8a]"
            aria-hidden
          />
          <input
            type="search"
            placeholder="Search games, creators, communities…"
            className="w-full rounded-full border border-[#2a2a2a] bg-[#121212] py-2 pl-9 pr-3 text-sm text-white placeholder:text-[#8a8a8a] outline-none focus:border-[#FF3038]/60"
            aria-label="Search"
          />
        </div>

        <button
          type="button"
          className="rounded-full border border-[#2a2a2a] p-2 text-[#c8c8c8] hover:border-[#FF3038]/50 hover:text-white"
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" />
        </button>

        <button
          type="button"
          className="hidden rounded-full border border-[#2a2a2a] p-2 text-[#c8c8c8] hover:border-[#FF3038]/50 hover:text-white sm:inline-flex"
          aria-label="Profile"
          title="Sign in required — auth coming later"
        >
          <User className="h-4 w-4" />
        </button>

        <Link
          href="/auth/sign-in"
          className="rounded-full bg-[#FF3038] px-3 py-1.5 text-sm font-semibold text-white glow-red-sm hover:bg-[#c41e26]"
        >
          Sign in
        </Link>
      </div>
    </header>
  );
}
