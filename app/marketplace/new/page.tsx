import Link from "next/link";
import { ListingForm } from "@/components/ListingForm";
import { requireCurrentProfile } from "@/lib/direct-messages";

export const metadata = { title: "Sell on Marketplace" };
export const dynamic = "force-dynamic";

export default async function NewListingPage() {
  const me = await requireCurrentProfile().catch(() => null);
  if (!me) {
    return (
      <div className="mx-auto max-w-lg space-y-3 pb-24 text-center">
        <h1 className="text-2xl font-bold text-white">Sell on KOLYNZO</h1>
        <p className="text-sm text-[#8a8a8a]">
          Sign in to create a marketplace listing.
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
  return <ListingForm />;
}
