"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Film, Heart, Bookmark, Radio, Repeat2 } from "lucide-react";

const TABS = [
  { id: "clips", label: "Videos", icon: Film },
  { id: "liked", label: "Liked", icon: Heart },
  { id: "live", label: "Live", icon: Radio },
  { id: "reposts", label: "Reposts", icon: Repeat2 },
  { id: "saved", label: "Saved", icon: Bookmark },
] as const;

type TabId = (typeof TABS)[number]["id"];

type VideoItem = {
  id: string;
  videoUrl: string;
  caption: string;
  gameTitle: string;
  likeCount: number;
};

type Props = {
  restricted: boolean;
  isOwner: boolean;
  username: string;
  /** Published videos for this profile (from Neon). */
  videos: VideoItem[];
};

export function ProfileContentTabs({
  restricted,
  isOwner,
  username,
  videos,
}: Props) {
  const [tab, setTab] = useState<TabId>("clips");
  const [liked, setLiked] = useState<VideoItem[] | null>(null);
  const [likedError, setLikedError] = useState<string | null>(null);
  const [likedLoading, setLikedLoading] = useState(false);

  const loadLiked = useCallback(async () => {
    if (!isOwner) return;
    setLikedLoading(true);
    setLikedError(null);
    try {
      const res = await fetch("/api/videos/liked", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!res.ok) {
        setLikedError("Could not load liked videos.");
        setLiked([]);
        return;
      }
      const data = await res.json();
      setLiked(Array.isArray(data.items) ? data.items : []);
    } catch {
      setLikedError("Could not load liked videos.");
      setLiked([]);
    } finally {
      setLikedLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    if (tab === "liked" && isOwner) {
      void loadLiked();
    }
  }, [tab, isOwner, loadLiked]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible" && tab === "liked" && isOwner) {
        void loadLiked();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [tab, isOwner, loadLiked]);

  if (restricted) {
    return (
      <div className="mt-4 rounded-xl border border-[#2a2a2a] bg-[#121212] px-4 py-10 text-center text-sm text-[#8a8a8a]">
        Content is hidden on private profiles until a follow request is approved.
      </div>
    );
  }

  const visibleTabs = TABS.filter((t) => t.id !== "liked" || isOwner);

  return (
    <div className="mt-2">
      <div className="flex border-b border-[#2a2a2a]">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex flex-1 flex-col items-center gap-1 py-3 text-[10px] font-medium sm:text-xs ${
                active
                  ? "border-b-2 border-[#FF3038] text-white"
                  : "text-[#8a8a8a]"
              }`}
              aria-selected={active}
            >
              <Icon className="h-4 w-4" aria-hidden />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <div className="pt-3">
        {tab === "clips" ? (
          <VideoGrid
            items={videos}
            emptyTitle="No videos yet"
            emptyBody={`When @${username} publishes clips, they will appear here.`}
          />
        ) : tab === "liked" && isOwner ? (
          <LikedSection
            items={liked}
            loading={likedLoading}
            error={likedError}
            onRetry={() => void loadLiked()}
          />
        ) : tab === "live" ? (
          <EmptyState
            title="No livestreams"
            body="Livestream history will appear here once live tools are connected."
          />
        ) : tab === "reposts" ? (
          <EmptyState
            title="No reposts"
            body="Reposted clips will show up in this tab."
          />
        ) : (
          <EmptyState
            title="Saved is private"
            body="Saved items stay with the owner and are not published as public content."
          />
        )}
      </div>
    </div>
  );
}

function VideoGrid({
  items,
  emptyTitle,
  emptyBody,
}: {
  items: VideoItem[];
  emptyTitle: string;
  emptyBody: string;
}) {
  if (items.length === 0) {
    return <EmptyState title={emptyTitle} body={emptyBody} />;
  }
  return (
    <div className="grid grid-cols-3 gap-0.5">
      {items.map((v) => (
        <Link
          key={v.id}
          href={`/feed#${v.id}`}
          className="relative aspect-[9/16] overflow-hidden bg-[#151515]"
        >
          <video
            src={v.videoUrl}
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover"
          />
          <span className="absolute bottom-1 left-1 flex items-center gap-0.5 rounded bg-black/55 px-1 text-[10px] text-white">
            <Heart className="h-3 w-3 fill-white" />
            {v.likeCount}
          </span>
        </Link>
      ))}
    </div>
  );
}

function LikedSection({
  items,
  loading,
  error,
  onRetry,
}: {
  items: VideoItem[] | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (loading && items === null) {
    return (
      <p className="py-10 text-center text-sm text-[#8a8a8a]">Loading likes…</p>
    );
  }
  if (error) {
    return (
      <div className="py-8 text-center">
        <p className="text-sm text-red-300">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 text-xs font-semibold text-[#FF3038]"
        >
          Retry
        </button>
      </div>
    );
  }
  return (
    <VideoGrid
      items={items || []}
      emptyTitle="No liked videos yet"
      emptyBody="Like clips in the feed and they will show up here. Only you can see this tab."
    />
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-dashed border-[#2a2a2a] bg-[#0d0d0d] px-4 py-12 text-center">
      <p className="text-sm font-semibold text-white">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-[#8a8a8a]">
        {body}
      </p>
    </div>
  );
}
