-- Phase 7: one-to-one direct messages between gamers (additive only)
-- Apply manually in Neon. This migration does not delete or overwrite
-- any existing user data.

-- One conversation per unordered pair of gamers. The pair is stored in a
-- canonical order (user_one_id < user_two_id) so the unique index below
-- prevents duplicate conversations for the same two people.
CREATE TABLE IF NOT EXISTS dm_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_one_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  user_two_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT dm_conversations_no_self CHECK (user_one_id <> user_two_id),
  CONSTRAINT dm_conversations_canonical_pair CHECK (user_one_id < user_two_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_dm_conversations_pair
  ON dm_conversations (user_one_id, user_two_id);

CREATE INDEX IF NOT EXISTS idx_dm_conversations_user_one_activity
  ON dm_conversations (user_one_id, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_dm_conversations_user_two_activity
  ON dm_conversations (user_two_id, last_message_at DESC);

CREATE TABLE IF NOT EXISTS dm_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES dm_conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  CONSTRAINT dm_messages_body_len CHECK (
    char_length(body) BETWEEN 1 AND 2000
  )
);

-- Cursor pagination + latest-message lookups within a conversation.
CREATE INDEX IF NOT EXISTS idx_dm_messages_conversation_created
  ON dm_messages (conversation_id, created_at DESC, id DESC)
  WHERE deleted_at IS NULL;

-- Accurate unread counts per recipient.
CREATE INDEX IF NOT EXISTS idx_dm_messages_unread
  ON dm_messages (conversation_id, sender_id)
  WHERE read_at IS NULL AND deleted_at IS NULL;

-- Ephemeral typing state (one row per participant per conversation).
CREATE TABLE IF NOT EXISTS dm_typing (
  conversation_id UUID NOT NULL REFERENCES dm_conversations(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  typing_until TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (conversation_id, profile_id)
);

-- Last-active presence heartbeat (updated by polling clients, throttled
-- in the application layer).
CREATE TABLE IF NOT EXISTS gamer_presence (
  profile_id UUID PRIMARY KEY REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Integrate direct messages with the existing notification system.
-- One coalesced unread "message" notification per recipient + conversation;
-- the notification carries no message content, only who sent it.
ALTER TABLE gamer_notifications
  ADD COLUMN IF NOT EXISTS conversation_id UUID
    REFERENCES dm_conversations(id) ON DELETE CASCADE;

ALTER TABLE gamer_notifications
  DROP CONSTRAINT IF EXISTS gamer_notifications_type_check;

ALTER TABLE gamer_notifications
  ADD CONSTRAINT gamer_notifications_type_check
    CHECK (type IN ('like', 'comment', 'reply', 'follow', 'message'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_gamer_notifications_message
  ON gamer_notifications (recipient_id, conversation_id)
  WHERE type = 'message' AND conversation_id IS NOT NULL;
