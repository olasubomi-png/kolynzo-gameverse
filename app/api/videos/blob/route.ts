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
 * Client token endpoint for direct browser → Vercel Blob uploads.
 * Video bytes never pass through this Next.js function body as file content.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    }

    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json(
        { error: "BLOB_READ_WRITE_TOKEN is not configured." },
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

    const body = (await request.json()) as HandleUploadBody;

    const json = await handleUpload({
      body,
      request,
      token: process.env.BLOB_READ_WRITE_TOKEN,
      onBeforeGenerateToken: async (pathname /*, clientPayload */) => {
        // Path must stay under this creator's folder only
        const prefix = `kolynzo/videos/${me.id}/`;
        if (!pathname.startsWith(prefix)) {
          throw new Error("Invalid upload path for this account.");
        }
        // Disallow path traversal
        if (pathname.includes("..") || pathname.includes("//")) {
          throw new Error("Invalid upload path.");
        }

        return {
          allowedContentTypes: [...ALLOWED_TYPES],
          maximumSizeInBytes: MAX_BYTES,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({
            creatorId: me.id,
            authUserId: session.user.id,
          }),
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        // Publishing is explicit via /api/videos/publish after the client receives the URL.
        // Callback is optional; log minimally for ops without exposing secrets.
        if (process.env.NODE_ENV !== "production") {
          console.info(
            "[blob upload completed]",
            blob.pathname,
            tokenPayload ? "with payload" : "no payload"
          );
        }
      },
    });

    return NextResponse.json(json);
  } catch (err) {
    console.error("[videos/blob]", err instanceof Error ? err.message : err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not authorize upload",
      },
      { status: 400 }
    );
  }
}
