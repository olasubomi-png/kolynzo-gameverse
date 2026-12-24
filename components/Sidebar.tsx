"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Compass,
  Home,
  MessageSquare,
  Radio,
  Store,
  Trophy,
  Users,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { NAV_ITEMS } from "@/lib/sample-data";

const ICONS = {
  home: Home,
  compass: Compass,
  radio: Radio,
  users: Users,
  message: MessageSquare,
  trophy: Trophy,
  store: Store,
  bell: Bell,
} as const;

export function Sidebar({
  unreadNotifications = 0,
  unreadMessages = 0,
}: {
  unreadNotifications?: number;
  unreadMessages?: number;
}) {
  const pathname = usePathname();

  const items = [
    ...NAV_ITEMS.slice(0, 4),
    {
      href: "/notifications",
      label: "Notifications",
      icon: "bell" as const,
    },
    ...NAV_ITEMS.slice(4),
  ];

  return (
    <aside className="hidden h-dvh w-60 shrink-0 flex-col border-r border-[#2a2a2a] bg-[#090909] lg:flex">
      <div className="flex items-center gap-2 border-b border-[#2a2a2a] px-4 py-4">
        <BrandLogo size="md" showWordmark />
      </div>
      <div className="px-3 pt-4">
        <Link
          href="/live/go"
          className="block rounded-full bg-[#FF3038] px-4 py-2.5 text-center text-sm font-bold text-white shadow-[0_0_16px_rgba(255,48,56,0.45)] transition hover:bg-[#c41e26]"
        >
          ● Go Live
        </Link>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {items.map((item) => {
          const Icon = ICONS[item.icon as keyof typeof ICONS] || Home;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const isNotif = item.href === "/notifications";
          const badge = isNotif
            ? unreadNotifications
            : item.href === "/messages"
              ? unreadMessages
              : 0;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-[#1a1a1a] text-white glow-red-sm border border-[#FF3038]/40"
                  : "text-[#c8c8c8] hover:bg-[#121212] hover:text-white"
              }`}
            >
              <span className="relative">
                <Icon
                  className={`h-4 w-4 ${active ? "text-[#FF3038]" : ""}`}
                  aria-hidden
                />
                {badge > 0 ? (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF3038] px-0.5 text-[9px] font-bold text-white">
                    {badge > 99 ? "99+" : badge}
                  </span>
                ) : null}
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-[#2a2a2a] px-4 py-4">
        <p className="text-[10px] uppercase tracking-[0.14em] text-[#8a8a8a]">
          Different games, One passion, One community.
        </p>
      </div>
    </aside>
  );
}
