import { NextRequest, NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  TournamentError,
  defaultDb,
  getTournamentDetail,
} from "@/lib/tournaments";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const me = await requireCurrentProfile().catch(() => null);
    const detail = await getTournamentDetail(defaultDb, id, me?.id ?? null);
    if (!detail) {
      return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
    }
    return NextResponse.json({ ...detail, signedIn: Boolean(me), viewerId: me?.id ?? null });
  } catch (err) {
    if (err instanceof TournamentError) {
      return NextResponse.json(
        { error: err.message, code: err.code ?? null },
        { status: err.status }
      );
    }
    console.error("[tournament detail]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Failed to load tournament" }, { status: 500 });
  }
}
