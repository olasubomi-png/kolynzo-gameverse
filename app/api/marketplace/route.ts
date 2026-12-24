import { NextRequest, NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  MarketplaceError,
  createListing,
  defaultDb,
  listListings,
} from "@/lib/marketplace";

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof MarketplaceError) {
    return NextResponse.json(
      { error: err.message, code: err.code ?? null },
      { status: err.status }
    );
  }
  console.error("[marketplace]", err instanceof Error ? err.message : err);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

/** Browse listings: search, category filter, sort, sold toggle. */
export async function GET(req: NextRequest) {
  try {
    const me = await requireCurrentProfile().catch(() => null);
    const params = req.nextUrl.searchParams;
    const limit = Number(params.get("limit") ?? 24);
    const offset = Number(params.get("offset") ?? 0);
    const { listings, hasMore } = await listListings(defaultDb, {
      viewerId: me?.id ?? null,
      q: params.get("q"),
      category: params.get("category"),
      sort: params.get("sort"),
      includeSold: params.get("includeSold") === "1",
      sellerUsername: params.get("seller"),
      limit: Number.isFinite(limit) ? limit : 24,
      offset: Number.isFinite(offset) ? offset : 0,
    });
    return NextResponse.json({ listings, hasMore, signedIn: Boolean(me) });
  } catch (err) {
    return errorResponse(err, "Failed to load listings");
  }
}

/** Create a listing (signed-in gamers only). */
export async function POST(req: NextRequest) {
  try {
    const me = await requireCurrentProfile();
    if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const listing = await createListing(defaultDb, me, body);
    return NextResponse.json({ listing }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Could not create listing");
  }
}
