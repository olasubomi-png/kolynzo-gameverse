import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { ensureGamerProfile } from "@/lib/profiles";
import {
  createPublishedVideo,
  sanitizeCaption,
  sanitizeGameTitle,
  VideoError,
} from "@/lib/videos";

/**
 * Persist a published feed row only after a successful direct Blob upload.
 * Rejects URLs that do not belong to the authenticated creator's folder.
 */
export async function POST(req: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Publish: sign in required", stage: "publish" }, { status: 401 });
    }

    const me = await ensureGamerProfile({
      authUserId: session.user.id,
      email: session.user.email,
      name: session.user.name,
    });
    if (!me) {
      return NextResponse.json({ error: "Publish: profile unavailable", stage: "publish" }, { status: 503 });
    }

    const body = await req.json().catch(() => ({}));
    const videoUrl = String(body.videoUrl || "").trim();
    const caption = sanitizeCaption(String(body.caption || ""));
    const gameTitle = sanitizeGameTitle(String(body.gameTitle || ""));
    const mimeType =
      body.mimeType != null ? String(body.mimeType) : null;
    const byteSize =
      typeof body.byteSize === "number" ? body.byteSize : null;

    if (!videoUrl.startsWith("https://")) {
      return NextResponse.json({ error: "Publish: invalid video URL", stage: "publish" }, { status: 400 });
    }

    // Ownership: blob path must include this creator's id folder
    const ownerMarker = `/kolynzo/videos/${me.id}/`;
    const pathnameMarker = `kolynzo/videos/${me.id}/`;
    if (
      !videoUrl.includes(ownerMarker) &&
      !videoUrl.includes(pathnameMarker)
    ) {
      return NextResponse.json(
        { error: "Publish: you can only publish videos from your own storage folder.", stage: "publish" },
        { status: 403 }
      );
    }

    const { id } = await createPublishedVideo({
      creatorId: me.id,
      videoUrl,
      caption,
      gameTitle,
      mimeType,
      byteSize,
    });

    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    if (err instanceof VideoError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[videos/publish]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Publish: server error", stage: "publish" }, { status: 500 });
  }
}
