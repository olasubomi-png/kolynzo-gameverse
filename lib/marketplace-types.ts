/**
 * Phase 10 marketplace shared types/constants (client-safe: no DB or
 * server imports). Prices are integer kobo; format with formatNgn.
 */

export const MARKETPLACE_CATEGORIES = [
  { id: "consoles", label: "Gaming consoles" },
  { id: "controllers-accessories", label: "Controllers and accessories" },
  { id: "pcs-components", label: "Gaming PCs and components" },
  { id: "games", label: "Games" },
  { id: "accounts-collectibles", label: "Gaming accounts and collectibles" },
  { id: "services-coaching", label: "Gaming services and coaching" },
] as const;

export type MarketplaceCategory =
  (typeof MARKETPLACE_CATEGORIES)[number]["id"];

export function categoryLabel(id: string): string {
  return (
    MARKETPLACE_CATEGORIES.find((c) => c.id === id)?.label ?? "Gaming"
  );
}

export const LISTING_CONDITIONS = [
  { id: "new", label: "New" },
  { id: "like-new", label: "Like new" },
  { id: "used-good", label: "Used - good" },
  { id: "used-fair", label: "Used - fair" },
  { id: "for-parts", label: "For parts" },
] as const;

export type ListingCondition = (typeof LISTING_CONDITIONS)[number]["id"];

export function conditionLabel(id: string): string {
  return LISTING_CONDITIONS.find((c) => c.id === id)?.label ?? id;
}

export const CONTACT_PREFERENCES = [
  { id: "dm-only", label: "KOLYNZO DM only" },
  { id: "dm-preferred", label: "DM preferred" },
] as const;

export type ContactPreference =
  (typeof CONTACT_PREFERENCES)[number]["id"];

export const REPORT_REASONS = [
  { id: "scam", label: "Scam or fraud" },
  { id: "spam", label: "Spam" },
  { id: "prohibited-item", label: "Prohibited item" },
  { id: "misleading", label: "Misleading listing" },
  { id: "other", label: "Other" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["id"];

export type ListingStatus = "available" | "sold";
export type MarketplaceSort = "newest" | "price-asc" | "price-desc";

export type ListingSeller = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

export type ListingSummary = {
  id: string;
  title: string;
  description: string;
  category: MarketplaceCategory;
  priceKobo: number;
  currency: "NGN";
  condition: ListingCondition;
  location: string;
  contactPreference: ContactPreference;
  status: ListingStatus;
  images: string[];
  seller: ListingSeller;
  isOwner: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ListingDetail = ListingSummary & {
  /** Open report count; only populated for the seller. */
  reportCount: number | null;
  /** Whether the viewer already reported this listing. */
  viewerReported: boolean;
};

/** ₦ formatting: whole naira when kobo is a round amount. */
export function formatNgn(priceKobo: number): string {
  const naira = priceKobo / 100;
  const formatted = new Intl.NumberFormat("en-NG", {
    minimumFractionDigits: Number.isInteger(naira) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(naira);
  return `₦${formatted}`;
}
