"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Search, Store } from "lucide-react";
import { MarketplaceListingCard } from "@/components/MarketplaceListingCard";
import {
  MARKETPLACE_CATEGORIES,
  type ListingSummary,
  type MarketplaceSort,
} from "@/lib/marketplace-types";

type Props = {
  initialListings: ListingSummary[];
  initialHasMore: boolean;
  signedIn: boolean;
  setupRequired: boolean;
};

const PAGE_SIZE = 24;

export function MarketplaceClient({
  initialListings,
  initialHasMore,
  signedIn,
  setupRequired,
}: Props) {
  const [listings, setListings] = useState(initialListings);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<string>("");
  const [sort, setSort] = useState<MarketplaceSort>("newest");
  const [includeSold, setIncludeSold] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstRender = useRef(true);

  const fetchListings = useCallback(
    async (offset: number, append: boolean) => {
      const params = new URLSearchParams({
        sort,
        limit: String(PAGE_SIZE),
        offset: String(offset),
      });
      if (q.trim()) params.set("q", q.trim());
      if (category) params.set("category", category);
      if (includeSold) params.set("includeSold", "1");
      const res = await fetch(`/api/marketplace?${params}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not load listings.");
      }
      const next: ListingSummary[] = Array.isArray(data.listings)
        ? data.listings
        : [];
      setListings((prev) => (append ? [...prev, ...next] : next));
      setHasMore(Boolean(data.hasMore));
    },
    [q, category, sort, includeSold]
  );

  // Refetch when filters change (debounced for search typing).
  useEffect(() => {
    if (setupRequired) return;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const t = setTimeout(() => {
      setLoading(true);
      setError(null);
      fetchListings(0, false)
        .catch((err) =>
          setError(err instanceof Error ? err.message : "Could not load listings.")
        )
        .finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(t);
  }, [fetchListings, setupRequired]);

  async function loadMore() {
    setLoadingMore(true);
    setError(null);
    try {
      await fetchListings(listings.length, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load more listings.");
    } finally {
      setLoadingMore(false);
    }
  }

  const filtering = Boolean(q.trim() || category || includeSold);

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-24">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white">
            <Store className="h-6 w-6 text-[#FF3038]" aria-hidden />
            Marketplace
          </h1>
          <p className="mt-1 text-sm text-[#8a8a8a]">
            Buy and sell gaming gear with the community. Contact sellers
            through KOLYNZO DMs — no checkout, arrange payment safely.
          </p>
        </div>
        <Link
          href={signedIn ? "/marketplace/new" : "/auth/sign-in"}
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FF3038] px-4 py-2 text-sm font-bold text-white hover:bg-[#c41e26]"
        >
          <Plus className="h-4 w-4" aria-hidden />
          Sell
        </Link>
      </header>

      {setupRequired ? (
        <div className="rounded-2xl border border-dashed border-[#2a2a2a] bg-[#121212] px-4 py-16 text-center">
          <Store className="mx-auto h-10 w-10 text-[#FF3038]/70" aria-hidden />
          <p className="mt-3 text-sm font-semibold text-white">
            Marketplace is almost ready
          </p>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#8a8a8a]">
            The marketplace database setup is pending. Listings will appear
            here once it is complete.
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            <label className="relative block">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a8a8a]"
                aria-hidden
              />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search consoles, controllers, games…"
                className="w-full rounded-full border border-[#2a2a2a] bg-[#121212] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-[#6a6a6a] focus:border-[#FF3038]/60 focus:outline-none"
                type="search"
                aria-label="Search listings"
              />
            </label>

            <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
              <CategoryChip
                active={category === ""}
                onClick={() => setCategory("")}
                label="All"
              />
              {MARKETPLACE_CATEGORIES.map((c) => (
                <CategoryChip
                  key={c.id}
                  active={category === c.id}
                  onClick={() => setCategory(c.id)}
                  label={c.label}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-[#c8c8c8]">
                Sort
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as MarketplaceSort)}
                  className="rounded-lg border border-[#2a2a2a] bg-[#121212] px-2 py-1.5 text-xs text-white focus:border-[#FF3038]/60 focus:outline-none"
                >
                  <option value="newest">Newest first</option>
                  <option value="price-asc">Price: low to high</option>
                  <option value="price-desc">Price: high to low</option>
                </select>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#c8c8c8]">
                <input
                  type="checkbox"
                  checked={includeSold}
                  onChange={(e) => setIncludeSold(e.target.checked)}
                  className="h-4 w-4 accent-[#FF3038]"
                />
                Show sold items
              </label>
              {loading ? (
                <span className="text-xs text-[#8a8a8a]">Loading…</span>
              ) : null}
            </div>
          </div>

          {error ? (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              {error}{" "}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => {
                  setError(null);
                  setLoading(true);
                  fetchListings(0, false)
                    .catch((err) =>
                      setError(
                        err instanceof Error
                          ? err.message
                          : "Could not load listings."
                      )
                    )
                    .finally(() => setLoading(false));
                }}
              >
                Retry
              </button>
            </div>
          ) : null}

          {listings.length === 0 && !loading ? (
            <div className="rounded-2xl border border-dashed border-[#2a2a2a] bg-[#121212] px-4 py-16 text-center">
              <Store className="mx-auto h-10 w-10 text-[#FF3038]/70" aria-hidden />
              <p className="mt-3 text-sm font-semibold text-white">
                {filtering
                  ? "No listings match your filters"
                  : "No listings yet"}
              </p>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#8a8a8a]">
                {filtering
                  ? "Try a different search or category."
                  : "Be the first to sell gaming gear to the community."}
              </p>
              {filtering ? (
                <button
                  type="button"
                  onClick={() => {
                    setQ("");
                    setCategory("");
                    setIncludeSold(false);
                  }}
                  className="mt-4 rounded-full border border-[#2a2a2a] px-4 py-2 text-xs font-semibold text-white hover:border-[#FF3038]/50"
                >
                  Clear filters
                </button>
              ) : (
                <Link
                  href={signedIn ? "/marketplace/new" : "/auth/sign-in"}
                  className="mt-4 inline-block rounded-full bg-[#FF3038] px-4 py-2 text-xs font-bold text-white"
                >
                  Create the first listing
                </Link>
              )}
            </div>
          ) : (
            <>
              <div
                className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 ${
                  loading ? "opacity-60" : ""
                }`}
              >
                {listings.map((listing) => (
                  <MarketplaceListingCard key={listing.id} listing={listing} />
                ))}
              </div>
              {hasMore ? (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => void loadMore()}
                    className="rounded-full border border-[#2a2a2a] px-5 py-2 text-sm font-semibold text-white hover:border-[#FF3038]/50 disabled:opacity-60"
                  >
                    {loadingMore ? "Loading…" : "Load more"}
                  </button>
                </div>
              ) : null}
            </>
          )}
        </>
      )}
    </div>
  );
}

function CategoryChip({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
        active
          ? "border-[#FF3038] bg-[#FF3038] text-white"
          : "border-[#2a2a2a] bg-[#121212] text-[#c8c8c8] hover:border-[#FF3038]/50"
      }`}
    >
      {label}
    </button>
  );
}
