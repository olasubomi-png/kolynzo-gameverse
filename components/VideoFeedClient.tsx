"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Heart,
  MessageCircle,
  Share2,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { FeedVideo } from "@/lib/video-types";

type Props = {
  initialItems: FeedVideo[];
  initialCursor: string | null;
  signedIn: boolean;
};

export function VideoFeedClient({
  initialItems,
  initialCursor,
  signedIn,
}: Props) {
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [muted, setMuted] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(initialItems[0]?.id ?? null);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(
        `/api/videos?cursor=${encodeURIComponent(cursor)}&limit=8`
      );
      const data = await res.json();
      setItems((prev) => [...prev, ...(data.items || [])]);
      setCursor(data.nextCursor ?? null);
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, loadingMore]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const videos = root.querySelectorAll("video[data-vid]");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const v = e.target as HTMLVideoElement;
          if (e.isIntersecting && e.intersectionRatio > 0.6) {
            setActiveId(v.dataset.vid || null);
            void v.play().catch(() => {});
          } else {
            v.pause();
          }
        }
      },
      { root, threshold: [0.6] }
    );
    videos.forEach((v) => io.observe(v));
    return () => io.disconnect();
  }, [items]);

  async function onLike(videoId: string) {
    if (!signedIn) {
      window.location.href = "/auth/sign-in";
      return;
    }
    const res = await fetch("/api/videos/like", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videoId }),
    });
    if (!res.ok) return;
    const data = await res.json();
    setItems((prev) =>
      prev.map((it) =>
        it.id === videoId
          ? { ...it, likedByMe: data.liked, likeCount: data.likeCount }
          : it
      )
    );
  }

  async function onShare(videoId: string, caption: string) {
    const url = `${window.location.origin}/feed#${videoId}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "KOLYNZO clip", text: caption, url });
      } else {
        await navigator.clipboard.writeText(url);
      }
    } catch {
      /* ignore */
    }
  }

  if (items.length === 0) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
        <p className="text-lg font-semibold text-white">No clips yet</p>
        <p className="mt-2 max-w-sm text-sm text-[#8a8a8a]">
          Published gaming videos will appear here. Upload from Create when you
          are signed in — no sample clips are shown.
        </p>
        <Link
          href="/create"
          className="mt-6 rounded-full bg-[#FF3038] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Create a clip
        </Link>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="mx-auto h-[min(100dvh,900px)] max-w-md snap-y snap-mandatory overflow-y-scroll scroll-smooth rounded-none bg-black sm:rounded-2xl sm:border sm:border-[#2a2a2a]"
    >
      {items.map((item) => (
        <article
          key={item.id}
          id={item.id}
          className="relative flex h-[min(100dvh,900px)] w-full snap-start snap-always flex-col justify-end"
        >
          <video
            data-vid={item.id}
            src={item.videoUrl}
            className="absolute inset-0 h-full w-full object-contain bg-black"
            loop
            playsInline
            muted={muted}
            preload="metadata"
            onClick={(e) => {
              const v = e.currentTarget;
              if (v.paused) void v.play();
              else v.pause();
            }}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />

          <div className="relative z-10 flex items-end justify-between gap-3 p-4 pb-20 sm:pb-6">
            <div className="min-w-0 flex-1 pointer-events-auto">
              <Link
                href={`/u/${item.creator.username}`}
                className="inline-flex items-center gap-2"
              >
                <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-[#1a1a1a] text-sm font-bold text-[#FF3038]">
                  {item.creator.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.creator.avatarUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    item.creator.displayName.slice(0, 1).toUpperCase()
                  )}
                </span>
                <span className="text-sm font-semibold text-white">
                  @{item.creator.username}
                </span>
              </Link>
              {item.gameTitle ? (
                <p className="mt-2 inline-block rounded bg-[#FF3038]/90 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {item.gameTitle}
                </p>
              ) : null}
              {item.caption ? (
                <p className="mt-2 line-clamp-3 text-sm text-[#e8e8e8]">
                  {item.caption}
                </p>
              ) : null}
            </div>

            <div className="pointer-events-auto flex flex-col items-center gap-4">
              <button
                type="button"
                onClick={() => void onLike(item.id)}
                className="flex flex-col items-center text-white"
              >
                <Heart
                  className={`h-7 w-7 ${item.likedByMe ? "fill-[#FF3038] text-[#FF3038]" : ""}`}
                />
                <span className="text-xs">{item.likeCount}</span>
              </button>
              <Link
                href={`/feed?comments=${item.id}`}
                className="flex flex-col items-center text-white"
              >
                <MessageCircle className="h-7 w-7" />
                <span className="text-xs">{item.commentCount}</span>
              </Link>
              <button
                type="button"
                onClick={() => void onShare(item.id, item.caption)}
                className="flex flex-col items-center text-white"
              >
                <Share2 className="h-7 w-7" />
                <span className="text-xs">Share</span>
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="text-white"
                aria-label={muted ? "Unmute" : "Mute"}
              >
                {muted ? (
                  <VolumeX className="h-6 w-6" />
                ) : (
                  <Volume2 className="h-6 w-6" />
                )}
              </button>
            </div>
          </div>

          {activeId === item.id ? (
            <span className="sr-only">Playing</span>
          ) : null}
        </article>
      ))}

      {cursor ? (
        <div className="flex justify-center bg-black py-6">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => void loadMore()}
            className="rounded-full border border-[#2a2a2a] px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
