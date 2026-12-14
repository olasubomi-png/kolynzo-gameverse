import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { listPublicFeed } from "@/lib/videos";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";

export async function GET(req: NextRequest) {
  const cursor = req.nextUrl.searchParams.get("cursor");
  const limit = Number(req.nextUrl.searchParams.get("limit") || "10");

  let viewerGamerId: string | null = null;
  try {
    const { data: session } = await auth.getSession();
    if (session?.user?.id) {
      await ensureGamerProfile({
        authUserId: session.user.id,
        email: session.user.email,
        name: session.user.name,
      });
      const me = await getProfileByAuthUserId(session.user.id);
      viewerGamerId = me?.id ?? null;
    }
  } catch {
    viewerGamerId = null;
  }

  const feed = await listPublicFeed({
    cursor,
    limit,
    viewerGamerId,
  });
  return NextResponse.json(feed);
}
