import { NextRequest, NextResponse } from "next/server";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  MarketplaceError,
  defaultDb,
  deleteListing,
  getListingDetail,
  setListingStatus,
  updateListing,
} from "@/lib/marketplace";

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof MarketplaceError) {
    return NextResponse.json(
      { error: err.message, code: err.code ?? null },
      { status: err.status }
    );
  }
  console.error("[marketplace listing]", err instanceof Error ? err.message : err);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const me = await requireCurrentProfile().catch(() => null);
    const listing = await getListingDetail(defaultDb, id, me?.id ?? null);
    if (!listing) {
      return NextResponse.json({ error: "Listing not found" }, { status: 404 });
    }
    return NextResponse.json({ listing, signedIn: Boolean(me) });
  } catch (err) {
    return errorResponse(err, "Failed to load listing");
  }
}

/**
 * Owner-only update. Body either carries full listing fields (edit)
 * or { status: "available" | "sold" } (mark sold / relist).
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const me = await requireCurrentProfile();
    if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const listing =
      body && typeof body === "object" && "status" in body && !("title" in body)
        ? await setListingStatus(defaultDb, me, id, body.status)
        : await updateListing(defaultDb, me, id, body);
    return NextResponse.json({ listing });
  } catch (err) {
    return errorResponse(err, "Could not update listing");
  }
}

/** Owner-only delete. */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const me = await requireCurrentProfile();
    if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    await deleteListing(defaultDb, me, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "Could not delete listing");
  }
}
