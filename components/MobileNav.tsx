"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Compass,
  Home,
  Plus,
  User,
} from "lucide-react";

type Props = {
  profileUsername?: string | null;
  unreadNotifications?: number;
};

export function MobileNav({
  profileUsername = null,
  unreadNotifications = 0,
}: Props) {
  const pathname = usePathname();

  const profileHref = profileUsername
    ? `/u/${profileUsername}`
    : "/auth/sign-in";

  const items = [
    { href: "/", label: "Home", icon: Home },
    { href: "/discover", label: "Discover", icon: Compass },
    { href: "/create", label: "Create", icon: Plus, create: true as const },
    {
      href: profileUsername ? "/notifications" : "/auth/sign-in",
      label: "Inbox",
      icon: Bell,
      inbox: true as const,
    },
    { href: profileHref, label: "Profile", icon: User, profile: true as const },
  ];

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[#2a2a2a] bg-[#090909]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <ul className="grid grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          const isCreate = "create" in item && item.create;
          const isProfile = "profile" in item && item.profile;
          const isInbox = "inbox" in item && item.inbox;

          let active = false;
          if (item.href === "/") {
            active = pathname === "/";
          } else if (isProfile) {
            active =
              pathname.startsWith("/u/") || pathname.startsWith("/account");
          } else if (isInbox) {
            active = pathname.startsWith("/notifications");
          } else {
            active = pathname.startsWith(item.href);
          }

          return (
            <li key={item.label}>
              <Link
                href={item.href}
                className={`relative flex flex-col items-center gap-0.5 px-1 py-2 text-[10px] font-medium ${
                  isCreate
                    ? "text-white"
                    : active
                      ? "text-[#FF3038]"
                      : "text-[#8a8a8a]"
                }`}
              >
                {isCreate ? (
                  <span className="flex h-8 w-10 items-center justify-center rounded-lg bg-[#FF3038] shadow-[0_0_12px_rgba(255,48,56,0.45)]">
                    <Icon className="h-5 w-5 text-white" aria-hidden />
                  </span>
                ) : (
                  <span className="relative">
                    <Icon
                      className={`h-5 w-5 ${active ? "text-[#FF3038]" : ""}`}
                      aria-hidden
                    />
                    {isInbox && unreadNotifications > 0 ? (
                      <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF3038] px-0.5 text-[9px] font-bold text-white">
                        {unreadNotifications > 99
                          ? "99+"
                          : unreadNotifications}
                      </span>
                    ) : null}
                  </span>
                )}
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
