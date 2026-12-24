"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Heart,
  Loader2,
  MessageCircle,
  Play,
  Share2,
} from "lucide-react";
import type { FeedVideo } from "@/lib/video-types";
import { CommentsPanel } from "@/components/CommentsPanel";

type Props = {
  initialItems: FeedVideo[];
  initialCursor: string | null;
  signedIn: boolean;
};

/**
 * TikTok-style full-screen feed.
 *
 * Mobile: each video fills the entire viewport (100dvh x 100vw,
 * edge to edge) with object-cover — overflow is cropped exactly
 * like TikTok, no letterbox bars. TopBar and MobileNav overlay the
 * video (see TopBar/MobileNav/AppMain route-scoped immersive mode).
 * Desktop (lg): full-height stage centered beside the sidebar,
 * width capped at a 9/16 phone-like aspect, still object-cover.
 *
 * Vertical snap scrolling, one video per screen; only the active
 * video plays; tap toggles pause/play; more clips auto-load near
 * the end. There is NO mute control: videos play with sound,
 * TikTok-style. Browsers block unmuted autoplay before the user
 * has interacted, so until the first tap/scroll/keypress the feed
 * may start muted as a fallback; that first interaction turns
 * sound on for the active video and every video after it.
 */
export function VideoFeedClient({
  initialItems,
  initialCursor,
  signedIn,
}: Props) {
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [pausedId, setPausedId] = useState<string | null>(null);
  const [readyIds, setReadyIds] = useState<Set<string>>(new Set());
  const [unsupportedIds, setUnsupportedIds] = useState<Set<string>>(new Set());
  const [commentVideoId, setCommentVideoId] = useState<string | null>(null);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const pausedIdRef = useRef<string | null>(null);
  const loadingRef = useRef(false);
  const activeIndexRef = useRef(0);
  // Sound is always on — there is no mute control. Browsers only
  // allow unmuted playback after a user interaction (or with a high
  // media-engagement score), so before the first interaction we may
  // have to fall back to muted autoplay to keep the feed moving.
  const soundUnlockedRef = useRef(false);
  // When the first interaction is a tap on the playing video, that
  // tap's click must unmute only — not also pause. The pointerdown
  // handler arms this flag; the click handler consumes it.
  const suppressNextClickRef = useRef(false);

  // Always attempt playback WITH sound. If the browser rejects
  // unmuted autoplay (no interaction yet), fall back to muted
  // autoplay; the first interaction unmutes (see unlockSound).
  const tryPlay = useCallback((v: HTMLVideoElement) => {
    v.muted = false;
    v.volume = 1;
    void v.play().catch(() => {
      // Unmuted playback still blocked (e.g. a wheel scroll does not
      // count as activation in every browser): keep the feed moving
      // muted and let the next tap/keypress unlock sound for real.
      soundUnlockedRef.current = false;
      v.muted = true;
      void v.play().catch(() => {});
    });
  }, []);

  // First user interaction anywhere (tap, scroll gesture, wheel,
  // keypress) unlocks sound: unmute every video so the active one
  // and all subsequent ones play with sound. No mute UI ever shows.
  const unlockSound = useCallback(() => {
    if (soundUnlockedRef.current) return;
    soundUnlockedRef.current = true;
    const root = containerRef.current;
    root
      ?.querySelectorAll<HTMLVideoElement>("video[data-vid]")
      .forEach((v) => {
        v.muted = false;
        v.volume = 1;
      });
    const active = root?.querySelector<HTMLVideoElement>(
      `video[data-index="${activeIndexRef.current}"]`
    );
    if (active && active.paused && active.dataset.vid !== pausedIdRef.current) {
      tryPlay(active);
    }
    // Some browsers pause a playing element when it is unmuted
    // without activation; recover (muted fallback inside tryPlay).
    window.setTimeout(() => {
      if (
        active &&
        active.paused &&
        active.dataset.vid !== pausedIdRef.current &&
        Number(active.dataset.index ?? -1) === activeIndexRef.current
      ) {
        tryPlay(active);
      }
    }, 300);
  }, [tryPlay]);

  useEffect(() => {
    const onKey = () => unlockSound();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [unlockSound]);

  const markUnsupported = useCallback((id: string) => {
    setUnsupportedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const markReady = useCallback((id: string) => {
    setReadyIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingRef.current) return;
    loadingRef.current = true;
    setLoadingMore(true);
    try {
      const res = await fetch(
        `/api/videos?cursor=${encodeURIComponent(cursor)}&limit=8`,
        { credentials: "same-origin" }
      );
      const data = await res.json();
      setItems((prev) => {
        const seen = new Set(prev.map((it) => it.id));
        const fresh = (data.items || []).filter(
          (it: FeedVideo) => !seen.has(it.id)
        );
        return [...prev, ...fresh];
      });
      setCursor(data.nextCursor ?? null);
    } catch {
      /* keep cursor so a later scroll can retry */
    } finally {
      loadingRef.current = false;
      setLoadingMore(false);
    }
  }, [cursor]);

  // Only the active (mostly visible) video plays.
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const videos = root.querySelectorAll<HTMLVideoElement>("video[data-vid]");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const v = e.target as HTMLVideoElement;
          const idx = Number(v.dataset.index ?? -1);
          if (e.isIntersecting && e.intersectionRatio > 0.6) {
            activeIndexRef.current = idx;
            setActiveIndex(idx);
            // Auto-load more when approaching the end of the feed.
            if (idx >= items.length - 3) void loadMore();
            setPausedId((cur) => (cur === v.dataset.vid ? cur : null));
            if (v.dataset.vid !== pausedIdRef.current) {
              tryPlay(v);
            }
          } else {
            v.pause();
          }
        }
      },
      { root, threshold: [0.6] }
    );
    videos.forEach((v) => io.observe(v));
    return () => io.disconnect();
  }, [items, loadMore, tryPlay]);

  // Kick the active video on mount and when the tab becomes visible
  // again (autoplay can be deferred while hidden / not yet ready).
  useEffect(() => {
    const kick = () => {
      if (document.visibilityState !== "visible") return;
      const root = containerRef.current;
      const v = root?.querySelector<HTMLVideoElement>(
        `video[data-index="${activeIndexRef.current}"]`
      );
      if (v && v.paused && v.dataset.vid !== pausedIdRef.current) tryPlay(v);
    };
    kick();
    document.addEventListener("visibilitychange", kick);
    return () => document.removeEventListener("visibilitychange", kick);
  }, [items, tryPlay]);

  async function onLike(videoId: string) {
    if (!signedIn) {
      router.push("/auth/sign-in");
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
      <div className="flex h-dvh w-full flex-col items-center justify-center bg-black px-6 text-center">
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

  return (
    <>
      <div
        ref={containerRef}
        onPointerDownCapture={(e) => {
          if (!soundUnlockedRef.current) {
            const target = e.target as HTMLElement;
            const video =
              target instanceof HTMLVideoElement ? target : null;
            // First tap on the playing video: unmute only, don't pause.
            if (video && !video.paused) {
              suppressNextClickRef.current = true;
              window.setTimeout(() => {
                suppressNextClickRef.current = false;
              }, 700);
            }
            unlockSound();
          }
        }}
        onWheelCapture={() => unlockSound()}
        className="no-scrollbar relative mx-auto h-dvh w-full snap-y snap-mandatory overflow-y-scroll overscroll-contain bg-black lg:w-[min(100%,calc(100dvh*9/16))]"
      >
        {items.map((item, index) => (
          <article
            key={item.id}
            id={item.id}
            className="relative h-dvh w-full snap-start snap-always overflow-hidden bg-gradient-to-br from-[#1a0507] via-[#121212] to-black"
          >
            <video
              data-vid={item.id}
              data-index={index}
              src={item.videoUrl}
              ref={(v) => {
                if (v) {
                  v.muted = false;
                  v.volume = 1;
                }
              }}
              className="absolute inset-0 h-full w-full object-cover object-center"
              loop
              playsInline
              autoPlay={index === 0}
              preload={index <= activeIndex + 1 ? "auto" : "metadata"}
              onCanPlay={(e) => {
                markReady(item.id);
                if (
                  index === activeIndexRef.current &&
                  e.currentTarget.paused &&
                  pausedIdRef.current !== item.id
                ) {
                  tryPlay(e.currentTarget);
                }
              }}
              onPlaying={() => markReady(item.id)}
              onError={(e) => {
                // MEDIA_ERR_SRC_NOT_SUPPORTED (4) / decode error (3):
                // e.g. HEVC on Chrome — show a message, not black.
                const code = e.currentTarget.error?.code;
                if (code === 3 || code === 4) markUnsupported(item.id);
              }}
              onLoadedMetadata={(e) => {
                // Metadata loaded but no video track dimensions means
                // the browser cannot decode the video codec.
                if (e.currentTarget.videoWidth === 0) {
                  markUnsupported(item.id);
                }
              }}
              onClick={(e) => {
                // The tap that first unlocked sound must not pause.
                if (suppressNextClickRef.current) {
                  suppressNextClickRef.current = false;
                  return;
                }
                const v = e.currentTarget;
                if (v.paused) {
                  pausedIdRef.current = null;
                  setPausedId(null);
                  tryPlay(v);
                } else {
                  v.pause();
                  pausedIdRef.current = item.id;
                  setPausedId(item.id);
                }
              }}
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />

            {unsupportedIds.has(item.id) ? (
              <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 px-8 text-center">
                <p className="text-base font-semibold text-white">
                  This video&apos;s format isn&apos;t supported on this browser
                </p>
                <p className="max-w-xs text-sm text-white/70">
                  The clip was uploaded in a codec this browser can&apos;t
                  play. Swipe for the next clip, or try another browser.
                </p>
              </div>
            ) : null}

            {index === activeIndex && !readyIds.has(item.id) && pausedId !== item.id && !unsupportedIds.has(item.id) ? (
              <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3">
                <Loader2 className="h-10 w-10 animate-spin text-[#FF3038]" aria-hidden />
                <span className="text-xs font-medium text-white/70">Loading clip…</span>
              </div>
            ) : null}

            {pausedId === item.id && !unsupportedIds.has(item.id) ? (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                <span className="rounded-full bg-black/45 p-5 backdrop-blur-sm">
                  <Play className="h-12 w-12 fill-white text-white" />
                </span>
              </div>
            ) : null}

            {/* Side action rail — TikTok position, clear of bottom nav */}
            <div className="absolute bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-2 z-20 flex flex-col items-center gap-4 sm:right-3 lg:bottom-8">
              <button
                type="button"
                onClick={() => void onLike(item.id)}
                className="flex flex-col items-center text-white"
                aria-label={item.likedByMe ? "Unlike" : "Like"}
              >
                <span className="rounded-full bg-black/35 p-2.5 backdrop-blur-sm">
                  <Heart
                    className={`h-7 w-7 drop-shadow ${
                      item.likedByMe ? "fill-[#FF3038] text-[#FF3038]" : ""
                    }`}
                  />
                </span>
                <span className="mt-0.5 text-xs font-semibold tabular-nums drop-shadow">
                  {item.likeCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCommentVideoId(item.id)}
                className="flex flex-col items-center text-white"
                aria-label="Comments"
              >
                <span className="rounded-full bg-black/35 p-2.5 backdrop-blur-sm">
                  <MessageCircle className="h-7 w-7 drop-shadow" />
                </span>
                <span className="mt-0.5 text-xs font-semibold tabular-nums drop-shadow">
                  {item.commentCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void onShare(item.id, item.caption)}
                className="flex flex-col items-center text-white"
                aria-label="Share"
              >
                <span className="rounded-full bg-black/35 p-2.5 backdrop-blur-sm">
                  <Share2 className="h-6 w-6 drop-shadow" />
                </span>
                <span className="mt-0.5 text-[10px] font-medium drop-shadow">
                  {shareMsg === item.id ? "Copied" : "Share"}
                </span>
              </button>
            </div>

            {/* Caption / creator — bottom-left, above bottom nav */}
            <div className="absolute bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-0 right-20 z-10 space-y-1.5 p-3 sm:right-24 lg:bottom-6">
              <Link
                href={`/u/${item.creator.username}`}
                className="inline-flex items-center gap-2"
              >
                <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-white/30 bg-[#1a1a1a] text-xs font-bold text-[#FF3038]">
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
                <span className="inline-block rounded-full bg-[#FF3038]/25 px-2 py-0.5 text-[11px] font-medium text-[#FF3038] backdrop-blur-sm">
                  {item.gameTitle}
                </span>
              ) : null}
            </div>
          </article>
        ))}

        {loadingMore ? (
          <div className="pointer-events-none absolute bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-1/2 z-20 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1 text-xs text-white/90 backdrop-blur-sm lg:bottom-6">
            Loading more…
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
