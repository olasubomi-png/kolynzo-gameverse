-- Phase 4: threaded comment replies (additive)

ALTER TABLE gaming_video_comments
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES gaming_video_comments(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_gaming_video_comments_parent
  ON gaming_video_comments (parent_id, created_at ASC)
  WHERE parent_id IS NOT NULL;
