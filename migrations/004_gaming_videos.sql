-- Phase 3B: gaming video feed (additive)

CREATE TABLE IF NOT EXISTS gaming_videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  video_url TEXT NOT NULL,
  thumbnail_url TEXT,
  caption TEXT NOT NULL DEFAULT '',
  game_title TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'public'
    CHECK (visibility IN ('public', 'followers', 'private')),
  status TEXT NOT NULL DEFAULT 'published'
    CHECK (status IN ('processing', 'published', 'failed', 'removed')),
  duration_seconds INT,
  byte_size INT,
  mime_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT gaming_videos_url_https CHECK (video_url LIKE 'https://%')
);

CREATE INDEX IF NOT EXISTS idx_gaming_videos_feed
  ON gaming_videos (status, visibility, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gaming_videos_creator
  ON gaming_videos (creator_id, created_at DESC);

CREATE TABLE IF NOT EXISTS gaming_video_likes (
  video_id UUID NOT NULL REFERENCES gaming_videos(id) ON DELETE CASCADE,
  gamer_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (video_id, gamer_id)
);

CREATE INDEX IF NOT EXISTS idx_gaming_video_likes_gamer
  ON gaming_video_likes (gamer_id);

CREATE TABLE IF NOT EXISTS gaming_video_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id UUID NOT NULL REFERENCES gaming_videos(id) ON DELETE CASCADE,
  gamer_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT gaming_video_comments_body_len CHECK (char_length(body) BETWEEN 1 AND 500)
);

CREATE INDEX IF NOT EXISTS idx_gaming_video_comments_video
  ON gaming_video_comments (video_id, created_at DESC);
