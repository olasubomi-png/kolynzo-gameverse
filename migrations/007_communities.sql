-- Phase 6A: gaming communities foundation (additive)

CREATE TABLE IF NOT EXISTS gaming_communities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  game_category TEXT NOT NULL DEFAULT 'General',
  logo_url TEXT,
  banner_url TEXT,
  visibility TEXT NOT NULL DEFAULT 'public'
    CHECK (visibility IN ('public', 'private')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT gaming_communities_slug_format CHECK (
    slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 3 AND 48
  ),
  CONSTRAINT gaming_communities_name_len CHECK (
    char_length(name) BETWEEN 2 AND 64
  ),
  CONSTRAINT gaming_communities_logo_https CHECK (
    logo_url IS NULL OR logo_url LIKE 'https://%'
  ),
  CONSTRAINT gaming_communities_banner_https CHECK (
    banner_url IS NULL OR banner_url LIKE 'https://%'
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_gaming_communities_slug
  ON gaming_communities (slug);

CREATE INDEX IF NOT EXISTS idx_gaming_communities_game
  ON gaming_communities (game_category, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gaming_communities_created
  ON gaming_communities (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gaming_communities_owner
  ON gaming_communities (owner_id);

CREATE TABLE IF NOT EXISTS community_memberships (
  community_id UUID NOT NULL REFERENCES gaming_communities(id) ON DELETE CASCADE,
  gamer_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member'
    CHECK (role IN ('owner', 'admin', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (community_id, gamer_id)
);

CREATE INDEX IF NOT EXISTS idx_community_memberships_gamer
  ON community_memberships (gamer_id, joined_at DESC);

CREATE TABLE IF NOT EXISTS community_join_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id UUID NOT NULL REFERENCES gaming_communities(id) ON DELETE CASCADE,
  requester_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_community_join_request_pending
  ON community_join_requests (community_id, requester_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_community_join_requests_community
  ON community_join_requests (community_id, status, created_at DESC);
