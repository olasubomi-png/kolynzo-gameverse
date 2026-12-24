import { NextRequest, NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  TournamentError,
  defaultDb,
  startTournament,
} from "@/lib/tournaments";

/** Organizer generates the bracket and starts the tournament. */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const me = await requireCurrentProfile();
    if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const result = await startTournament(defaultDb, id, me);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof TournamentError) {
      return NextResponse.json(
        { error: err.message, code: err.code ?? null },
        { status: err.status }
      );
    }
    console.error("[tournament start]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not start tournament" }, { status: 500 });
  }
}
