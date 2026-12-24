import { NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  TournamentError,
  defaultDb,
  globalLeaderboard,
} from "@/lib/tournaments";

export async function GET() {
  try {
    const me = await requireCurrentProfile().catch(() => null);
    const leaderboard = await globalLeaderboard(defaultDb, me?.id ?? null);
    return NextResponse.json({ leaderboard });
  } catch (err) {
    if (err instanceof TournamentError) {
      return NextResponse.json(
        { error: err.message, code: err.code ?? null },
        { status: err.status }
      );
    }
    console.error("[tournament leaderboard]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Failed to load leaderboard" }, { status: 500 });
  }
}
