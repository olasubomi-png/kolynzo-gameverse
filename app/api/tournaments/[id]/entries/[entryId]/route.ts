import { NextRequest, NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  TournamentError,
  defaultDb,
  respondToEntry,
} from "@/lib/tournaments";

/** Organizer approves/rejects a pending registration. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; entryId: string }> }
) {
  try {
    const { id, entryId } = await params;
    const me = await requireCurrentProfile();
    if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const decision = body.decision === "rejected" ? "rejected" : "approved";
    await respondToEntry(defaultDb, id, entryId, me, decision);
    return NextResponse.json({ ok: true, decision });
  } catch (err) {
    if (err instanceof TournamentError) {
      return NextResponse.json(
        { error: err.message, code: err.code ?? null },
        { status: err.status }
      );
    }
    console.error("[tournament entry]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not update registration" }, { status: 500 });
  }
}
