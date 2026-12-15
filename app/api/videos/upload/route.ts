import { NextResponse } from "next/server";

/**
 * Legacy route: full video bodies must not transit Next.js API routes.
 * Use client `upload()` → /api/videos/blob, then POST /api/videos/publish.
 */
export async function POST() {
  return NextResponse.json(
    {
      error:
        "Direct server video upload is disabled. Use browser-to-Blob upload via /api/videos/blob.",
      code: "USE_CLIENT_BLOB_UPLOAD",
    },
    { status: 410 }
  );
}
