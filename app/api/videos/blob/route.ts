import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { ensureGamerProfile } from "@/lib/profiles";

const MAX_BYTES = 40 * 1024 * 1024;
const ALLOWED_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
] as const;

/**
 * Issues client tokens for direct browser → Vercel Blob uploads.
 * Does not receive video bytes in the request body.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json(
        {
          error:
            "Token stage: BLOB_READ_WRITE_TOKEN is not configured on the server.",
          stage: "token",
        },
        { status: 503 }
      );
    }

    const { data: session } = await auth.getSession();
    if (!session?.user?.id) {
      return NextResponse.json(
        {
          error: "Token stage: sign in required before uploading.",
          stage: "token",
        },
        { status: 401 }
      );
    }

    const me = await ensureGamerProfile({
      authUserId: session.user.id,
      email: session.user.email,
      name: session.user.name,
    });
    if (!me) {
      return NextResponse.json(
        {
          error: "Token stage: gamer profile unavailable.",
          stage: "token",
        },
        { status: 503 }
      );
    }

    let body: HandleUploadBody;
    try {
      body = (await request.json()) as HandleUploadBody;
    } catch {
      return NextResponse.json(
        {
          error: "Token stage: invalid upload authorization request body.",
          stage: "token",
        },
        { status: 400 }
      );
    }

    const json = await handleUpload({
      body,
      request,
      token: process.env.BLOB_READ_WRITE_TOKEN,
      onBeforeGenerateToken: async (pathname) => {
        const prefix = `kolynzo/videos/${me.id}/`;
        if (!pathname.startsWith(prefix)) {
          throw new Error(
            "Token stage: upload path must be under your creator folder."
          );
        }
        if (pathname.includes("..")) {
          throw new Error("Token stage: invalid upload path.");
        }

        return {
          allowedContentTypes: [...ALLOWED_TYPES],
          maximumSizeInBytes: MAX_BYTES,
          addRandomSuffix: true,
          // Avoid onUploadCompleted webhook dependency (often fails without a stable public callback URL).
          tokenPayload: JSON.stringify({
            creatorId: me.id,
            authUserId: session.user.id,
          }),
        };
      },
    });

    return NextResponse.json(json);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Token stage: authorization failed";
    console.error("[videos/blob]", message);
    return NextResponse.json(
      { error: message, stage: "token" },
      { status: 400 }
    );
  }
}
