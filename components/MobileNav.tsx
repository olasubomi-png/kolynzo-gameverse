"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  Home,
  MessageSquare,
  Plus,
  User,
} from "lucide-react";

type Props = {
  profileUsername?: string | null;
  /** When true, Home points at /feed (primary signed-in experience). */
  signedIn?: boolean;
  unreadMessages?: number;
};

export function MobileNav({
  profileUsername = null,
  signedIn = false,
  unreadMessages = 0,
}: Props) {
  const pathname = usePathname();

  const homeHref = signedIn ? "/feed" : "/";
  const profileHref = profileUsername
    ? `/u/${profileUsername}`
    : "/auth/sign-in";

  const items = [
    { href: homeHref, label: "Home", icon: Home, home: true as const },
    { href: "/discover", label: "Discover", icon: Compass },
    { href: "/create", label: "Create", icon: Plus, create: true as const },
    {
      href: "/messages",
      label: "Inbox",
      icon: MessageSquare,
      messages: true as const,
    },
    { href: profileHref, label: "Profile", icon: User, profile: true as const },
  ];

  // On /feed the nav overlays the full-screen video (TikTok-style):
  // transparent with a legibility gradient instead of a solid bar.
  const immersive = pathname === "/feed";

  return (
    <nav
      className={`fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)] lg:hidden ${
        immersive
          ? "bg-gradient-to-t from-black/70 via-black/30 to-transparent"
          : "border-t border-[#2a2a2a] bg-[#090909]/95 backdrop-blur"
      }`}
    >
      <ul className="grid grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          const isCreate = "create" in item && item.create;
          const isProfile = "profile" in item && item.profile;
          const isMessages = "messages" in item && item.messages;
          const isHome = "home" in item && item.home;

          let active = false;
          if (isHome) {
            active =
              pathname === "/" ||
              pathname.startsWith("/feed");
          } else if (isProfile) {
            active =
              pathname.startsWith("/u/") || pathname.startsWith("/account");
          } else if (isMessages) {
            active = pathname.startsWith("/messages");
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
                      : immersive
                        ? "text-white/85 drop-shadow"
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
                    {isMessages && unreadMessages > 0 ? (
                      <span className="absolute -right-2.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF3038] px-0.5 text-[9px] font-bold text-white">
                        {unreadMessages > 99 ? "99+" : unreadMessages}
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
