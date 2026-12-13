-- Additive: follow requests for private profiles. Do not alter 001/002.

CREATE TABLE IF NOT EXISTS gamer_follow_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  target_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT gamer_follow_requests_no_self CHECK (requester_id <> target_id)
);

-- One active pending request per pair
CREATE UNIQUE INDEX IF NOT EXISTS uq_follow_request_pending
  ON gamer_follow_requests (requester_id, target_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_follow_requests_target_pending
  ON gamer_follow_requests (target_id, status)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_follow_requests_requester
  ON gamer_follow_requests (requester_id, status);
