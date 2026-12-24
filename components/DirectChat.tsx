"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, CheckCheck, Send, Trash2 } from "lucide-react";
import type {
  ConversationDetail,
  DmMessage,
} from "@/lib/direct-messages";
import {
  DmAvatar,
  formatLastActive,
} from "@/components/DmAvatar";

const MAX_BODY = 2000;

export function DirectChat({
  initialDetail,
}: {
  initialDetail: ConversationDetail;
}) {
  const conversationId = initialDetail.id;
  const [other, setOther] = useState(initialDetail.other);
  const [messages, setMessages] = useState<DmMessage[]>(
    initialDetail.messages
  );
  const [hasMoreOlder, setHasMoreOlder] = useState(
    initialDetail.hasMoreOlder
  );
  const [otherTyping, setOtherTyping] = useState(initialDetail.otherTyping);
  const [readUpTo, setReadUpTo] = useState<string | null>(
    initialDetail.readUpTo
  );
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const olderCursorRef = useRef(initialDetail.olderCursor);
  const newerCursorRef = useRef(initialDetail.newerCursor);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingSentAtRef = useRef(0);
  const typingStopTimerRef = useRef<number | null>(null);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    bottomRef.current?.scrollIntoView({ behavior, block: "end" });
  }, []);

  useEffect(() => {
    scrollToBottom("auto");
    // Only on first mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyDetail = useCallback(
    (detail: ConversationDetail, mode: "poll" | "older") => {
      setOther(detail.other);
      setOtherTyping(detail.otherTyping);
      if (detail.readUpTo) setReadUpTo(detail.readUpTo);
      const deleted = new Set(detail.deletedIds || []);

      setMessages((prev) => {
        const byId = new Map(prev.map((m) => [m.id, m]));
        for (const message of detail.messages) byId.set(message.id, message);
        for (const id of deleted) byId.delete(id);
        return [...byId.values()].sort((a, b) =>
          a.createdAt === b.createdAt
            ? a.id.localeCompare(b.id)
            : a.createdAt.localeCompare(b.createdAt)
        );
      });

      if (mode === "older") {
        setHasMoreOlder(detail.hasMoreOlder);
        if (detail.olderCursor) olderCursorRef.current = detail.olderCursor;
      } else if (detail.newerCursor) {
        newerCursorRef.current = detail.newerCursor;
      }
    },
    []
  );

  // Poll for new messages, typing, presence, read receipts and deletions.
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const qs = newerCursorRef.current
          ? `?after=${encodeURIComponent(newerCursorRef.current)}`
          : "";
        const res = await fetch(
          `/api/messages/${encodeURIComponent(conversationId)}${qs}`,
          { credentials: "same-origin", cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const detail: ConversationDetail = await res.json();
        const hadNew = detail.messages.length > 0;
        applyDetail(detail, "poll");
        if (hadNew) window.setTimeout(() => scrollToBottom(), 50);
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
    const pollId = window.setInterval(() => void poll(), 3000);
    const beatId = window.setInterval(heartbeat, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(pollId);
      window.clearInterval(beatId);
    };
  }, [conversationId, applyDetail, scrollToBottom]);

  async function loadOlder() {
    if (!olderCursorRef.current || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await fetch(
        `/api/messages/${encodeURIComponent(conversationId)}?before=${encodeURIComponent(olderCursorRef.current)}`,
        { credentials: "same-origin", cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not load older messages.");
        return;
      }
      applyDetail(data as ConversationDetail, "older");
    } catch {
      setError("Network error loading older messages.");
    } finally {
      setLoadingOlder(false);
    }
  }

  function notifyTyping(isTyping: boolean) {
    void fetch(
      `/api/messages/${encodeURIComponent(conversationId)}/typing`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ typing: isTyping }),
      }
    ).catch(() => undefined);
  }

  function onBodyChange(value: string) {
    setBody(value);
    const now = Date.now();
    if (value.trim() && now - typingSentAtRef.current > 3000) {
      typingSentAtRef.current = now;
      notifyTyping(true);
    }
    if (typingStopTimerRef.current) {
      window.clearTimeout(typingStopTimerRef.current);
    }
    typingStopTimerRef.current = window.setTimeout(() => {
      notifyTyping(false);
      typingSentAtRef.current = 0;
    }, 3500);
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text || sending) return;
    if (text.length > MAX_BODY) {
      setError(`Message must be ${MAX_BODY} characters or fewer.`);
      return;
    }
    setSending(true);
    setError(null);
    setBody("");
    notifyTyping(false);
    typingSentAtRef.current = 0;
    try {
      const res = await fetch(
        `/api/messages/${encodeURIComponent(conversationId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ body: text }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Send failed.");
        setBody(text);
        return;
      }
      const message = data.message as DmMessage;
      setMessages((prev) =>
        prev.some((m) => m.id === message.id) ? prev : [...prev, message]
      );
      // Advance the poll cursor past our own message; the cursor format
      // is opaque, so re-derive it on the next poll response instead by
      // keeping the previous cursor — the poll merge dedupes by id.
      window.setTimeout(() => scrollToBottom(), 50);
    } catch {
      setError("Network error. Message not sent.");
      setBody(text);
    } finally {
      setSending(false);
    }
  }

  async function removeMessage(messageId: string) {
    if (!window.confirm("Delete this message for everyone?")) return;
    try {
      const res = await fetch(
        `/api/messages/${encodeURIComponent(conversationId)}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ messageId }),
        }
      );
      if (res.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== messageId));
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Could not delete message.");
      }
    } catch {
      setError("Network error deleting message.");
    }
  }

  const lastMineId = [...messages].reverse().find((m) => m.mine)?.id;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-12rem)] max-w-lg flex-col lg:min-h-[calc(100dvh-9rem)]">
      <header className="sticky top-0 z-10 -mx-3 flex items-center gap-3 border-b border-[#2a2a2a] bg-[#090909]/95 px-3 py-3 backdrop-blur sm:-mx-4 sm:px-4">
        <Link
          href="/messages"
          className="rounded-full p-1.5 text-[#c8c8c8] hover:bg-[#1a1a1a] hover:text-white"
          aria-label="Back to inbox"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <Link
          href={`/u/${encodeURIComponent(other.username)}`}
          className="flex min-w-0 items-center gap-3"
        >
          <DmAvatar
            displayName={other.displayName}
            avatarUrl={other.avatarUrl}
            online={other.online}
            size="sm"
          />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-white">
              {other.displayName}
            </span>
            <span className="block truncate text-xs text-[#8a8a8a]">
              {otherTyping
                ? "typing…"
                : `@${other.username} · ${formatLastActive(other.online, other.lastActiveAt)}`}
            </span>
          </span>
        </Link>
      </header>

      {error ? (
        <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      <div className="flex-1 space-y-2 py-4">
        {hasMoreOlder ? (
          <div className="pb-2 text-center">
            <button
              type="button"
              disabled={loadingOlder}
              onClick={() => void loadOlder()}
              className="rounded-full border border-[#2a2a2a] bg-[#121212] px-4 py-1.5 text-xs font-semibold text-[#c8c8c8] hover:border-[#FF3038]/50 hover:text-white disabled:opacity-60"
            >
              {loadingOlder ? "Loading…" : "Load older messages"}
            </button>
          </div>
        ) : null}

        {messages.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm font-semibold text-white">
              No messages yet
            </p>
            <p className="mt-1 text-xs text-[#8a8a8a]">
              Say hello to @{other.username} to start the conversation.
            </p>
          </div>
        ) : (
          messages.map((message) => {
            const read =
              message.mine &&
              (Boolean(message.readAt) ||
                (readUpTo !== null && message.createdAt <= readUpTo));
            return (
              <div
                key={message.id}
                className={`group flex items-end gap-1.5 ${
                  message.mine ? "justify-end" : "justify-start"
                }`}
              >
                {message.mine ? (
                  <button
                    type="button"
                    onClick={() => void removeMessage(message.id)}
                    className="rounded-full p-1 text-[#6a6a6a] opacity-0 transition hover:text-[#FF3038] focus:opacity-100 group-hover:opacity-100"
                    aria-label="Delete message"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
                <div
                  className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 ${
                    message.mine
                      ? "rounded-br-md bg-[#FF3038] text-white"
                      : "rounded-bl-md border border-[#2a2a2a] bg-[#161616] text-[#e8e8e8]"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                    {message.body}
                  </p>
                  <p
                    className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                      message.mine ? "text-white/75" : "text-[#8a8a8a]"
                    }`}
                  >
                    {formatMessageTime(message.createdAt)}
                    {message.mine ? (
                      read ? (
                        <CheckCheck
                          className="h-3.5 w-3.5"
                          aria-label="Read"
                        />
                      ) : (
                        <Check className="h-3.5 w-3.5" aria-label="Sent" />
                      )
                    ) : null}
                  </p>
                  {message.mine && message.id === lastMineId ? (
                    <p className="text-right text-[10px] text-white/75">
                      {read ? "Read" : "Sent"}
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })
        )}

        {otherTyping ? (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-md border border-[#2a2a2a] bg-[#161616] px-3.5 py-2.5 text-xs text-[#8a8a8a]">
              @{other.username} is typing…
            </div>
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => void send(e)}
        className="sticky bottom-16 flex items-end gap-2 border-t border-[#2a2a2a] bg-[#090909] py-3 lg:bottom-0"
      >
        <textarea
          value={body}
          onChange={(e) => onBodyChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(e);
            }
          }}
          rows={1}
          maxLength={MAX_BODY}
          placeholder={`Message @${other.username}…`}
          aria-label="Message text"
          className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-[#2a2a2a] bg-[#121212] px-4 py-2.5 text-sm text-white outline-none placeholder:text-[#6a6a6a] focus:border-[#FF3038]/60"
        />
        <button
          type="submit"
          disabled={sending || !body.trim()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FF3038] text-white transition hover:bg-[#e02830] disabled:opacity-40"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
      {body.length > MAX_BODY - 100 ? (
        <p className="pb-2 text-right text-[11px] text-[#8a8a8a]">
          {body.length}/{MAX_BODY}
        </p>
      ) : null}
    </div>
  );
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  const time = date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  return sameDay ? time : `${date.toLocaleDateString()} ${time}`;
}
