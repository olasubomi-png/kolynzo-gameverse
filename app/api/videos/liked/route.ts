import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { ensureGamerProfile, getProfileByAuthUserId } from "@/lib/profiles";
import { listLikedVideos } from "@/lib/videos";

/** Owner-only: videos the signed-in user has liked. */
export async function GET() {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    await ensureGamerProfile({
      authUserId: session.user.id,
      email: session.user.email,
      name: session.user.name,
    });
    const me = await getProfileByAuthUserId(session.user.id);
    if (!me) {
      return NextResponse.json({ items: [] });
    }
    const items = await listLikedVideos(me.id);
    return NextResponse.json({ items });
  } catch (err) {
    console.error("[liked GET]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Failed to load likes" }, { status: 500 });
  }
}
