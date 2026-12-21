"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Hash, Plus, Trash2 } from "lucide-react";

type Channel = {
  id: string;
  name: string;
  slug: string;
  description: string;
  channelType: string;
};

type Message = {
  id: string;
  body: string;
  createdAt: string;
  author: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
};

type Props = {
  communitySlug: string;
  communityName: string;
  initialChannels: Channel[];
  initialChannelSlug: string;
  initialMessages: Message[];
  viewerGamerId: string | null;
  isStaff: boolean;
  canPost: boolean;
};

export function CommunityChat({
  communitySlug,
  communityName,
  initialChannels,
  initialChannelSlug,
  initialMessages,
  viewerGamerId,
  isStaff,
  canPost,
}: Props) {
  const [channels, setChannels] = useState(initialChannels);
  const [activeSlug, setActiveSlug] = useState(initialChannelSlug);
  const [messages, setMessages] = useState(initialMessages);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [mobileChannelsOpen, setMobileChannelsOpen] = useState(false);
  const [newChannelName, setNewChannelName] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const active = channels.find((c) => c.slug === activeSlug) || channels[0];

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [activeSlug, scrollToBottom]);

  // Poll for new messages
  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    const tick = async () => {
      try {
        const last = messages[messages.length - 1]?.createdAt;
        const qs = last
          ? `?after=${encodeURIComponent(last)}`
          : "";
        const res = await fetch(
          `/api/communities/${encodeURIComponent(communitySlug)}/channels/${encodeURIComponent(active.slug)}/messages${qs}`,
          { credentials: "same-origin", cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const incoming: Message[] = data.messages || [];
        if (incoming.length === 0) return;
        setMessages((prev) => {
          const ids = new Set(prev.map((m) => m.id));
          const fresh = incoming.filter((m) => !ids.has(m.id));
          if (fresh.length === 0) return prev;
          return [...prev, ...fresh];
        });
      } catch {
        /* ignore poll errors */
      }
    };

    const id = window.setInterval(() => void tick(), 3500);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communitySlug, active?.slug, messages.length]);

  async function switchChannel(slug: string) {
    if (slug === activeSlug) {
      setMobileChannelsOpen(false);
      return;
    }
    setError(null);
    setBusy(true);
    setMobileChannelsOpen(false);
    try {
      const res = await fetch(
        `/api/communities/${encodeURIComponent(communitySlug)}/channels/${encodeURIComponent(slug)}/messages`,
        { credentials: "same-origin", cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not load channel");
        return;
      }
      setActiveSlug(slug);
      setMessages(data.messages || []);
      window.history.replaceState(
        null,
        "",
        `/communities/${communitySlug}/chat?channel=${encodeURIComponent(slug)}`
      );
    } catch {
      setError("Network error loading channel");
    } finally {
      setBusy(false);
    }
  }

  async function loadOlder() {
    if (!active || messages.length === 0 || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const before = messages[0].createdAt;
      const res = await fetch(
        `/api/communities/${encodeURIComponent(communitySlug)}/channels/${encodeURIComponent(active.slug)}/messages?before=${encodeURIComponent(before)}`,
        { credentials: "same-origin" }
      );
      const data = await res.json();
      if (!res.ok) return;
      const older: Message[] = data.messages || [];
      if (older.length) {
        setMessages((prev) => {
          const ids = new Set(prev.map((m) => m.id));
          return [...older.filter((m) => !ids.has(m.id)), ...prev];
        });
      }
    } finally {
      setLoadingOlder(false);
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!active || !canPost || !body.trim()) return;
    setBusy(true);
    setError(null);
    const text = body.trim();
    setBody("");
    try {
      const res = await fetch(
        `/api/communities/${encodeURIComponent(communitySlug)}/channels/${encodeURIComponent(active.slug)}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ body: text }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Send failed");
        setBody(text);
        return;
      }
      setMessages((prev) => {
        if (prev.some((m) => m.id === data.message.id)) return prev;
        return [...prev, data.message];
      });
      setTimeout(scrollToBottom, 50);
    } catch {
      setError("Network error");
      setBody(text);
    } finally {
      setBusy(false);
    }
  }

  async function removeMessage(messageId: string) {
    const res = await fetch(
      `/api/communities/${encodeURIComponent(communitySlug)}/messages`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ messageId }),
      }
    );
    if (res.ok) {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    }
  }

  async function createChannel(e: React.FormEvent) {
    e.preventDefault();
    if (!isStaff || !newChannelName.trim()) return;
    setError(null);
    const res = await fetch(
      `/api/communities/${encodeURIComponent(communitySlug)}/channels`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ name: newChannelName, channelType: "text" }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not create channel");
      return;
    }
    setChannels((prev) => [...prev, data.channel]);
    setNewChannelName("");
    void switchChannel(data.channel.slug);
  }

  async function deleteActiveChannel() {
    if (!active || !isStaff) return;
    if (!confirm(`Delete #${active.name}?`)) return;
    const res = await fetch(
      `/api/communities/${encodeURIComponent(communitySlug)}/channels/${encodeURIComponent(active.slug)}`,
      { method: "DELETE", credentials: "same-origin" }
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Delete failed");
      return;
    }
    const next = channels.filter((c) => c.id !== active.id);
    setChannels(next);
    if (next[0]) void switchChannel(next[0].slug);
  }

  const channelList = (
    <div className="flex h-full flex-col">
      <div className="border-b border-[#2a2a2a] px-3 py-3">
        <Link
          href={`/communities/${communitySlug}`}
          className="text-xs text-[#8a8a8a] hover:text-white"
        >
          ← {communityName}
        </Link>
        <p className="mt-1 truncate text-sm font-semibold text-white">
          Channels
        </p>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-2 py-2">
        {channels.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => void switchChannel(c.slug)}
              className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm ${
                c.slug === activeSlug
                  ? "bg-[#1a1a1a] text-white"
                  : "text-[#c8c8c8] hover:bg-[#151515]"
              }`}
            >
              <Hash className="h-3.5 w-3.5 text-[#8a8a8a]" />
              <span className="truncate">{c.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {isStaff ? (
        <form
          onSubmit={(e) => void createChannel(e)}
          className="border-t border-[#2a2a2a] p-2"
        >
          <div className="flex gap-1">
            <input
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
              placeholder="new-channel"
              maxLength={48}
              className="min-w-0 flex-1 rounded-lg border border-[#2a2a2a] bg-[#090909] px-2 py-1.5 text-xs text-white outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#FF3038] p-1.5 text-white"
              aria-label="Create channel"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );

  return (
    <div className="flex h-[calc(100dvh-8.5rem)] overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#0d0d0d] lg:h-[calc(100dvh-6rem)]">
      {/* Desktop channel sidebar */}
      <aside className="hidden w-52 shrink-0 border-r border-[#2a2a2a] bg-[#121212] sm:block">
        {channelList}
      </aside>

      {/* Main chat */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-[#2a2a2a] px-3 py-2.5">
          <button
            type="button"
            className="rounded-lg border border-[#2a2a2a] px-2 py-1 text-xs text-[#c8c8c8] sm:hidden"
            onClick={() => setMobileChannelsOpen((v) => !v)}
          >
            Channels
          </button>
          <Hash className="h-4 w-4 text-[#8a8a8a]" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">
              {active?.name || "channel"}
            </p>
            {active?.description ? (
              <p className="truncate text-[11px] text-[#8a8a8a]">
                {active.description}
              </p>
            ) : null}
          </div>
          {isStaff && active && active.slug !== "general" ? (
            <button
              type="button"
              onClick={() => void deleteActiveChannel()}
              className="rounded-lg p-1.5 text-[#8a8a8a] hover:text-red-300"
              aria-label="Delete channel"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          ) : null}
        </header>

        {mobileChannelsOpen ? (
          <div className="border-b border-[#2a2a2a] bg-[#121212] sm:hidden">
            {channelList}
          </div>
        ) : null}

        <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
          {messages.length > 0 ? (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => void loadOlder()}
                disabled={loadingOlder}
                className="text-xs text-[#8a8a8a] hover:text-white"
              >
                {loadingOlder ? "Loading…" : "Load older messages"}
              </button>
            </div>
          ) : null}

          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="text-sm font-semibold text-white">No messages yet</p>
              <p className="mt-1 text-xs text-[#8a8a8a]">
                Be the first to say something in #{active?.name}.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="group flex gap-2">
                <Link href={`/u/${m.author.username}`} className="shrink-0">
                  <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-[#1a1a1a] text-xs font-bold text-[#FF3038]">
                    {m.author.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={m.author.avatarUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      m.author.displayName.slice(0, 1).toUpperCase()
                    )}
                  </span>
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <Link
                      href={`/u/${m.author.username}`}
                      className="text-sm font-semibold text-white hover:underline"
                    >
                      {m.author.displayName}
                    </Link>
                    <span className="text-[10px] text-[#6a6a6a]">
                      {formatTime(m.createdAt)}
                    </span>
                    {(viewerGamerId === m.author.id || isStaff) && (
                      <button
                        type="button"
                        onClick={() => void removeMessage(m.id)}
                        className="hidden text-[10px] text-red-300 group-hover:inline"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm text-[#e8e8e8]">
                    {m.body}
                  </p>
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        <div className="border-t border-[#2a2a2a] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {error ? (
            <p className="mb-2 text-xs text-red-300">{error}</p>
          ) : null}
          {canPost ? (
            <form onSubmit={(e) => void send(e)} className="flex gap-2">
              <input
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={2000}
                disabled={busy}
                placeholder={
                  active?.channelType === "announcements" && !isStaff
                    ? "Only staff can post here"
                    : `Message #${active?.name || "channel"}`
                }
                className="min-w-0 flex-1 rounded-full border border-[#2a2a2a] bg-[#121212] px-4 py-2.5 text-sm text-white outline-none focus:border-[#FF3038]/50"
              />
              <button
                type="submit"
                disabled={busy || !body.trim() || (active?.channelType === "announcements" && !isStaff)}
                className="rounded-full bg-[#FF3038] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Send
              </button>
            </form>
          ) : (
            <p className="text-center text-sm text-[#8a8a8a]">
              Join this community to chat.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}
