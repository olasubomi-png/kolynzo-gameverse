# Gaming Marketplace (Phase 10)

Mobile-first marketplace at `/marketplace`. Gamers list gaming gear,
buyers contact sellers through existing KOLYNZO direct messages.
**There is no checkout or payment gateway** — payment and delivery
are arranged by the users in DM. Phone numbers are never collected
or shown.

## Apply the migration (manual, production)

1. Open Neon → SQL Editor on the **production branch** (the one
   matching Vercel's `DATABASE_URL`).
2. Migrations must be applied in order; 013 assumes 001–012 are in.
3. Paste and run `migrations/013_marketplace.sql`. It is additive
   and idempotent: new tables `marketplace_listings`,
   `marketplace_listing_images`, `marketplace_reports`, plus
   `marketplace_listing_id` / `marketplace_event` columns on
   `gamer_notifications` and a notification type check that keeps
   every existing type (`like`, `comment`, `reply`, `follow`,
   `message`, `live`, `tournament`) and adds `marketplace`.
4. Verify: `GET /api/marketplace` returns `{"listings":[],...}`
   instead of `503 migration_required`, and `/marketplace` shows
   the browse UI instead of the setup notice.

Before 013 is applied the site degrades gracefully: `/marketplace`
shows a setup state, the API returns `503 migration_required`, the
profile Marketplace tab shows an error with retry, and existing
notifications keep working (schema fallbacks in `lib/notifications.ts`).

> ⚠️ Never re-run older migrations alone after 013 — their
> notification type checks do not include `marketplace` (same rule
> as 009/010 after 011, and 011 after 012).

## How it works

- **Browse** (`/marketplace`): search title/description/location/
  category (ILIKE, wildcards escaped), category chips (consoles,
  controllers & accessories, PCs & components, games, accounts &
  collectibles, services & coaching), sort newest / price low→high /
  price high→low, sold items hidden by default with a "Show sold"
  toggle, paginated 24 at a time.
- **Create/edit** (`/marketplace/new`, `/marketplace/[id]/edit`):
  signed-in only. 1–6 images uploaded through the existing
  `/api/upload` Vercel Blob route (`kind=marketplace`, JPEG/PNG/
  WebP/GIF, 2MB each); first image is the cover. The API only
  accepts image URLs from our Blob store. Fields: title,
  description, category, price, condition, location, contact
  preference — all validated server-side in `lib/marketplace.ts`.
- **Price**: integer kobo in Neon (`price_kobo`, 100 = ₦1), NGN
  only, ₦1–₦1,000,000,000, formatted as ₦ in the UI.
- **Condition**: New / Like new / Used - good / Used - fair /
  For parts. **Contact preference**: "KOLYNZO DM only" or
  "DM preferred" — contact always happens via DM either way.
- **Detail** (`/marketplace/[id]`): image gallery, seller profile
  link, price/condition/location, **Contact seller** opens (or
  creates) the 1:1 DM conversation; on first contact only, a
  prefilled message naming the listing and price is sent and the
  seller gets one deduped notification. Repeat clicks just reopen
  the chat.
- **Owner actions**: edit, mark sold / mark available, delete
  (branded confirm modal). Ownership is enforced server-side on
  every mutation; non-owners get 403.
- **Reports**: one report per gamer per listing (reason + optional
  details). The seller is notified that the listing was reported
  **without revealing the reporter** (notification actor is the
  seller themself, allowed for `marketplace` by migration 013).
  Sellers see their open-report count on their listing page.
  There is **no admin UI yet** — reports sit in
  `marketplace_reports` (`open` → `reviewed`/`dismissed`/`actioned`)
  for manual review in Neon; `moderateReport()` in
  `lib/marketplace.ts` records an outcome and notifies the seller,
  ready to wire into a future admin tool.
- **Profiles**: Marketplace tab on `/u/[username]` lists the
  seller's listings (available + sold, clearly badged) with the
  active-listing count in the tab label and section header.
- **Notifications**: `type='marketplace'` with
  `marketplace_event` = `contact` | `report` | `moderated`, deduped
  via `dedupe_key`, rendered with the listing title and linking to
  the listing.

## Safety notes

- No payments are processed; warn users to inspect items, meet in
  public where possible, and never share passwords/one-time codes
  (especially for gaming-account listings).
- Image URL validation is server-side (Blob host only), but listing
  content itself is user-generated: reports + manual review are the
  moderation path for now. Auto-transcoding/virus scanning of
  uploads is out of scope.
- Search is simple ILIKE matching (no trigram index); fine at
  current scale, revisit if listings grow into the tens of
  thousands.

## Testing steps (after applying 013)

1. `/marketplace` loads with empty state; Sell → create a listing
   with 2+ photos, price, category, condition, location.
2. Listing appears in browse; search by a title word; filter by its
   category; sort by price both ways.
3. As a second account: open the listing, Contact seller → DM
   opens with the prefilled message; seller gets one notification;
   contact again → no duplicate message/notification.
4. Second account reports the listing → seller notified without
   reporter name; reporting again says already reported.
5. Seller marks sold → disappears from default browse, shows with
   "Show sold" and a Sold badge; mark available restores it.
6. Seller profile Marketplace tab shows the listing + active count.
7. Non-owner cannot edit/delete (403); owner delete removes it.
