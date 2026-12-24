import { NextRequest, NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  TournamentError,
  createTournament,
  defaultDb,
  listTournaments,
  myTournamentHistory,
} from "@/lib/tournaments";

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof TournamentError) {
    return NextResponse.json(
      { error: err.message, code: err.code ?? null },
      { status: err.status }
    );
  }
  console.error("[tournaments]", err instanceof Error ? err.message : err);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

/** Tournament discovery. Community-only events are members-only. */
export async function GET(req: NextRequest) {
  try {
    const me = await requireCurrentProfile().catch(() => null);
    const params = req.nextUrl.searchParams;
    const tournaments = await listTournaments(defaultDb, {
      viewerId: me?.id ?? null,
      status: params.get("status"),
      q: params.get("q"),
      game: params.get("game"),
    });
    const history = me
      ? await myTournamentHistory(defaultDb, me.id).catch(() => [])
      : [];
    return NextResponse.json({ tournaments, history, signedIn: Boolean(me) });
  } catch (err) {
    return errorResponse(err, "Failed to load tournaments");
  }
}

/** Create a tournament (any signed-in gamer; community events need membership). */
export async function POST(req: NextRequest) {
  try {
    const me = await requireCurrentProfile();
    if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const tournament = await createTournament(defaultDb, me, body);
    return NextResponse.json({ tournament }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Could not create tournament");
  }
}
