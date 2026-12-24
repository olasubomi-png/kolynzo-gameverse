import { MarketplaceClient } from "@/components/MarketplaceClient";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  MarketplaceError,
  defaultDb,
  listListings,
} from "@/lib/marketplace";
import type { ListingSummary } from "@/lib/marketplace-types";

export const metadata = { title: "Marketplace" };
export const dynamic = "force-dynamic";

export default async function MarketplacePage() {
  const me = await requireCurrentProfile().catch(() => null);
  let listings: ListingSummary[] = [];
  let hasMore = false;
  let setupRequired = false;
  try {
    const result = await listListings(defaultDb, {
      viewerId: me?.id ?? null,
      limit: 24,
    });
    listings = result.listings;
    hasMore = result.hasMore;
  } catch (err) {
    if (err instanceof MarketplaceError && err.code === "migration_required") {
      setupRequired = true;
    } else {
      throw err;
    }
  }
  return (
    <MarketplaceClient
      initialListings={listings}
      initialHasMore={hasMore}
      signedIn={Boolean(me)}
      setupRequired={setupRequired}
    />
  );
}
