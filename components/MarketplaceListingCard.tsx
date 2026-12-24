import Link from "next/link";
import { MapPin, Store } from "lucide-react";
import {
  categoryLabel,
  conditionLabel,
  formatNgn,
  type ListingSummary,
} from "@/lib/marketplace-types";

export function MarketplaceListingCard({
  listing,
}: {
  listing: ListingSummary;
}) {
  const sold = listing.status === "sold";
  return (
    <Link
      href={`/marketplace/${listing.id}`}
      className="group overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#121212] transition hover:border-[#FF3038]/50"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-[#1a1a1a]">
        {listing.images[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={listing.images[0]}
            alt={listing.title}
            className={`h-full w-full object-cover transition group-hover:scale-[1.03] ${
              sold ? "opacity-50 grayscale" : ""
            }`}
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1a1a1a] to-[#090909]">
            <Store className="h-10 w-10 text-[#FF3038]/60" aria-hidden />
          </div>
        )}
        <span
          className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
            sold
              ? "bg-[#2a2a2a] text-[#c0c0c0]"
              : "bg-[#FF3038] text-white"
          }`}
        >
          {sold ? "Sold" : "Available"}
        </span>
        {listing.images.length > 1 ? (
          <span className="absolute bottom-2 right-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
            {listing.images.length} photos
          </span>
        ) : null}
      </div>
      <div className="space-y-1 p-3">
        <p className="text-base font-bold text-white">
          {formatNgn(listing.priceKobo)}
        </p>
        <p className="line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-snug text-[#e8e8e8]">
          {listing.title}
        </p>
        <p className="truncate text-[11px] text-[#8a8a8a]">
          {categoryLabel(listing.category)} · {conditionLabel(listing.condition)}
        </p>
        <p className="flex items-center gap-1 truncate text-[11px] text-[#8a8a8a]">
          {listing.location ? (
            <>
              <MapPin className="h-3 w-3 shrink-0 text-[#FF3038]" aria-hidden />
              <span className="truncate">{listing.location}</span>
              <span aria-hidden>·</span>
            </>
          ) : null}
          <span className="truncate">@{listing.seller.username}</span>
        </p>
      </div>
    </Link>
  );
}
