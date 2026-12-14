import Link from "next/link";
import { auth } from "@/lib/auth/server";
import { Suspense } from "react";
import { VideoFeedClient } from "@/components/VideoFeedClient";
import { CommentsPanel } from "@/components/CommentsPanel";
import { listPublicFeed } from "@/lib/videos";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";

export const metadata = { title: "Feed" };

export default async function FeedPage() {
  const { data: session } = await auth.getSession();
  let viewerGamerId: string | null = null;
  if (session?.user?.id) {
    await ensureGamerProfile({
      authUserId: session.user.id,
      email: session.user.email,
      name: session.user.name,
    });
    const me = await getProfileByAuthUserId(session.user.id);
    viewerGamerId = me?.id ?? null;
  }

  const feed = await listPublicFeed({
    limit: 10,
    viewerGamerId,
  });

  return (
    <div className="space-y-3 pb-20">
      <div className="flex items-center justify-between px-1">
        <h1 className="text-lg font-bold text-white">Gaming feed</h1>
        <Link href="/create" className="text-sm font-medium text-[#FF3038]">
          Upload
        </Link>
      </div>
      <VideoFeedClient
        initialItems={feed.items}
        initialCursor={feed.nextCursor}
        signedIn={Boolean(session?.user)}
      />
      <Suspense fallback={null}>
        <CommentsPanel signedIn={Boolean(session?.user)} />
      </Suspense>
    </div>
  );
}
