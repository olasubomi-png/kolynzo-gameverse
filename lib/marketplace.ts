import type { GamerProfile } from "@/lib/profiles";
import { defaultDb, isUuid, type Db } from "@/lib/tournaments";
import {
  CONTACT_PREFERENCES,
  LISTING_CONDITIONS,
  MARKETPLACE_CATEGORIES,
  REPORT_REASONS,
  type ContactPreference,
  type ListingCondition,
  type ListingDetail,
  type ListingStatus,
  type ListingSummary,
  type MarketplaceCategory,
  type MarketplaceSort,
  type ReportReason,
} from "@/lib/marketplace-types";

export { defaultDb, isUuid, type Db };

/**
 * Phase 10: gaming marketplace.
 *
 * Listings with Blob-hosted images, NGN pricing (integer kobo),
 * search/category/sort discovery, owner-only edit/sold/delete,
 * buyer contact through existing direct messages, and per-user
 * deduped reports. No checkout or payment gateway: buyers and
 * sellers arrange payment/delivery themselves over DM.
 *
 * Every function takes an explicit Db executor (see lib/tournaments.ts)
 * so the engine is testable against an ephemeral Postgres; API routes
 * pass `defaultDb`. Authorization is enforced here, server-side.
 */

export class MarketplaceError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.name = "MarketplaceError";
    this.status = status;
    this.code = code;
  }
}

/* ---------- validation (pure, unit-tested) ---------- */

const CATEGORY_IDS = new Set<string>(MARKETPLACE_CATEGORIES.map((c) => c.id));
const CONDITION_IDS = new Set<string>(LISTING_CONDITIONS.map((c) => c.id));
const CONTACT_IDS = new Set<string>(CONTACT_PREFERENCES.map((c) => c.id));
const REASON_IDS = new Set<string>(REPORT_REASONS.map((r) => r.id));

export const MAX_LISTING_IMAGES = 6;
/** ₦1 .. ₦1,000,000,000 */
export const MIN_PRICE_KOBO = 100;
export const MAX_PRICE_KOBO = 100_000_000_000;

function validateText(
  input: unknown,
  label: string,
  opts: { min?: number; max: number; required?: boolean }
): string {
  if (input == null || input === "") {
    if (opts.required) throw new MarketplaceError(`${label} is required.`);
    return "";
  }
  if (typeof input !== "string") {
    throw new MarketplaceError(`${label} must be text.`);
  }
  const value = input.trim().replace(/\s+/g, " ");
  if (opts.min && value.length < opts.min) {
    throw new MarketplaceError(
      `${label} must be at least ${opts.min} characters.`
    );
  }
  if (value.length > opts.max) {
    throw new MarketplaceError(
      `${label} must be ${opts.max} characters or fewer.`
    );
  }
  return value;
}

export type ListingInput = {
  title: unknown;
  description?: unknown;
  category: unknown;
  /** Integer kobo (100 = ₦1). */
  priceKobo: unknown;
  condition: unknown;
  location?: unknown;
  contactPreference?: unknown;
  images: unknown;
};

export type ValidatedListing = {
  title: string;
  description: string;
  category: MarketplaceCategory;
  priceKobo: number;
  condition: ListingCondition;
  location: string;
  contactPreference: ContactPreference;
  images: string[];
};

export function validateImages(input: unknown): string[] {
  if (!Array.isArray(input) || input.length === 0) {
    throw new MarketplaceError("Add at least one product image.");
  }
  if (input.length > MAX_LISTING_IMAGES) {
    throw new MarketplaceError(
      `You can add up to ${MAX_LISTING_IMAGES} images per listing.`
    );
  }
  const urls: string[] = [];
  for (const raw of input) {
    if (typeof raw !== "string") {
      throw new MarketplaceError("Listing images must be uploaded image URLs.");
    }
    const url = raw.trim();
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new MarketplaceError("Listing images must be uploaded image URLs.");
    }
    // Images must come from our Vercel Blob store (uploaded through
    // /api/upload), never arbitrary hotlinks or inline data.
    if (
      parsed.protocol !== "https:" ||
      !parsed.hostname.endsWith(".public.blob.vercel-storage.com") ||
      url.length > 2048
    ) {
      throw new MarketplaceError(
        "Listing images must be uploaded through KOLYNZO image upload."
      );
    }
    if (!urls.includes(url)) urls.push(url);
  }
  return urls;
}

