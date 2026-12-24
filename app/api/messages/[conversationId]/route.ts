import { NextRequest, NextResponse } from "next/server";
import {
  DmError,
  deleteDirectMessage,
  getConversationDetail,
  requireCurrentProfile,
  sendDirectMessage,
  touchPresence,
} from "@/lib/direct-messages";

type Params = { params: Promise<{ conversationId: string }> };

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof DmError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  console.error("[messages/conversation]", err instanceof Error ? err.message : err);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const me = await requireCurrentProfile();
    if (!me) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    void touchPresence(me.id);
    const { conversationId } = await params;
    const sp = req.nextUrl.searchParams;
    const limitRaw = Number(sp.get("limit"));
    const detail = await getConversationDetail({
      conversationId,
      meId: me.id,
      before: sp.get("before"),
      after: sp.get("after"),
      limit: Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : undefined,
    });
    return NextResponse.json(detail);
  } catch (err) {
    return errorResponse(err, "Failed to load conversation");
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const me = await requireCurrentProfile();
    if (!me) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    void touchPresence(me.id);
    const { conversationId } = await params;
    const body = await req.json().catch(() => ({}));
    const message = await sendDirectMessage({
      conversationId,
      meId: me.id,
      body: body.body,
    });
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Could not send message");
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const me = await requireCurrentProfile();
    if (!me) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { conversationId } = await params;
    const body = await req.json().catch(() => ({}));
    const messageId =
      typeof body.messageId === "string"
        ? body.messageId
        : req.nextUrl.searchParams.get("messageId") || "";
    if (!messageId) {
      return NextResponse.json({ error: "messageId required" }, { status: 400 });
    }
    await deleteDirectMessage({ conversationId, messageId, meId: me.id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Could not delete message");
  }
}
