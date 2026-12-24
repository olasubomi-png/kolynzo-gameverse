import { NextRequest, NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  LiveError,
  createStream,
  getStreamingConfig,
  listLiveStreams,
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

/** Live discovery. Public; private creators visible to followers only. */
export async function GET() {
  try {
    const me = await requireCurrentProfile().catch(() => null);
    const streams = await listLiveStreams(me?.id ?? null);
    const config = getStreamingConfig();
    return NextResponse.json({
      streams,
      providerConfigured: config.configured,
      providerName: config.providerName,
    });
  } catch (err) {
    return errorResponse(err, "Failed to load live streams");
  }
}

/** Go live: create a stream session (one active per creator). */
export async function POST(req: NextRequest) {
  try {
    const me = await requireCurrentProfile();
    if (!me) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await req.json().catch(() => ({}));
    const result = await createStream(me, {
      title: body.title,
      gameCategory: body.gameCategory,
      description: body.description,
    });
    // Ingest details (incl. the one-time stream key) go only to the
    // owning creator in this authenticated response.
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Could not start stream");
  }
}
