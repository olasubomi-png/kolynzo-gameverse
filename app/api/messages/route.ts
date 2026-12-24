import { NextRequest, NextResponse } from "next/server";
import {
  DmError,
  countUnreadMessages,
  getOrCreateConversation,
  listConversations,
  requireCurrentProfile,
  searchGamers,
  touchPresence,
} from "@/lib/direct-messages";

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof DmError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  console.error("[messages]", err instanceof Error ? err.message : err);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export async function GET(req: NextRequest) {
  try {
    const me = await requireCurrentProfile();
    if (!me) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    void touchPresence(me.id);

    const search = req.nextUrl.searchParams.get("search");
    if (search !== null) {
      const gamers = await searchGamers(me.id, search);
      return NextResponse.json({ gamers });
    }

    const [conversations, unread] = await Promise.all([
      listConversations(me.id),
      countUnreadMessages(me.id),
    ]);
    return NextResponse.json({ conversations, unread });
  } catch (err) {
    return errorResponse(err, "Failed to load messages");
  }
}

/** Start (or reopen) a one-to-one conversation. */
export async function POST(req: NextRequest) {
  try {
    const me = await requireCurrentProfile();
    if (!me) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await req.json().catch(() => ({}));
    const username =
      typeof body.username === "string" ? body.username.trim() : undefined;
    const profileId =
      typeof body.profileId === "string" ? body.profileId.trim() : undefined;
    if (!username && !profileId) {
      return NextResponse.json(
        { error: "username or profileId required" },
        { status: 400 }
      );
    }
    const conversation = await getOrCreateConversation(me, {
      username,
      profileId,
    });
    return NextResponse.json({ conversation });
  } catch (err) {
    return errorResponse(err, "Could not start conversation");
  }
}
