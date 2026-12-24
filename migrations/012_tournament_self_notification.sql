-- Phase 9 fix: allow a tournament registration-confirmation
-- notification to reach a gamer who is also the tournament organizer
-- (recipient_id = actor_id). All other notification types keep the
-- no-self rule. Additive + idempotent; apply manually in Neon.
-- Code degrades gracefully before this is applied (the confirmation
-- insert is skipped on the old constraint, registration still works).

ALTER TABLE gamer_notifications
  DROP CONSTRAINT IF EXISTS gamer_notifications_no_self;

ALTER TABLE gamer_notifications
  ADD CONSTRAINT gamer_notifications_no_self
  CHECK (recipient_id <> actor_id OR type = 'tournament');