export function validateListingInput(input: ListingInput): ValidatedListing {
  const title = validateText(input.title, "Title", {
    min: 3,
    max: 120,
    required: true,
  });
  const description = validateText(input.description, "Description", {
    max: 4000,
  });
  if (
    typeof input.category !== "string" ||
    !CATEGORY_IDS.has(input.category)
  ) {
    throw new MarketplaceError("Select a valid category.");
  }
  const priceKobo = Number(input.priceKobo);
  if (
    !Number.isInteger(priceKobo) ||
    priceKobo < MIN_PRICE_KOBO ||
    priceKobo > MAX_PRICE_KOBO
  ) {
    throw new MarketplaceError("Enter a valid price in naira (₦1 or more).");
  }
  if (
    typeof input.condition !== "string" ||
    !CONDITION_IDS.has(input.condition)
  ) {
    throw new MarketplaceError("Select the item condition.");
  }
  const location = validateText(input.location, "Location", { max: 120 });
  const contactPreference =
    input.contactPreference == null || input.contactPreference === ""
      ? "dm-only"
      : input.contactPreference;
  if (
    typeof contactPreference !== "string" ||
    !CONTACT_IDS.has(contactPreference)
  ) {
    throw new MarketplaceError("Select a valid contact preference.");
  }
  return {
    title,
    description,
    category: input.category as MarketplaceCategory,
    priceKobo,
    condition: input.condition as ListingCondition,
    location,
    contactPreference: contactPreference as ContactPreference,
    images: validateImages(input.images),
  };
}

/* ---------- schema guard ---------- */

function isMissingSchema(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : "";
  return (
    msg.includes("marketplace_listings") ||
    msg.includes("marketplace_listing_images") ||
    msg.includes("marketplace_reports") ||
    msg.includes("marketplace_listing_id") ||
    msg.includes("marketplace_event")
  );
}

function setupError(): MarketplaceError {
  return new MarketplaceError(
    "The marketplace is not set up yet. Apply migrations/013_marketplace.sql in Neon.",
    503,
    "migration_required"
  );
}

async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof MarketplaceError) throw err;
    if (isMissingSchema(err)) throw setupError();
    throw err;
  }
}

/* ---------- mapping ---------- */

type ListingRow = Record<string, unknown>;

const LISTING_SELECT = `
  SELECT l.*,
    sp.username AS seller_username,
    sp.display_name AS seller_display_name,
    sp.avatar_url AS seller_avatar_url,
    COALESCE((
      SELECT array_agg(i.url ORDER BY i.position ASC)
      FROM marketplace_listing_images i
      WHERE i.listing_id = l.id
    ), ARRAY[]::text[]) AS image_urls
  FROM marketplace_listings l
  JOIN gamer_profiles sp ON sp.id = l.seller_id
`;

function mapListing(row: ListingRow, viewerId: string | null): ListingSummary {
  const images = Array.isArray(row.image_urls)
    ? row.image_urls.map(String)
    : [];
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description || ""),
    category: String(row.category) as MarketplaceCategory,
    priceKobo: Number(row.price_kobo),
    currency: "NGN",
    condition: String(row.condition) as ListingCondition,
    location: String(row.location || ""),
    contactPreference: String(row.contact_preference) as ContactPreference,
    status: String(row.status) as ListingStatus,
    images,
    seller: {
      id: String(row.seller_id),
      username: String(row.seller_username),
      displayName: String(row.seller_display_name),
      avatarUrl: row.seller_avatar_url ? String(row.seller_avatar_url) : null,
    },
    isOwner: Boolean(viewerId && viewerId === String(row.seller_id)),
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

