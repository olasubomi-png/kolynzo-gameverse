import { NextRequest, NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  TournamentError,
  cancelTournament,
  defaultDb,
} from "@/lib/tournaments";

/** Organizer cancels an upcoming tournament. */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const me = await requireCurrentProfile();
    if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    await cancelTournament(defaultDb, id, me);
    return NextResponse.json({ ok: true, cancelled: true });
  } catch (err) {
    if (err instanceof TournamentError) {
      return NextResponse.json(
        { error: err.message, code: err.code ?? null },
        { status: err.status }
      );
    }
    console.error("[tournament cancel]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not cancel tournament" }, { status: 500 });
  }
}
