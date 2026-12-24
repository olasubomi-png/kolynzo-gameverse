"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Eye, Radio, Send, Square } from "lucide-react";
import { DmAvatar } from "@/components/DmAvatar";
import { FollowButton } from "@/components/FollowButton";
import type {
  LiveChatMessage,
  LiveStreamDetail,
} from "@/lib/live-types";

type Props = {
  initialStream: LiveStreamDetail;
  signedIn: boolean;
};

export function LiveStreamClient({ initialStream, signedIn }: Props) {
  const [stream, setStream] = useState(initialStream);
  const [viewerCount, setViewerCount] = useState(initialStream.viewerCount);
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [chatStatus, setChatStatus] = useState<string>(initialStream.status);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const cursorRef = useRef<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const isLive = stream.status === "live";
  const broadcasting = isLive && stream.providerConfigured && stream.playbackUrl;

  /* Real HLS player: native where supported, hls.js (MSE) otherwise. */
  useEffect(() => {
    const video = videoRef.current;
    const src = stream.playbackUrl;
    if (!video || !src || stream.status !== "live") return;
    let hls: { destroy: () => void } | null = null;
    let cancelled = false;
    setPlayerError(null);

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
    } else {
      void import("hls.js").then(({ default: Hls }) => {
        if (cancelled || !videoRef.current) return;
        if (Hls.isSupported()) {
          const instance = new Hls({ liveSyncDurationCount: 3 });
          hls = instance;
          instance.loadSource(src);
          instance.attachMedia(videoRef.current);
          instance.on(Hls.Events.ERROR, (_event, data) => {
            if (data.fatal) {
              setPlayerError(
                "The stream is live but video isn't reaching the player yet. The creator may still be connecting their encoder."
              );
            }
          });
        } else {
          videoRef.current.src = src;
        }
      });
    }
    return () => {
      cancelled = true;
      hls?.destroy();
    };
  }, [stream.playbackUrl, stream.status]);

  /* Viewer heartbeat + stream state polling. */
  useEffect(() => {
    let viewerKey = sessionStorage.getItem("kolynzo-viewer-key");
    if (!viewerKey) {
      viewerKey =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `viewer-${Math.random().toString(36).slice(2)}-${Date.now()}`;
      sessionStorage.setItem("kolynzo-viewer-key", viewerKey);
    }
    let cancelled = false;
    async function heartbeat() {
      try {
        const res = await fetch(
          `/api/live/${encodeURIComponent(stream.publicId)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ action: "heartbeat", viewerKey }),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (cancelled || !res.ok) return;
        setViewerCount(data.viewerCount ?? 0);
        if (data.status === "ended") {
          setStream((s) => ({ ...s, status: "ended", playbackUrl: null }));
          setChatStatus("ended");
        }
      } catch {
        /* presence is best-effort */
      }
    }
    void heartbeat();
    const id = setInterval(() => void heartbeat(), 15_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [stream.publicId]);

  /* Live chat polling with cursor. */
  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const after = cursorRef.current;
        const url = `/api/live/${encodeURIComponent(stream.publicId)}/chat${
          after ? `?after=${encodeURIComponent(after)}` : ""
        }`;
        const res = await fetch(url, { credentials: "same-origin" });
        const data = await res.json().catch(() => ({}));
        if (cancelled || !res.ok) return;
        if (data.cursor) cursorRef.current = data.cursor;
        if (data.status) setChatStatus(data.status);
        const incoming: LiveChatMessage[] = data.messages ?? [];
        if (incoming.length > 0) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const merged = [...prev, ...incoming.filter((m) => !seen.has(m.id))];
            return merged.slice(-200);
          });
        }
      } catch {
        /* chat polling is best-effort */
      }
    }
    void poll();
    const id = setInterval(() => void poll(), 3_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [stream.publicId]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/live/${encodeURIComponent(stream.publicId)}/chat`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ body }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not send message.");
        return;
      }
      setDraft("");
      if (data.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id)
            ? prev
            : [...prev, data.message].slice(-200)
        );
      }
    } catch {
      setError("Network error while sending message.");
    } finally {
      setSending(false);
    }
  }

  async function endStream() {
    setError(null);
    try {
      const res = await fetch(
        `/api/live/${encodeURIComponent(stream.publicId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ action: "end" }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not end stream.");
        return;
      }
      setStream((s) => ({ ...s, status: "ended", playbackUrl: null }));
      setChatStatus("ended");
    } catch {
      setError("Network error while ending stream.");
    }
  }

  return (
    <div className="space-y-4 pb-4">
      {/* Player / honest unavailable states — never placeholder video. */}
      <section className="overflow-hidden rounded-2xl border border-[#2a2a2a] bg-black">
        {broadcasting ? (
          <video
            ref={videoRef}
            controls
            playsInline
            autoPlay
            muted
            className="aspect-video w-full bg-black"
            aria-label={`Live stream: ${stream.title}`}
          />
        ) : (
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 px-6 text-center">
            <Radio className="h-10 w-10 text-[#FF3038]/70" aria-hidden />
            <p className="text-sm font-semibold text-white">
              {!isLive
                ? "This stream has ended"
                : "Not broadcasting yet"}
            </p>
            <p className="max-w-md text-xs leading-relaxed text-[#8a8a8a]">
              {!isLive
                ? "The creator has ended this session. Live chat below is read-only."
                : "The session is live and chat is open, but the streaming provider is not configured yet, so no video is being broadcast. This is not a placeholder player."}
            </p>
          </div>
        )}
      </section>
      {playerError ? (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {playerError}
        </p>
      ) : null}

      {/* Creator info */}
      <section className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Link href={`/u/${encodeURIComponent(stream.creator.username)}`}>
            <DmAvatar
              displayName={stream.creator.displayName}
              avatarUrl={stream.creator.avatarUrl}
            />
          </Link>
          <div className="min-w-0">
            <h1 className="text-lg font-bold leading-tight text-white">
              {stream.title}
            </h1>
            <p className="mt-0.5 text-sm text-[#8a8a8a]">
              <Link
                href={`/u/${encodeURIComponent(stream.creator.username)}`}
                className="font-semibold text-[#c8c8c8] hover:text-white"
              >
                @{stream.creator.username}
              </Link>{" "}
              · {stream.gameCategory}
            </p>
            {stream.description ? (
              <p className="mt-1 max-w-xl text-sm text-[#c8c8c8]">
                {stream.description}
              </p>
            ) : null}
            <div className="mt-2 flex items-center gap-2">
              {isLive && stream.providerConfigured ? (
                <span className="rounded bg-[#FF3038] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                  Live
                </span>
              ) : isLive ? (
                <span className="rounded bg-[#2a2a2a] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#c8c8c8]">
                  Not broadcasting
                </span>
              ) : (
                <span className="rounded bg-[#2a2a2a] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#8a8a8a]">
                  Ended
                </span>
              )}
              <span className="flex items-center gap-1 text-xs text-[#8a8a8a]">
                <Eye className="h-3.5 w-3.5" aria-hidden />
                {isLive ? `${viewerCount} watching` : "Stream ended"}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {stream.followState !== "self" &&
          stream.followState !== "signed-out" ? (
            <FollowButton
              username={stream.creator.username}
              initialState={stream.followState}
            />
          ) : stream.followState === "signed-out" ? (
            <Link
              href="/auth/sign-in"
              className="rounded-md bg-[#FF3038] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#c41e26]"
            >
              Follow
            </Link>
          ) : null}
          {stream.isOwner && isLive ? (
            <button
              type="button"
              onClick={() => void endStream()}
              className="flex items-center gap-1.5 rounded-full bg-[#FF3038] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#c41e26]"
            >
              <Square className="h-4 w-4" aria-hidden /> End stream
            </button>
          ) : null}
        </div>
      </section>

      {/* Live chat */}
      <section className="rounded-2xl border border-[#2a2a2a] bg-[#121212]">
        <header className="border-b border-[#2a2a2a] px-4 py-3">
          <h2 className="text-sm font-bold text-white">Live chat</h2>
        </header>
        <div
          ref={chatScrollRef}
          className="h-72 space-y-2.5 overflow-y-auto px-4 py-3"
          aria-live="polite"
        >
          {messages.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#8a8a8a]">
              No messages yet. Say hello!
            </p>
          ) : (
            messages.map((m) => (
              <p key={m.id} className="text-sm leading-snug">
                <Link
                  href={`/u/${encodeURIComponent(m.author.username)}`}
                  className="font-semibold text-[#FF3038] hover:text-white"
                >
                  {m.author.username}
                </Link>{" "}
                <span className="text-[#e8e8e8]">{m.body}</span>
                <span className="ml-2 text-[10px] text-[#6a6a6a]">
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </p>
            ))
          )}
        </div>
        {chatStatus === "live" && signedIn ? (
          <form
            onSubmit={sendMessage}
            className="flex items-center gap-2 border-t border-[#2a2a2a] px-3 py-2.5"
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={500}
              placeholder="Send a message…"
              aria-label="Live chat message"
              className="min-w-0 flex-1 rounded-full border border-[#2a2a2a] bg-[#090909] px-4 py-2 text-sm text-white outline-none placeholder:text-[#6a6a6a] focus:border-[#FF3038]/60"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="flex shrink-0 items-center gap-1 rounded-full bg-[#FF3038] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#c41e26] disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden /> Send
            </button>
          </form>
        ) : (
          <p className="border-t border-[#2a2a2a] px-4 py-3 text-center text-xs text-[#8a8a8a]">
            {chatStatus !== "live" ? (
              "This stream has ended — chat is read-only."
            ) : (
              <>
                <Link href="/auth/sign-in" className="font-semibold text-[#FF3038]">
                  Sign in
                </Link>{" "}
                to join the live chat.
              </>
            )}
          </p>
        )}
      </section>

      {error ? (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}
    </div>
  );
}
