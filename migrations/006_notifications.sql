-- Phase 5: in-app notifications (additive)

CREATE TABLE IF NOT EXISTS gamer_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL
    CHECK (type IN ('like', 'comment', 'reply', 'follow')),
  video_id UUID REFERENCES gaming_videos(id) ON DELETE CASCADE,
  comment_id UUID REFERENCES gaming_video_comments(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT gamer_notifications_no_self CHECK (recipient_id <> actor_id)
);

CREATE INDEX IF NOT EXISTS idx_gamer_notifications_recipient
  ON gamer_notifications (recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gamer_notifications_unread
  ON gamer_notifications (recipient_id, created_at DESC)
  WHERE read_at IS NULL;

-- One like notification per actor/video/recipient
CREATE UNIQUE INDEX IF NOT EXISTS uq_gamer_notifications_like
  ON gamer_notifications (recipient_id, actor_id, video_id)
  WHERE type = 'like' AND video_id IS NOT NULL;

-- One follow notification per actor/recipient
CREATE UNIQUE INDEX IF NOT EXISTS uq_gamer_notifications_follow
  ON gamer_notifications (recipient_id, actor_id)
  WHERE type = 'follow';

-- One notification per comment/reply row
CREATE UNIQUE INDEX IF NOT EXISTS uq_gamer_notifications_comment
  ON gamer_notifications (comment_id)
  WHERE comment_id IS NOT NULL;
