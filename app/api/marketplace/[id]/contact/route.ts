import { NextRequest, NextResponse } from "next/server";
import {
  getOrCreateConversation,
  requireCurrentProfile,
  sendDirectMessage,
} from "@/lib/direct-messages";
import {
  MarketplaceError,
  contactListing,
  defaultDb,
} from "@/lib/marketplace";
import { formatNgn } from "@/lib/marketplace-types";

/**
 * Contact the seller through KOLYNZO direct messaging.
 * First contact: seller gets a (deduped) marketplace notification and
 * a prefilled DM naming the listing. Repeat clicks just reopen the
 * existing conversation without spamming the seller.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const me = await requireCurrentProfile();
    if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { listing, firstContact } = await contactListing(defaultDb, me, id);
    const conversation = await getOrCreateConversation(me, {
      profileId: listing.seller.id,
    });

    if (firstContact) {
      try {
        await sendDirectMessage({
          conversationId: conversation.id,
          meId: me.id,
          body: `Hi @${listing.seller.username}! I'm interested in your marketplace listing "${listing.title}" (${formatNgn(listing.priceKobo)}). Is it still available?`,
        });
      } catch (err) {
        // The conversation still opens; the buyer can type manually.
        console.error(
          "[marketplace contact prefill]",
          err instanceof Error ? err.message : err
        );
      }
    }

    return NextResponse.json({
      conversationId: conversation.id,
      firstContact,
    });
  } catch (err) {
    if (err instanceof MarketplaceError) {
      return NextResponse.json(
        { error: err.message, code: err.code ?? null },
        { status: err.status }
      );
    }
    console.error("[marketplace contact]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not contact seller" }, { status: 500 });
  }
}
