import { NextRequest, NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  TournamentError,
  defaultDb,
  registerEntry,
  withdrawEntry,
} from "@/lib/tournaments";

/** POST {action:"register", teamName?, memberUsernames?} or {action:"withdraw"} */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const me = await requireCurrentProfile();
    if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    if (body.action === "withdraw") {
      await withdrawEntry(defaultDb, id, me);
      return NextResponse.json({ ok: true, withdrawn: true });
    }
    const result = await registerEntry(defaultDb, id, me, {
      teamName: body.teamName,
      memberUsernames: body.memberUsernames,
    });
    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    if (err instanceof TournamentError) {
      return NextResponse.json(
        { error: err.message, code: err.code ?? null },
        { status: err.status }
      );
    }
    console.error("[tournament register]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Registration failed" }, { status: 500 });
  }
}
