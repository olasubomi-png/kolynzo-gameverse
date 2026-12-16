"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Search } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

export function TopBar({
  authSlot,
  unreadNotifications = 0,
}: {
  authSlot: React.ReactNode;
  unreadNotifications?: number;
}) {
  const pathname = usePathname();
  const notifActive = pathname.startsWith("/notifications");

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

        <Link
          href="/notifications"
          className={`relative rounded-full border p-2 transition ${
            notifActive
              ? "border-[#FF3038]/50 text-[#FF3038]"
              : "border-[#2a2a2a] text-[#c8c8c8] hover:border-[#FF3038]/50 hover:text-white"
          }`}
          aria-label={
            unreadNotifications > 0
              ? `Notifications, ${unreadNotifications} unread`
              : "Notifications"
          }
        >
          <Bell className="h-4 w-4" />
          {unreadNotifications > 0 ? (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF3038] px-0.5 text-[9px] font-bold text-white">
              {unreadNotifications > 99 ? "99+" : unreadNotifications}
            </span>
          ) : null}
        </Link>

        {authSlot}
      </div>
    </header>
  );
}
