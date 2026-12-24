import { NextRequest, NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  MarketplaceError,
  defaultDb,
  reportListing,
} from "@/lib/marketplace";

/** Report a listing (one report per gamer per listing). */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const me = await requireCurrentProfile();
    if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const result = await reportListing(defaultDb, me, id, body);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof MarketplaceError) {
      return NextResponse.json(
        { error: err.message, code: err.code ?? null },
        { status: err.status }
      );
    }
    console.error("[marketplace report]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not report listing" }, { status: 500 });
  }
}
