import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingForm } from "@/components/ListingForm";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  MarketplaceError,
  defaultDb,
  getListingDetail,
} from "@/lib/marketplace";

export const metadata = { title: "Edit listing" };
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function EditListingPage({ params }: Props) {
  const { id } = await params;
  const me = await requireCurrentProfile().catch(() => null);
  if (!me) {
    return (
      <div className="mx-auto max-w-lg space-y-3 pb-24 text-center">
        <h1 className="text-2xl font-bold text-white">Edit listing</h1>
        <p className="text-sm text-[#8a8a8a]">
          Sign in to edit your listing.
        </p>
        <Link
          href="/auth/sign-in"
          className="inline-block rounded-full bg-[#FF3038] px-5 py-2.5 text-sm font-bold text-white"
        >
          Sign in
        </Link>
      </div>
    );
  }
  let listing;
  try {
    listing = await getListingDetail(defaultDb, id, me.id);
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
  if (!listing.isOwner) {
    return (
      <div className="mx-auto max-w-lg space-y-3 pb-24 text-center">
        <h1 className="text-2xl font-bold text-white">Not your listing</h1>
        <p className="text-sm text-[#8a8a8a]">
          Only the seller can edit this listing.
        </p>
        <Link
          href={`/marketplace/${listing.id}`}
          className="inline-block rounded-full border border-[#2a2a2a] px-5 py-2.5 text-sm font-semibold text-white"
        >
          View listing
        </Link>
      </div>
    );
  }
  return <ListingForm existing={listing} />;
}
