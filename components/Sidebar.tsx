"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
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
} as const;

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden h-dvh w-60 shrink-0 flex-col border-r border-[#2a2a2a] bg-[#090909] lg:flex">
      <div className="flex items-center gap-2 border-b border-[#2a2a2a] px-4 py-4">
        <BrandLogo size="md" showWordmark />
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = ICONS[item.icon];
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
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
              <Icon
                className={`h-4 w-4 ${active ? "text-[#FF3038]" : ""}`}
                aria-hidden
              />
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
