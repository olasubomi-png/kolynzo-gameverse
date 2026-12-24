import { notFound } from "next/navigation";
import { ListingDetailClient } from "@/components/ListingDetailClient";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  MarketplaceError,
  defaultDb,
  getListingDetail,
} from "@/lib/marketplace";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; updated?: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  try {
    const listing = await getListingDetail(defaultDb, id, null);
    if (listing) return { title: `${listing.title} · Marketplace` };
  } catch {
    /* setup pending */
  }
  return { title: "Marketplace listing" };
}

export default async function ListingPage({ params, searchParams }: Props) {
  const { id } = await params;
  const query = await searchParams;
  const me = await requireCurrentProfile().catch(() => null);
  let listing;
  try {
    listing = await getListingDetail(defaultDb, id, me?.id ?? null);
  } catch (err) {
    if (err instanceof MarketplaceError && err.code === "migration_required") {
      return (
        <div className="mx-auto max-w-lg pb-24 text-center">
          <h1 className="text-xl font-bold text-white">
            Marketplace is almost ready
          </h1>
          <p className="mt-2 text-sm text-[#8a8a8a]">
            The marketplace database setup is pending.
          </p>
        </div>
      );
    }
    throw err;
  }
  if (!listing) notFound();
  const banner = query.created
    ? "Listing published. Buyers can now contact you through DMs."
    : query.updated
      ? "Listing updated."
      : null;
  return (
    <ListingDetailClient
      initialListing={listing}
      signedIn={Boolean(me)}
      banner={banner}
    />
  );
}
