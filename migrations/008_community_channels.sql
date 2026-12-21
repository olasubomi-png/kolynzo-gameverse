-- Phase 6B: community channels and group chat (additive)

CREATE TABLE IF NOT EXISTS community_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id UUID NOT NULL REFERENCES gaming_communities(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  channel_type TEXT NOT NULL DEFAULT 'text'
    CHECK (channel_type IN ('text', 'announcements', 'game')),
  created_by UUID REFERENCES gamer_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT community_channels_name_len CHECK (char_length(name) BETWEEN 1 AND 48),
  CONSTRAINT community_channels_slug_format CHECK (
    slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 1 AND 48
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_community_channels_slug
  ON community_channels (community_id, slug);

CREATE INDEX IF NOT EXISTS idx_community_channels_community
  ON community_channels (community_id, created_at ASC);

CREATE TABLE IF NOT EXISTS community_channel_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL REFERENCES community_channels(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT community_channel_messages_body_len CHECK (
    char_length(body) BETWEEN 1 AND 2000
  )
);

CREATE INDEX IF NOT EXISTS idx_community_channel_messages_channel
  ON community_channel_messages (channel_id, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_community_channel_messages_author
  ON community_channel_messages (author_id, created_at DESC);
