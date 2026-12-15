import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { ensureGamerProfile, getProfileByAuthUserId } from "@/lib/profiles";
import {
  addComment,
  deleteComment,
  getCommentCount,
  listComments,
  VideoError,
} from "@/lib/videos";

export async function GET(req: NextRequest) {
  try {
    const videoId = req.nextUrl.searchParams.get("videoId");
    if (!videoId) {
      return NextResponse.json({ error: "videoId required" }, { status: 400 });
    }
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
    const comments = await listComments(videoId);
    const commentCount = await getCommentCount(videoId);
    return NextResponse.json({ comments, commentCount, viewerGamerId });
  } catch (err) {
    console.error("[comments GET]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Failed to load comments" }, { status: 500 });
  }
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
    const parentId = body.parentId ? String(body.parentId) : null;
    if (!videoId) {
      return NextResponse.json({ error: "videoId required" }, { status: 400 });
    }
    const comment = await addComment({
      videoId,
      gamerId: me.id,
      body: text,
      parentId,
    });
    const commentCount = await getCommentCount(videoId);
    return NextResponse.json({ comment, commentCount }, { status: 201 });
  } catch (err) {
    if (err instanceof VideoError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[comments POST]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Comment failed" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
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
    const commentId = String(body.commentId || "");
    if (!commentId) {
      return NextResponse.json({ error: "commentId required" }, { status: 400 });
    }
    const result = await deleteComment({
      commentId,
      gamerId: me.id,
    });
    if (!result.deleted) {
      return NextResponse.json(
        { error: "Comment not found or not yours to delete" },
        { status: 403 }
      );
    }
    const commentCount = result.videoId
      ? await getCommentCount(result.videoId)
      : 0;
    return NextResponse.json({ deleted: true, commentCount });
  } catch (err) {
    console.error("[comments DELETE]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }
}
