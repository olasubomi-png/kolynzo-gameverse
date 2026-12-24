-- Phase 10: gaming marketplace (additive only)
-- Apply manually in Neon AFTER migrations 001-012. This migration does
-- not delete or overwrite any existing user data. There is deliberately
-- no payment gateway, checkout or escrow: buyers contact sellers via
-- KOLYNZO direct messages and arrange payment/delivery themselves.
--
-- Prices are stored as integer kobo (100 kobo = ₦1) in NGN.
-- Never re-run older migrations alone after this one: their
-- notification type checks do not include 'marketplace'.

CREATE TABLE IF NOT EXISTS marketplace_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (category IN (
    'consoles',
    'controllers-accessories',
    'pcs-components',
    'games',
    'accounts-collectibles',
    'services-coaching'
  )),
  price_kobo BIGINT NOT NULL
    CHECK (price_kobo BETWEEN 100 AND 100000000000),
  currency TEXT NOT NULL DEFAULT 'NGN' CHECK (currency = 'NGN'),
  condition TEXT NOT NULL CHECK (condition IN (
    'new', 'like-new', 'used-good', 'used-fair', 'for-parts'
  )),
  location TEXT NOT NULL DEFAULT '',
  -- Contact is always through KOLYNZO DMs; phone numbers are never
  -- collected or exposed by the marketplace.
  contact_preference TEXT NOT NULL DEFAULT 'dm-only'
    CHECK (contact_preference IN ('dm-only', 'dm-preferred')),
  status TEXT NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'sold')),
  sold_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT marketplace_listings_title_len CHECK (
    char_length(title) BETWEEN 3 AND 120
  ),
  CONSTRAINT marketplace_listings_description_len CHECK (
    char_length(description) <= 4000
  ),
  CONSTRAINT marketplace_listings_location_len CHECK (
    char_length(location) <= 120
  )
);

CREATE INDEX IF NOT EXISTS idx_marketplace_listings_browse
  ON marketplace_listings (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_listings_category
  ON marketplace_listings (category, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_listings_price
  ON marketplace_listings (status, price_kobo ASC);

CREATE INDEX IF NOT EXISTS idx_marketplace_listings_seller
  ON marketplace_listings (seller_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_listings_title_lower
  ON marketplace_listings (lower(title));

-- Product images (Vercel Blob URLs). Position 0 is the cover image.
-- The API enforces 1-6 images; the position check mirrors that here.
CREATE TABLE IF NOT EXISTS marketplace_listing_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL
    REFERENCES marketplace_listings(id) ON DELETE CASCADE,
  url TEXT NOT NULL CHECK (url LIKE 'https://%'),
  position INT NOT NULL CHECK (position BETWEEN 0 AND 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT marketplace_listing_images_url_len CHECK (
    char_length(url) <= 2048
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_marketplace_images_position
  ON marketplace_listing_images (listing_id, position);

CREATE UNIQUE INDEX IF NOT EXISTS uq_marketplace_images_url
  ON marketplace_listing_images (listing_id, url);

-- One report per gamer per listing. Reports are reviewed manually for
-- now (no admin UI in Phase 10); status tracks that workflow.
CREATE TABLE IF NOT EXISTS marketplace_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL
    REFERENCES marketplace_listings(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (reason IN (
    'scam', 'spam', 'prohibited-item', 'misleading', 'other'
  )),
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'reviewed', 'dismissed', 'actioned')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT marketplace_reports_details_len CHECK (
    char_length(details) <= 1000
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_marketplace_reports_reporter
  ON marketplace_reports (listing_id, reporter_id);

CREATE INDEX IF NOT EXISTS idx_marketplace_reports_listing
  ON marketplace_reports (listing_id, status, created_at DESC);

-- Marketplace notifications reuse gamer_notifications.
-- marketplace_event distinguishes buyer contact from report/moderation
-- notices. For report notices the actor is the seller themself so the
-- reporter's identity is never exposed; that needs the no-self check
-- relaxed for 'marketplace' as migration 012 did for 'tournament'.
ALTER TABLE gamer_notifications
  ADD COLUMN IF NOT EXISTS marketplace_listing_id UUID
    REFERENCES marketplace_listings(id) ON DELETE SET NULL;

ALTER TABLE gamer_notifications
  ADD COLUMN IF NOT EXISTS marketplace_event TEXT
    CHECK (marketplace_event IS NULL OR marketplace_event IN (
      'contact', 'report', 'moderated'
    ));

-- dedupe_key arrives with migration 011; create it here too so this
-- migration is safe even if applied out of order.
ALTER TABLE gamer_notifications
  ADD COLUMN IF NOT EXISTS dedupe_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_gamer_notifications_dedupe
  ON gamer_notifications (recipient_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;

-- Keep ALL existing types ('like','comment','reply','follow' from 006,
-- 'message' from 009, 'live' from 010, 'tournament' from 011) and add
-- 'marketplace'.
ALTER TABLE gamer_notifications
  DROP CONSTRAINT IF EXISTS gamer_notifications_type_check;

ALTER TABLE gamer_notifications
  ADD CONSTRAINT gamer_notifications_type_check
    CHECK (type IN (
      'like', 'comment', 'reply', 'follow', 'message', 'live',
      'tournament', 'marketplace'
    ));

ALTER TABLE gamer_notifications
  DROP CONSTRAINT IF EXISTS gamer_notifications_no_self;

ALTER TABLE gamer_notifications
  ADD CONSTRAINT gamer_notifications_no_self
  CHECK (
    recipient_id <> actor_id
    OR type IN ('tournament', 'marketplace')
  );

CREATE INDEX IF NOT EXISTS idx_gamer_notifications_marketplace
  ON gamer_notifications (marketplace_listing_id, created_at DESC)
  WHERE marketplace_listing_id IS NOT NULL;
