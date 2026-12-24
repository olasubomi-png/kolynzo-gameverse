"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { User } from "lucide-react";
import { authClient } from "@/lib/auth/client";

type SessionUser = {
  id?: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  username?: string | null;
};

type Props = {
  /** Server-resolved session user for correct first paint after login. */
  initialUser?: SessionUser | null;
};

export function AuthButtons({ initialUser = null }: Props) {
  const sessionState = authClient.useSession();
  const [user, setUser] = useState<SessionUser | null>(initialUser);
  const [loading, setLoading] = useState(!initialUser);

  // Prefer reactive client session when available
  useEffect(() => {
    const data = sessionState.data;
    if (sessionState.isPending) {
      setLoading(true);
      return;
    }
    if (data?.user) {
      setUser(data.user as SessionUser);
      setLoading(false);
      return;
    }
    // Explicit null session from client
    if (data === null || data === undefined) {
      // Fall through to one-shot getSession for reliability after server actions
      let cancelled = false;
      void (async () => {
        try {
          const result = await authClient.getSession();
          if (cancelled) return;
          const nextUser =
            (result as { data?: { user?: SessionUser } })?.data?.user ??
            (result as { user?: SessionUser })?.user ??
            null;
          setUser(nextUser);
        } catch {
          if (!cancelled) setUser(null);
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }
    setLoading(false);
  }, [sessionState.data, sessionState.isPending]);

  // Keep in sync when server passes a new initialUser after navigation
  useEffect(() => {
    if (initialUser) {
      setUser(initialUser);
      setLoading(false);
    }
  }, [initialUser]);

  if (loading) {
    return (
      <span
        className="inline-flex h-9 min-w-[4.5rem] items-center justify-center rounded-full border border-[#2a2a2a] px-3 text-xs text-[#8a8a8a]"
        aria-live="polite"
      >
        …
      </span>
    );
  }

  if (user) {
    const label = user.name || user.email || "Account";
    const profileHref = user.username ? `/u/${user.username}` : "/account";
    return (
      <div className="flex items-center gap-1.5">
        <Link
          href={profileHref}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#2a2a2a] px-2.5 py-1.5 text-sm text-[#c8c8c8] hover:border-[#FF3038]/50 hover:text-white"
          title={label}
        >
          <User className="h-4 w-4 shrink-0" aria-hidden />
          <span className="hidden max-w-[11rem] truncate sm:inline">{label}</span>
        </Link>
        <Link
          href="/account"
          className="hidden rounded-full border border-[#2a2a2a] px-2.5 py-1.5 text-xs text-[#8a8a8a] hover:text-white sm:inline"
        >
          Edit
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
