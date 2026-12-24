"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bell, Flag, Heart, MessageCircle, Radio, Store, Trophy, UserPlus } from "lucide-react";
import type { NotificationItem } from "@/lib/notifications";

type Props = {
  initialItems: NotificationItem[];
  initialUnread: number;
};

export function NotificationsClient({ initialItems, initialUnread }: Props) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [unread, setUnread] = useState(initialUnread);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function markRead(id: string): Promise<boolean> {
    const target = items.find((n) => n.id === id);
    if (!target || target.read) return true;

    setItems((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    setUnread((u) => Math.max(0, u - 1));

    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "read", id }),
      });
      if (!res.ok) {
        setItems((prev) =>
          prev.map((n) => (n.id === id ? { ...n, read: false } : n))
        );
        setUnread((u) => u + 1);
        setError("Could not mark notification as read.");
        return false;
      }
      return true;
    } catch {
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: false } : n))
      );
      setUnread((u) => u + 1);
      setError("Network error while marking as read.");
      return false;
    }
  }

  async function markAll() {
    const snapshot = items;
    const prevUnread = unread;
    setBusy(true);
    setError(null);
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnread(0);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "read_all" }),
      });
      if (!res.ok) {
        setItems(snapshot);
        setUnread(prevUnread);
        setError("Could not mark all as read.");
      }
    } catch {
      setItems(snapshot);
      setUnread(prevUnread);
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  async function openItem(n: NotificationItem) {
    setError(null);
    if (!n.read) {
      await markRead(n.id);
    }

    if (n.type === "marketplace" && n.marketplaceListingId) {
      router.push(`/marketplace/${encodeURIComponent(n.marketplaceListingId)}`);
      return;
    }

    if (n.type === "tournament" && n.tournamentId) {
      router.push(`/tournaments/${encodeURIComponent(n.tournamentId)}`);
      return;
    }

    if (n.type === "live" && n.streamPublicId) {
      router.push(`/live/${encodeURIComponent(n.streamPublicId)}`);
      return;
    }

    if (n.type === "message" && n.conversationId) {
      router.push(`/messages/${encodeURIComponent(n.conversationId)}`);
      return;
    }

    if (n.type === "follow") {
      router.push(`/u/${encodeURIComponent(n.actor.username)}`);
      return;
    }

    if (n.videoId) {
      // Video engagement → feed deep link for that clip
      router.push(`/feed#${encodeURIComponent(n.videoId)}`);
      return;
    }

    router.push(`/u/${encodeURIComponent(n.actor.username)}`);
  }

  return (
    <div className="mx-auto max-w-lg space-y-4 pb-24">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Notifications</h1>
          <p className="text-xs text-[#8a8a8a]">
            {unread > 0 ? `${unread} unread` : "You're all caught up"}
          </p>
        </div>
        {items.some((n) => !n.read) ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void markAll()}
            className="text-xs font-semibold text-[#FF3038] disabled:opacity-50"
          >
            Mark all read
          </button>
        ) : null}
      </header>

      {error ? (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#2a2a2a] bg-[#121212] px-4 py-16 text-center">
          <Bell className="mx-auto h-8 w-8 text-[#FF3038]/70" />
          <p className="mt-3 text-sm font-semibold text-white">No notifications yet</p>
          <p className="mt-1 text-xs text-[#8a8a8a]">
            Likes, comments, replies, new followers, direct messages, live streams, tournaments, and marketplace updates will show up here.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#2a2a2a] overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#121212]">
          {items.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => void openItem(n)}
                className={`flex w-full items-start gap-3 px-3 py-3 text-left transition hover:bg-[#1a1a1a] ${
                  n.read ? "opacity-80" : "bg-[#151515]"
                }`}
              >
                <span className="relative mt-0.5 shrink-0">
                  <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-[#1a1a1a] text-sm font-bold text-[#FF3038]">
                    {n.actor.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={n.actor.avatarUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      n.actor.displayName.slice(0, 1).toUpperCase()
                    )}
                  </span>
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#090909] text-[#FF3038]">
                    {n.type === "like" ? (
                      <Heart className="h-3 w-3 fill-[#FF3038]" />
                    ) : n.type === "marketplace" ? (
                      n.marketplaceEvent === "report" ||
                      n.marketplaceEvent === "moderated" ? (
                        <Flag className="h-3 w-3" />
                      ) : (
                        <Store className="h-3 w-3" />
                      )
                    ) : n.type === "tournament" ? (
                      <Trophy className="h-3 w-3" />
                    ) : n.type === "live" ? (
                      <Radio className="h-3 w-3" />
                    ) : n.type === "follow" ? (
                      <UserPlus className="h-3 w-3" />
                    ) : (
                      <MessageCircle className="h-3 w-3" />
                    )}
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="text-sm text-[#e8e8e8]">
                    {n.type === "marketplace" ? (
                      n.marketplaceEvent === "report" ? (
                        <>
                          Your listing{" "}
                          <span className="font-semibold text-white">
                            {n.marketplaceTitle ?? "on the marketplace"}
                          </span>{" "}
                          was reported and is being reviewed. Tap to view.
                        </>
                      ) : n.marketplaceEvent === "moderated" ? (
                        <>
                          A moderation update on your listing{" "}
                          <span className="font-semibold text-white">
                            {n.marketplaceTitle ?? "on the marketplace"}
                          </span>
                          . Tap to view.
                        </>
                      ) : (
                        <>
                          <span className="font-semibold text-white">
                            @{n.actor.username}
                          </span>{" "}
                          is interested in your listing{" "}
                          <span className="font-semibold text-white">
                            {n.marketplaceTitle ?? ""}
                          </span>
                          . Tap to view.
                        </>
                      )
                    ) : n.type === "tournament" ? (
                      n.isSelf ? (
                        <>
                          You&apos;re registered for{" "}
                          <span className="font-semibold text-white">
                            {n.tournamentTitle ?? "a tournament"}
                          </span>
                          . Tap to view.
                        </>
                      ) : (
                        <>
                          <span className="font-semibold text-white">
                            Tournament update
                            {n.tournamentTitle ? `: ${n.tournamentTitle}` : ""}
                          </span>
                          {` from @${n.actor.username}. Tap to view.`}
                        </>
                      )
                    ) : (
                      <>
                        <span className="font-semibold text-white">
                          @{n.actor.username}
                        </span>{" "}
                        {labelFor(n.type)}
                      </>
                    )}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[#8a8a8a]">
                    {formatRelative(n.createdAt)}
                  </span>
                </span>
                {!n.read ? (
                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#FF3038]" />
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-center text-xs text-[#6a6a6a]">
        <Link href="/messages" className="text-[#c8c8c8] hover:text-white">
          Messages
        </Link>
        {" · "}
        <Link href="/feed" className="text-[#FF3038]">
          Open feed
        </Link>
      </p>
    </div>
  );
}

function labelFor(type: NotificationItem["type"]): string {
  switch (type) {
    case "like":
      return "liked your video";
    case "comment":
      return "commented on your video";
    case "reply":
      return "replied to your comment";
    case "follow":
      return "started following you";
    case "message":
      return "sent you a message";
    case "live":
      return "is live now";
    case "tournament":
      return "sent you a tournament update";
    case "marketplace":
      return "is interested in your listing";
    default:
      return "interacted with you";
  }
}

function formatRelative(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}
