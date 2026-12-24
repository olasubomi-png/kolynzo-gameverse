-- Phase 8: gaming live streaming foundation (additive only)
-- Apply manually in Neon. This migration does not delete or overwrite
-- any existing user data, and it does not configure a streaming
-- provider: ingest/playback endpoints are supplied via environment
-- variables (see docs/streaming.md). Stream keys are never stored in
-- plain text; only a SHA-256 hash is kept.

CREATE TABLE IF NOT EXISTS live_streams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Public identifier used in /live/<public_id> URLs and as the
  -- provider stream path. It is not a secret.
  public_id TEXT NOT NULL UNIQUE,
  creator_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  game_category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'live'
    CHECK (status IN ('live', 'ended')),
  -- SHA-256 hex hash of the per-stream secret key. The plain key is
  -- shown to the owning creator exactly once (at creation/rotation).
  stream_key_hash TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT live_streams_title_len CHECK (
    char_length(title) BETWEEN 3 AND 120
  ),
  CONSTRAINT live_streams_game_len CHECK (
    char_length(game_category) BETWEEN 1 AND 60
  ),
  CONSTRAINT live_streams_description_len CHECK (
    char_length(description) <= 500
  ),
  CONSTRAINT live_streams_ended_consistency CHECK (
    (status = 'live' AND ended_at IS NULL)
    OR (status = 'ended' AND ended_at IS NOT NULL)
  )
);

-- One active stream per creator.
CREATE UNIQUE INDEX IF NOT EXISTS uq_live_streams_one_live_per_creator
  ON live_streams (creator_id)
  WHERE status = 'live';

-- Discovery: currently live streams, newest first.
CREATE INDEX IF NOT EXISTS idx_live_streams_live_started
  ON live_streams (started_at DESC)
  WHERE status = 'live';

CREATE INDEX IF NOT EXISTS idx_live_streams_creator_started
  ON live_streams (creator_id, started_at DESC);

-- Live chat, kept separate from community group chat and DMs.
CREATE TABLE IF NOT EXISTS live_chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id UUID NOT NULL REFERENCES live_streams(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT live_chat_messages_body_len CHECK (
    char_length(body) BETWEEN 1 AND 500
  )
);

CREATE INDEX IF NOT EXISTS idx_live_chat_stream_created
  ON live_chat_messages (stream_id, created_at DESC, id DESC)
  WHERE deleted_at IS NULL;

-- Anti-spam rate checks per author.
CREATE INDEX IF NOT EXISTS idx_live_chat_author_created
  ON live_chat_messages (author_id, created_at DESC);

-- Viewer presence heartbeats for viewer counts. viewer_key is the
-- signed-in profile id or a random per-browser key for guests; rows
-- expire by last_seen_at (counted only while fresh, pruned lazily).
CREATE TABLE IF NOT EXISTS live_viewers (
  stream_id UUID NOT NULL REFERENCES live_streams(id) ON DELETE CASCADE,
  viewer_key TEXT NOT NULL,
  profile_id UUID REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (stream_id, viewer_key)
);

CREATE INDEX IF NOT EXISTS idx_live_viewers_stream_seen
  ON live_viewers (stream_id, last_seen_at DESC);

-- Notify followers when a creator goes live, via the existing
-- notification system. One notification per recipient + stream, so
-- retries/re-starts of the same session never duplicate.
ALTER TABLE gamer_notifications
  ADD COLUMN IF NOT EXISTS stream_id UUID
    REFERENCES live_streams(id) ON DELETE CASCADE;

ALTER TABLE gamer_notifications
  DROP CONSTRAINT IF EXISTS gamer_notifications_type_check;

ALTER TABLE gamer_notifications
  ADD CONSTRAINT gamer_notifications_type_check
    CHECK (type IN ('like', 'comment', 'reply', 'follow', 'message', 'live'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_gamer_notifications_live
  ON gamer_notifications (recipient_id, stream_id)
  WHERE type = 'live' AND stream_id IS NOT NULL;