async function fetchListingRow(
  db: Db,
  listingId: string
): Promise<ListingRow | null> {
  if (!isUuid(listingId)) return null;
  const res = await db.query(`${LISTING_SELECT} WHERE l.id = $1`, [listingId]);
  return res.rows[0] ?? null;
}

function requireOwned(row: ListingRow | null, me: GamerProfile): ListingRow {
  if (!row) throw new MarketplaceError("Listing not found.", 404);
  if (String(row.seller_id) !== me.id) {
    throw new MarketplaceError(
      "Only the seller can change this listing.",
      403
    );
  }
  return row;
}

/* ---------- notifications ---------- */

/**
 * Insert a marketplace notification; returns true when a new row was
 * created (dedupe_key makes repeats no-ops). Report notices use the
 * seller as actor so the reporter is never exposed.
 */
async function notify(
  db: Db,
  input: {
    recipientId: string;
    actorId: string;
    listingId: string;
    event: "contact" | "report" | "moderated";
    dedupeKey: string;
  }
): Promise<boolean> {
  const res = await db.query(
    `INSERT INTO gamer_notifications
       (recipient_id, actor_id, type, marketplace_listing_id,
        marketplace_event, dedupe_key)
     VALUES ($1, $2, 'marketplace', $3, $4, $5)
     ON CONFLICT DO NOTHING
     RETURNING id`,
    [
      input.recipientId,
      input.actorId,
      input.listingId,
      input.event,
      input.dedupeKey,
    ]
  );
  return res.rows.length > 0;
}

/* ---------- create / browse / detail ---------- */

async function replaceImages(
  db: Db,
  listingId: string,
  images: string[]
): Promise<void> {
  await db.query(
    `DELETE FROM marketplace_listing_images WHERE listing_id = $1`,
    [listingId]
  );
  for (let i = 0; i < images.length; i++) {
    await db.query(
      `INSERT INTO marketplace_listing_images (listing_id, url, position)
       VALUES ($1, $2, $3)`,
      [listingId, images[i], i]
    );
  }
}

