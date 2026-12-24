import { NextRequest, NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  TournamentError,
  confirmResult,
  defaultDb,
  disputeResult,
  organizerVerifyResult,
  scheduleMatch,
  submitResult,
} from "@/lib/tournaments";

/**
 * Match actions:
 *  {action:"submit", scoreOne, scoreTwo}   participant submits a result
 *  {action:"confirm"}                      opponent confirms it
 *  {action:"dispute", reason}              opponent disputes it
 *  {action:"verify", scoreOne, scoreTwo}   organizer sets final score
 *  {action:"schedule", scheduledAt}        organizer schedules the match
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; matchId: string }> }
) {
  try {
    const { id, matchId } = await params;
    const me = await requireCurrentProfile();
    if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    switch (body.action) {
      case "submit":
        await submitResult(defaultDb, id, matchId, me, body.scoreOne, body.scoreTwo);
        break;
      case "confirm":
        await confirmResult(defaultDb, id, matchId, me);
        break;
      case "dispute":
        await disputeResult(defaultDb, id, matchId, me, body.reason);
        break;
      case "verify":
        await organizerVerifyResult(defaultDb, id, matchId, me, body.scoreOne, body.scoreTwo);
        break;
      case "schedule":
        await scheduleMatch(defaultDb, id, matchId, me, body.scheduledAt);
        break;
      default:
        return NextResponse.json({ error: "Unknown match action" }, { status: 400 });
    }
    return NextResponse.json({ ok: true, action: body.action });
  } catch (err) {
    if (err instanceof TournamentError) {
      return NextResponse.json(
        { error: err.message, code: err.code ?? null },
        { status: err.status }
      );
    }
    console.error("[tournament match]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Match action failed" }, { status: 500 });
  }
}
