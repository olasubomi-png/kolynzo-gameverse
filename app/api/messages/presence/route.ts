import { NextResponse } from "next/server";
import {
  requireCurrentProfile,
  touchPresence,
} from "@/lib/direct-messages";

/** Presence heartbeat while the inbox or a chat is open. */
export async function POST() {
  const me = await requireCurrentProfile();
  if (!me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await touchPresence(me.id);
  return NextResponse.json({ ok: true });
}
