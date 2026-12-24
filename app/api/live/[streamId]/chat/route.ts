import { NextRequest, NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  LiveError,
  listChatMessages,
  sendChatMessage,
} from "@/lib/live-streams";

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof LiveError) {
    return NextResponse.json(
      { error: err.message, code: err.code ?? null },
      { status: err.status }
    );
  }
  console.error("[live-chat]", err instanceof Error ? err.message : err);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

/** Poll live chat. `?after=<cursor>` returns only newer messages. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ streamId: string }> }
) {
  try {
    const { streamId } = await params;
    const me = await requireCurrentProfile().catch(() => null);
    const result = await listChatMessages({
      publicId: streamId,
      viewerProfileId: me?.id ?? null,
      after: req.nextUrl.searchParams.get("after"),
    });
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err, "Failed to load live chat");
  }
}

/** Send a live chat message. Authenticated viewers only. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ streamId: string }> }
) {
  try {
    const { streamId } = await params;
    const me = await requireCurrentProfile();
    if (!me) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await req.json().catch(() => ({}));
    const message = await sendChatMessage({
      me,
      publicId: streamId,
      body: body.body,
    });
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Could not send message");
  }
}
