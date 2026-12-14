import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { ensureGamerProfile, getProfileByAuthUserId } from "@/lib/profiles";
import { addComment, listComments, VideoError } from "@/lib/videos";

export async function GET(req: NextRequest) {
  const videoId = req.nextUrl.searchParams.get("videoId");
  if (!videoId) {
    return NextResponse.json({ error: "videoId required" }, { status: 400 });
  }
  const comments = await listComments(videoId);
  return NextResponse.json({ comments });
}

export async function POST(req: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    }
    await ensureGamerProfile({
      authUserId: session.user.id,
      email: session.user.email,
      name: session.user.name,
    });
    const me = await getProfileByAuthUserId(session.user.id);
    if (!me) {
      return NextResponse.json({ error: "Profile unavailable" }, { status: 503 });
    }
    const body = await req.json().catch(() => ({}));
    const videoId = String(body.videoId || "");
    const text = String(body.body || "");
    const { id } = await addComment({ videoId, gamerId: me.id, body: text });
    return NextResponse.json({ id });
  } catch (err) {
    if (err instanceof VideoError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Comment failed" }, { status: 500 });
  }
}
