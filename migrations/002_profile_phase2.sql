-- Phase 2: extend gamer profiles, follows, privacy (additive only)

ALTER TABLE gamer_profiles
  ADD COLUMN IF NOT EXISTS cover_url TEXT,
  ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS favorite_games TEXT[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS gamer_follows (
  follower_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  following_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id),
  CONSTRAINT gamer_follows_no_self CHECK (follower_id <> following_id)
);

CREATE INDEX IF NOT EXISTS idx_gamer_follows_following ON gamer_follows (following_id);
CREATE INDEX IF NOT EXISTS idx_gamer_follows_follower ON gamer_follows (follower_id);
