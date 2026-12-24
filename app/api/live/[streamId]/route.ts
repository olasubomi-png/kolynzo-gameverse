import { NextRequest, NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  LiveError,
  endStream,
  getStreamDetail,
  rotateStreamKey,
  viewerHeartbeat,
} from "@/lib/live-streams";

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof LiveError) {
    return NextResponse.json(
      { error: err.message, code: err.code ?? null },
      { status: err.status }
    );
  }
  console.error("[live]", err instanceof Error ? err.message : err);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ streamId: string }> }
) {
  try {
    const { streamId } = await params;
    const me = await requireCurrentProfile().catch(() => null);
    const stream = await getStreamDetail(streamId, me);
    if (!stream) {
      return NextResponse.json({ error: "Stream not found" }, { status: 404 });
    }
    return NextResponse.json({ stream });
  } catch (err) {
    return errorResponse(err, "Failed to load stream");
  }
}

/**
 * Actions: end (owner only), rotate_key (owner only, returns the new
 * one-time ingest details), heartbeat (viewer presence, guests allowed).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ streamId: string }> }
) {
  try {
    const { streamId } = await params;
    const body = await req.json().catch(() => ({}));
    const action = typeof body.action === "string" ? body.action : "";

    if (action === "heartbeat") {
      const me = await requireCurrentProfile().catch(() => null);
      const result = await viewerHeartbeat({
        publicId: streamId,
        viewerKey: body.viewerKey,
        profileId: me?.id ?? null,
      });
      return NextResponse.json(result);
    }

    const me = await requireCurrentProfile();
    if (!me) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (action === "end") {
      const stream = await endStream(me, streamId);
      return NextResponse.json({ stream });
    }
    if (action === "rotate_key") {
      const ingest = await rotateStreamKey(me, streamId);
      return NextResponse.json({ ingest });
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return errorResponse(err, "Stream action failed");
  }
}
