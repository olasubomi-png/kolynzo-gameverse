import { NextRequest, NextResponse } from "next/server";
import {
  DmError,
  requireCurrentProfile,
  setTyping,
  touchPresence,
} from "@/lib/direct-messages";

type Params = { params: Promise<{ conversationId: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const me = await requireCurrentProfile();
    if (!me) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    void touchPresence(me.id);
    const { conversationId } = await params;
    const body = await req.json().catch(() => ({}));
    await setTyping({
      conversationId,
      meId: me.id,
      typing: body.typing !== false,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof DmError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[messages/typing]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Typing update failed" }, { status: 500 });
  }
}
