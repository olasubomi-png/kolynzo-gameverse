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

const ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/create", label: "Create", icon: Plus, create: true },
  { href: "/messages", label: "Inbox", icon: MessageSquare },
  { href: "/account", label: "Profile", icon: User },
] as const;

export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[#2a2a2a] bg-[#090909]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <ul className="grid grid-cols-5">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href) ||
                (item.href === "/account" && pathname.startsWith("/u/"));
          const isCreate = "create" in item && item.create;

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`flex flex-col items-center gap-0.5 px-1 py-2 text-[10px] font-medium ${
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
                  <Icon
                    className={`h-5 w-5 ${active ? "text-[#FF3038]" : ""}`}
                    aria-hidden
                  />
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
