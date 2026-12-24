import { Suspense } from "react";
import { auth } from "@/lib/auth/server";
import { VideoFeedClient } from "@/components/VideoFeedClient";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import { listPublicFeed } from "@/lib/videos";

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

  const { items, nextCursor } = await listPublicFeed({
    viewerGamerId,
    limit: 12,
  });

  return (
    <Suspense fallback={<div className="h-dvh w-full bg-black" />}>
      <VideoFeedClient
        initialItems={items}
        initialCursor={nextCursor}
        signedIn={Boolean(session?.user)}
      />
    </Suspense>
  );
}
