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
import { CommentsPanel } from "@/components/CommentsPanel";

type Props = {
  initialItems: FeedVideo[];
  initialCursor: string | null;
  signedIn: boolean;
};

/**
 * Immersive mobile feed: each card fills viewport between top chrome and bottom nav.
 * object-contain keeps full frame without stretch.
 */
export function VideoFeedClient({
  initialItems,
  initialCursor,
  signedIn,
}: Props) {
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [muted, setMuted] = useState(true);
  const [commentVideoId, setCommentVideoId] = useState<string | null>(null);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(
        `/api/videos?cursor=${encodeURIComponent(cursor)}&limit=8`,
        { credentials: "same-origin" }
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
          if (e.isIntersecting && e.intersectionRatio > 0.55) {
            void v.play().catch(() => {});
          } else {
            v.pause();
          }
        }
      },
      { root, threshold: [0.55] }
    );
    videos.forEach((v) => io.observe(v));
    return () => io.disconnect();
  }, [items]);

  async function onLike(videoId: string) {
    if (!signedIn) {
      window.location.href = "/auth/sign-in";
      return;
    }
    // Optimistic update
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== videoId) return it;
        const nextLiked = !it.likedByMe;
        return {
          ...it,
          likedByMe: nextLiked,
          likeCount: Math.max(0, it.likeCount + (nextLiked ? 1 : -1)),
        };
      })
    );
    try {
      const res = await fetch("/api/videos/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ videoId }),
      });
      if (!res.ok) {
        // revert by refetching state from server response failure — toggle back
        setItems((prev) =>
          prev.map((it) => {
            if (it.id !== videoId) return it;
            const nextLiked = !it.likedByMe;
            return {
              ...it,
              likedByMe: nextLiked,
              likeCount: Math.max(0, it.likeCount + (nextLiked ? 1 : -1)),
            };
          })
        );
        return;
      }
      const data = await res.json();
      setItems((prev) =>
        prev.map((it) =>
          it.id === videoId
            ? { ...it, likedByMe: data.liked, likeCount: data.likeCount }
            : it
        )
      );
    } catch {
      /* network — optimistic state kept until refresh */
    }
  }

  async function onShare(videoId: string, caption: string) {
    const url = `${window.location.origin}/feed#${videoId}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "KOLYNZO clip", text: caption, url });
        setShareMsg(videoId);
      } else {
        await navigator.clipboard.writeText(url);
        setShareMsg(videoId);
      }
      setTimeout(() => setShareMsg((cur) => (cur === videoId ? null : cur)), 2000);
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        setShareMsg(videoId);
        setTimeout(() => setShareMsg((cur) => (cur === videoId ? null : cur)), 2000);
      } catch {
        /* ignore */
      }
    }
  }

  if (items.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
        <p className="text-lg font-semibold text-white">No clips yet</p>
        <p className="mt-2 max-w-sm text-sm text-[#8a8a8a]">
          Published gaming videos will appear here. Upload from Create when you
          are signed in.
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

  // Mobile: top bar ~52px + bottom nav ~64px + safe area ≈ 8.5rem
  // Desktop (lg): no bottom nav — taller stage
  const stageClass =
    "h-[calc(100dvh-8.75rem)] max-h-[calc(100dvh-8.75rem)] lg:h-[calc(100dvh-4.5rem)] lg:max-h-[calc(100dvh-4.5rem)]";

  return (
    <>
      <div
        ref={containerRef}
        className={`mx-auto w-full max-w-lg snap-y snap-mandatory overflow-y-scroll scroll-smooth bg-black ${stageClass}`}
      >
        {items.map((item) => (
          <article
            key={item.id}
            id={item.id}
            className={`relative w-full snap-start snap-always bg-black ${stageClass}`}
          >
            <video
              data-vid={item.id}
              src={item.videoUrl}
              className="absolute inset-0 h-full w-full object-contain object-center"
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
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25" />

            {/* Side actions — clear of bottom nav */}
            <div className="absolute bottom-4 right-2 z-20 flex flex-col items-center gap-4 pb-[env(safe-area-inset-bottom)] sm:bottom-6 sm:right-3">
              <button
                type="button"
                onClick={() => void onLike(item.id)}
                className="flex flex-col items-center text-white"
                aria-label={item.likedByMe ? "Unlike" : "Like"}
              >
                <span className="rounded-full bg-black/35 p-2 backdrop-blur-sm">
                  <Heart
                    className={`h-7 w-7 ${
                      item.likedByMe ? "fill-[#FF3038] text-[#FF3038]" : ""
                    }`}
                  />
                </span>
                <span className="mt-0.5 text-xs font-semibold tabular-nums">
                  {item.likeCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCommentVideoId(item.id)}
                className="flex flex-col items-center text-white"
                aria-label="Comments"
              >
                <span className="rounded-full bg-black/35 p-2 backdrop-blur-sm">
                  <MessageCircle className="h-7 w-7" />
                </span>
                <span className="mt-0.5 text-xs font-semibold tabular-nums">
                  {item.commentCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void onShare(item.id, item.caption)}
                className="flex flex-col items-center text-white"
                aria-label="Share"
              >
                <span className="rounded-full bg-black/35 p-2 backdrop-blur-sm">
                  <Share2 className="h-6 w-6" />
                </span>
                <span className="mt-0.5 text-[10px] font-medium">
                  {shareMsg === item.id ? "Copied" : "Share"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="rounded-full bg-black/35 p-2 text-white backdrop-blur-sm"
                aria-label={muted ? "Unmute" : "Mute"}
              >
                {muted ? (
                  <VolumeX className="h-5 w-5" />
                ) : (
                  <Volume2 className="h-5 w-5" />
                )}
              </button>
            </div>

            {/* Caption / creator */}
            <div className="absolute bottom-3 left-0 right-16 z-10 space-y-1.5 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:bottom-5 sm:right-20">
              <Link
                href={`/u/${item.creator.username}`}
                className="inline-flex items-center gap-2"
              >
                <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-[#1a1a1a] text-xs font-bold text-[#FF3038]">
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
                <span className="text-sm font-semibold text-white drop-shadow">
                  @{item.creator.username}
                </span>
              </Link>
              {item.caption ? (
                <p className="line-clamp-3 text-sm text-white/95 drop-shadow">
                  {item.caption}
                </p>
              ) : null}
              {item.gameTitle ? (
                <span className="inline-block rounded-full bg-[#FF3038]/25 px-2 py-0.5 text-[11px] font-medium text-[#FF3038]">
                  {item.gameTitle}
                </span>
              ) : null}
            </div>
          </article>
        ))}

        {cursor ? (
          <div className="flex justify-center bg-black py-6">
            <button
              type="button"
              onClick={() => void loadMore()}
              disabled={loadingMore}
              className="rounded-full border border-[#2a2a2a] px-4 py-2 text-sm text-[#c8c8c8]"
            >
              {loadingMore ? "Loading…" : "Load more"}
            </button>
          </div>
        ) : null}
      </div>

      {commentVideoId ? (
        <CommentsPanel
          videoId={commentVideoId}
          signedIn={signedIn}
          onClose={() => setCommentVideoId(null)}
          onCountChange={(count) => {
            setItems((prev) =>
              prev.map((it) =>
                it.id === commentVideoId
                  ? { ...it, commentCount: count }
                  : it
              )
            );
          }}
        />
      ) : null}
    </>
  );
}