export async function createListing(
  db: Db,
  seller: GamerProfile,
  input: ListingInput
): Promise<ListingSummary> {
  const v = validateListingInput(input);
  return guard(() =>
    db.transaction(async (tx) => {
      const res = await tx.query(
        `INSERT INTO marketplace_listings
           (seller_id, title, description, category, price_kobo,
            condition, location, contact_preference)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          seller.id,
          v.title,
          v.description,
          v.category,
          v.priceKobo,
          v.condition,
          v.location,
          v.contactPreference,
        ]
      );
      const id = String(res.rows[0].id);
      await replaceImages(tx, id, v.images);
      const row = await fetchListingRow(tx, id);
      return mapListing(row as ListingRow, seller.id);
    })
  );
}

export type BrowseOptions = {
  viewerId: string | null;
  q?: string | null;
  category?: string | null;
  sort?: string | null;
  includeSold?: boolean;
  sellerUsername?: string | null;
  limit?: number;
  offset?: number;
};

export async function listListings(
  db: Db,
  opts: BrowseOptions
): Promise<{ listings: ListingSummary[]; hasMore: boolean }> {
  const limit = Math.min(Math.max(opts.limit ?? 24, 1), 48);
  const offset = Math.max(opts.offset ?? 0, 0);
  const sort: MarketplaceSort =
    opts.sort === "price-asc" || opts.sort === "price-desc"
      ? opts.sort
      : "newest";
  const orderBy =
    sort === "price-asc"
      ? "l.price_kobo ASC, l.created_at DESC"
      : sort === "price-desc"
        ? "l.price_kobo DESC, l.created_at DESC"
        : "l.created_at DESC";

  const where: string[] = [];
  const params: unknown[] = [];
  if (!opts.includeSold) {
    where.push(`l.status = 'available'`);
  }
  if (opts.category && CATEGORY_IDS.has(opts.category)) {
    params.push(opts.category);
    where.push(`l.category = $${params.length}`);
  }
  if (opts.sellerUsername) {
    params.push(opts.sellerUsername.toLowerCase());
    where.push(`lower(sp.username) = $${params.length}`);
  }
  const q = (opts.q ?? "").trim().slice(0, 100);
  if (q) {
    // Escape LIKE wildcards so user input matches literally.
    const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
    params.push(pattern);
    const p = `$${params.length}`;
    where.push(
      `(l.title ILIKE ${p} OR l.description ILIKE ${p}
        OR l.location ILIKE ${p} OR l.category ILIKE ${p})`
    );
  }
  params.push(limit + 1, offset);
  const sql = `${LISTING_SELECT}
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY ${orderBy}
    LIMIT $${params.length - 1} OFFSET $${params.length}`;
  return guard(async () => {
    const res = await db.query(sql, params);
    const rows = res.rows.slice(0, limit);
    return {
      listings: rows.map((r) => mapListing(r, opts.viewerId)),
      hasMore: res.rows.length > limit,
    };
  });
}

export async function getListingDetail(
  db: Db,
  listingId: string,
  viewerId: string | null
): Promise<ListingDetail | null> {
  return guard(async () => {
    const row = await fetchListingRow(db, listingId);
    if (!row) return null;
    const summary = mapListing(row, viewerId);
    let reportCount: number | null = null;
    let viewerReported = false;
    if (summary.isOwner) {
      const res = await db.query(
        `SELECT COUNT(*)::int AS n FROM marketplace_reports
         WHERE listing_id = $1 AND status = 'open'`,
        [listingId]
      );
      reportCount = Number(res.rows[0]?.n ?? 0);
    } else if (viewerId) {
      const res = await db.query(
        `SELECT 1 FROM marketplace_reports
         WHERE listing_id = $1 AND reporter_id = $2`,
        [listingId, viewerId]
      );
      viewerReported = res.rows.length > 0;
    }
    return { ...summary, reportCount, viewerReported };
  });
}

/** Active (available) listing count for a seller profile. */
export async function sellerActiveListingCount(
  db: Db,
  sellerId: string
): Promise<number> {
  return guard(async () => {
    const res = await db.query(
      `SELECT COUNT(*)::int AS n FROM marketplace_listings
       WHERE seller_id = $1 AND status = 'available'`,
      [sellerId]
    );
    return Number(res.rows[0]?.n ?? 0);
  });
}

/* ---------- owner actions ---------- */

export async function updateListing(
  db: Db,
  me: GamerProfile,
  listingId: string,
  input: ListingInput
): Promise<ListingSummary> {
  const v = validateListingInput(input);
  return guard(() =>
    db.transaction(async (tx) => {
      requireOwned(await fetchListingRow(tx, listingId), me);
      await tx.query(
        `UPDATE marketplace_listings
         SET title = $2, description = $3, category = $4,
             price_kobo = $5, condition = $6, location = $7,
             contact_preference = $8, updated_at = NOW()
         WHERE id = $1`,
        [
          listingId,
          v.title,
          v.description,
          v.category,
          v.priceKobo,
          v.condition,
          v.location,
          v.contactPreference,
        ]
      );
      await replaceImages(tx, listingId, v.images);
      const row = await fetchListingRow(tx, listingId);
      return mapListing(row as ListingRow, me.id);
    })
  );
}

export async function setListingStatus(
  db: Db,
  me: GamerProfile,
  listingId: string,
  status: unknown
): Promise<ListingSummary> {
  if (status !== "available" && status !== "sold") {
    throw new MarketplaceError("Status must be available or sold.");
  }
  return guard(() =>
    db.transaction(async (tx) => {
      requireOwned(await fetchListingRow(tx, listingId), me);
      await tx.query(
        `UPDATE marketplace_listings
         SET status = $2,
             sold_at = CASE WHEN $2 = 'sold' THEN NOW() ELSE NULL END,
             updated_at = NOW()
         WHERE id = $1`,
        [listingId, status]
      );
      const row = await fetchListingRow(tx, listingId);
      return mapListing(row as ListingRow, me.id);
    })
  );
}

export async function deleteListing(
  db: Db,
  me: GamerProfile,
  listingId: string
): Promise<void> {
  return guard(() =>
    db.transaction(async (tx) => {
      requireOwned(await fetchListingRow(tx, listingId), me);
      await tx.query(`DELETE FROM marketplace_listings WHERE id = $1`, [
        listingId,
      ]);
    })
  );
}

/* ---------- contact + report ---------- */

export type ContactResult = {
  listing: ListingSummary;
  /** True only on first contact (seller notification created). The
   *  route sends the prefilled DM only then, so repeat clicks just
   *  reopen the conversation without spamming the seller. */
  firstContact: boolean;
};

export async function contactListing(
  db: Db,
  buyer: GamerProfile,
  listingId: string
): Promise<ContactResult> {
  return guard(() =>
    db.transaction(async (tx) => {
      const row = await fetchListingRow(tx, listingId);
      if (!row) throw new MarketplaceError("Listing not found.", 404);
      const listing = mapListing(row, buyer.id);
      if (listing.seller.id === buyer.id) {
        throw new MarketplaceError("This is your own listing.");
      }
      const firstContact = await notify(tx, {
        recipientId: listing.seller.id,
        actorId: buyer.id,
        listingId,
        event: "contact",
        dedupeKey: `marketplace:contact:${listingId}:${buyer.id}`,
      });
      return { listing, firstContact };
    })
  );
}

export async function reportListing(
  db: Db,
  reporter: GamerProfile,
  listingId: string,
  input: { reason: unknown; details?: unknown }
): Promise<{ alreadyReported: boolean }> {
  if (typeof input.reason !== "string" || !REASON_IDS.has(input.reason)) {
    throw new MarketplaceError("Select a reason for reporting.");
  }
  const reason = input.reason as ReportReason;
  const details = validateText(input.details, "Details", { max: 1000 });
  return guard(() =>
    db.transaction(async (tx) => {
      const row = await fetchListingRow(tx, listingId);
      if (!row) throw new MarketplaceError("Listing not found.", 404);
      const listing = mapListing(row, reporter.id);
      if (listing.seller.id === reporter.id) {
        throw new MarketplaceError("You cannot report your own listing.");
      }
      const inserted = await tx.query(
        `INSERT INTO marketplace_reports (listing_id, reporter_id, reason, details)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (listing_id, reporter_id) DO NOTHING
         RETURNING id`,
        [listingId, reporter.id, reason, details]
      );
      if (inserted.rows.length === 0) {
        return { alreadyReported: true };
      }
      // Notify the seller without revealing the reporter: actor is the
      // seller themself (allowed for 'marketplace' by migration 013).
      await notify(tx, {
        recipientId: listing.seller.id,
        actorId: listing.seller.id,
        listingId,
        event: "report",
        dedupeKey: `marketplace:report:${String(inserted.rows[0].id)}`,
      });
      return { alreadyReported: false };
    })
  );
}

/**
 * For future moderation tooling (no admin UI in Phase 10): record a
 * moderation outcome on a report and notify the seller. Not exposed
 * through any API route yet.
 */
export async function moderateReport(
  db: Db,
  reportId: string,
  status: "reviewed" | "dismissed" | "actioned"
): Promise<void> {
  return guard(() =>
    db.transaction(async (tx) => {
      const res = await tx.query(
        `UPDATE marketplace_reports SET status = $2
         WHERE id = $1
         RETURNING listing_id`,
        [reportId, status]
      );
      if (res.rows.length === 0) {
        throw new MarketplaceError("Report not found.", 404);
      }
      const listingId = String(res.rows[0].listing_id);
      const row = await fetchListingRow(tx, listingId);
      if (!row) return;
      const sellerId = String(row.seller_id);
      await notify(tx, {
        recipientId: sellerId,
        actorId: sellerId,
        listingId,
        event: "moderated",
        dedupeKey: `marketplace:moderated:${reportId}:${status}`,
      });
    })
  );
}
