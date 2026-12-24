"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MessageSquare, Search } from "lucide-react";
import type {
  ConversationSummary,
  DmProfile,
} from "@/lib/direct-messages";
import { DmAvatar, formatRelativeTime } from "@/components/DmAvatar";

type Props = {
  initialConversations: ConversationSummary[];
  initialUnread: number;
};

export function MessagesInbox({
  initialConversations,
  initialUnread,
}: Props) {
  const router = useRouter();
  const [conversations, setConversations] = useState(initialConversations);
  const [unread, setUnread] = useState(initialUnread);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<DmProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const searchTimer = useRef<number | null>(null);

  // Poll the inbox so new messages and unread counts appear live,
  // and heartbeat presence while the inbox is open.
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch("/api/messages", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        setConversations(data.conversations || []);
        setUnread(data.unread || 0);
      } catch {
        /* ignore poll errors */
      }
    };
    const heartbeat = () => {
      void fetch("/api/messages/presence", {
        method: "POST",
        credentials: "same-origin",
      }).catch(() => undefined);
    };
    heartbeat();
    const pollId = window.setInterval(() => void poll(), 5000);
    const beatId = window.setInterval(heartbeat, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      window.clearInterval(beatId);
    };
  }, []);

  useEffect(() => {
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    const q = search.trim();
    if (!q) return;
    searchTimer.current = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(
            `/api/messages?search=${encodeURIComponent(q)}`,
            { credentials: "same-origin", cache: "no-store" }
          );
          const data = await res.json();
          if (res.ok) setResults(data.gamers || []);
        } catch {
          /* ignore */
        } finally {
          setSearching(false);
        }
      })();
    }, 300);
    return () => {
      if (searchTimer.current) window.clearTimeout(searchTimer.current);
    };
  }, [search]);

  async function startConversation(gamer: DmProfile) {
    setStartingId(gamer.id);
    setError(null);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ profileId: gamer.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not start conversation.");
        return;
      }
      router.push(`/messages/${data.conversation.id}`);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setStartingId(null);
    }
  }

  const showSearch = search.trim().length > 0;

  return (
    <div className="mx-auto max-w-lg space-y-4 pb-24">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Messages
        </h1>
        <p className="mt-1 text-sm text-[#8a8a8a]">
          {unread > 0
            ? `${unread} unread message${unread === 1 ? "" : "s"}`
            : "Private chats with other gamers"}
        </p>
      </header>

      <label className="flex items-center gap-2 rounded-full border border-[#2a2a2a] bg-[#121212] px-4 py-2.5 focus-within:border-[#FF3038]/60">
        <Search className="h-4 w-4 shrink-0 text-[#8a8a8a]" aria-hidden />
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            if (!e.target.value.trim()) {
              setResults([]);
              setSearching(false);
            } else {
              setSearching(true);
            }
          }}
          placeholder="Search gamers to message…"
          className="w-full bg-transparent text-sm text-white outline-none placeholder:text-[#6a6a6a]"
          aria-label="Search gamers to message"
        />
      </label>

      {error ? (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      {showSearch ? (
        <section aria-label="Search results">
          {searching ? (
            <p className="py-6 text-center text-sm text-[#8a8a8a]">
              Searching…
            </p>
          ) : results.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#8a8a8a]">
              No gamers found for “{search.trim()}”.
            </p>
          ) : (
            <ul className="divide-y divide-[#2a2a2a] overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#121212]">
              {results.map((gamer) => (
                <li key={gamer.id}>
                  <button
                    type="button"
                    disabled={startingId === gamer.id}
                    onClick={() => void startConversation(gamer)}
                    className="flex w-full items-center gap-3 px-3 py-3 text-left transition hover:bg-[#1a1a1a] disabled:opacity-60"
                  >
                    <DmAvatar
                      displayName={gamer.displayName}
                      avatarUrl={gamer.avatarUrl}
                      online={gamer.online}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-white">
                        {gamer.displayName}
                      </span>
                      <span className="block truncate text-xs text-[#8a8a8a]">
                        @{gamer.username}
                        {gamer.online ? " · Online now" : ""}
                      </span>
                    </span>
                    <MessageSquare className="h-4 w-4 shrink-0 text-[#FF3038]" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : conversations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#2a2a2a] bg-[#121212] px-4 py-16 text-center">
          <MessageSquare className="mx-auto h-8 w-8 text-[#FF3038]/70" />
          <p className="mt-3 text-sm font-semibold text-white">
            No conversations yet
          </p>
          <p className="mt-1 text-xs text-[#8a8a8a]">
            Search for a gamer above, or tap Message on their profile, to
            start a private chat.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#2a2a2a] overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#121212]">
          {conversations.map((conversation) => {
            const latest = conversation.latestMessage;
            return (
              <li key={conversation.id}>
                <Link
                  href={`/messages/${conversation.id}`}
                  className={`flex items-center gap-3 px-3 py-3 transition hover:bg-[#1a1a1a] ${
                    conversation.unreadCount > 0 ? "bg-[#151515]" : ""
                  }`}
                >
                  <DmAvatar
                    displayName={conversation.other.displayName}
                    avatarUrl={conversation.other.avatarUrl}
                    online={conversation.other.online}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-white">
                        {conversation.other.displayName}
                      </span>
                      <span className="shrink-0 text-[11px] text-[#8a8a8a]">
                        {formatRelativeTime(
                          latest?.createdAt ?? conversation.lastMessageAt
                        )}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span
                        className={`truncate text-xs ${
                          conversation.unreadCount > 0
                            ? "font-semibold text-white"
                            : "text-[#8a8a8a]"
                        }`}
                      >
                        {latest
                          ? `${latest.mine ? "You: " : ""}${latest.body}`
                          : `Say hello to @${conversation.other.username}`}
                      </span>
                      {conversation.unreadCount > 0 ? (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#FF3038] px-1 text-[10px] font-bold text-white">
                          {conversation.unreadCount > 99
                            ? "99+"
                            : conversation.unreadCount}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
