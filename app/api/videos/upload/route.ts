import { NextRequest, NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { auth } from "@/lib/auth/server";
import {
  createPublishedVideo,
  sanitizeCaption,
  sanitizeGameTitle,
  VideoError,
} from "@/lib/videos";
import { ensureGamerProfile } from "@/lib/profiles";

/** Soft cap for MVP on existing Blob token — no new paid provider. */
const MAX_BYTES = 40 * 1024 * 1024; // 40MB
const ALLOWED = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

export async function POST(req: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    }

    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json(
        {
          error:
            "Video storage is not configured. Add BLOB_READ_WRITE_TOKEN (Vercel Blob) in project settings.",
        },
        { status: 503 }
      );
    }

    const me = await ensureGamerProfile({
      authUserId: session.user.id,
      email: session.user.email,
      name: session.user.name,
    });
    if (!me) {
      return NextResponse.json({ error: "Profile unavailable" }, { status: 503 });
    }

    const form = await req.formData();
    const file = form.get("file");
    const caption = sanitizeCaption(String(form.get("caption") || ""));
    const gameTitle = sanitizeGameTitle(String(form.get("gameTitle") || ""));

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No video selected" }, { status: 400 });
    }
    if (!ALLOWED.has(file.type)) {
      return NextResponse.json(
        { error: "Only MP4, WebM, or MOV videos are allowed." },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        {
          error:
            "Video must be 40MB or smaller on the current storage plan. Compress the clip and try again.",
        },
        { status: 400 }
      );
    }

    const ext =
      file.type === "video/webm"
        ? "webm"
        : file.type === "video/quicktime"
          ? "mov"
          : "mp4";
    const pathname = `kolynzo/videos/${me.id}/${Date.now()}.${ext}`;

    const blob = await put(pathname, file, {
      access: "public",
      contentType: file.type,
    });

    const { id } = await createPublishedVideo({
      creatorId: me.id,
      videoUrl: blob.url,
      caption,
      gameTitle,
      mimeType: file.type,
      byteSize: file.size,
    });

    return NextResponse.json({ id, url: blob.url });
  } catch (err) {
    if (err instanceof VideoError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[video upload]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
