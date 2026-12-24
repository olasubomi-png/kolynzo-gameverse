-- Phase 9: gaming events & tournaments (additive only)
-- Apply manually in Neon. This migration does not delete or overwrite
-- any existing user data. Free entry only: there is deliberately no
-- payment, prize-pool or gambling support.
--
-- Requires migrations 001 (gamer_profiles), 006 (gamer_notifications),
-- 007 (gaming_communities) and, for the notification type check below
-- to keep every existing type, 009 ('message') and 010 ('live').

CREATE TABLE IF NOT EXISTS tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  -- Set only for community-only tournaments.
  community_id UUID REFERENCES gaming_communities(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  game_category TEXT NOT NULL,
  competition_type TEXT NOT NULL DEFAULT 'solo'
    CHECK (competition_type IN ('solo', 'team')),
  -- Players per entry: 1 for solo, 2-5 for team.
  team_size INT NOT NULL DEFAULT 1 CHECK (team_size BETWEEN 1 AND 5),
  max_participants INT NOT NULL CHECK (max_participants BETWEEN 2 AND 256),
  registration_opens_at TIMESTAMPTZ NOT NULL,
  registration_closes_at TIMESTAMPTZ NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  cover_url TEXT,
  visibility TEXT NOT NULL DEFAULT 'public'
    CHECK (visibility IN ('public', 'community')),
  rules TEXT NOT NULL DEFAULT '',
  match_format TEXT NOT NULL DEFAULT 'Single elimination',
  requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'upcoming'
    CHECK (status IN ('upcoming', 'ongoing', 'completed', 'cancelled')),
  champion_entry_id UUID,
  runner_up_entry_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT tournaments_title_len CHECK (
    char_length(title) BETWEEN 3 AND 120
  ),
  CONSTRAINT tournaments_description_len CHECK (
    char_length(description) <= 2000
  ),
  CONSTRAINT tournaments_rules_len CHECK (char_length(rules) <= 4000),
  CONSTRAINT tournaments_game_len CHECK (
    char_length(game_category) BETWEEN 1 AND 60
  ),
  CONSTRAINT tournaments_cover_https CHECK (
    cover_url IS NULL OR cover_url LIKE 'https://%'
  ),
  CONSTRAINT tournaments_dates_order CHECK (
    registration_opens_at < registration_closes_at
    AND registration_closes_at <= starts_at
  ),
  CONSTRAINT tournaments_community_visibility CHECK (
    (visibility = 'community' AND community_id IS NOT NULL)
    OR (visibility = 'public' AND community_id IS NULL)
  ),
  CONSTRAINT tournaments_team_size_type CHECK (
    (competition_type = 'solo' AND team_size = 1)
    OR (competition_type = 'team' AND team_size BETWEEN 2 AND 5)
  )
);

CREATE INDEX IF NOT EXISTS idx_tournaments_status_starts
  ON tournaments (status, starts_at ASC);

CREATE INDEX IF NOT EXISTS idx_tournaments_game_starts
  ON tournaments (game_category, starts_at ASC);

CREATE INDEX IF NOT EXISTS idx_tournaments_organizer
  ON tournaments (organizer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tournaments_community
  ON tournaments (community_id, starts_at ASC)
  WHERE community_id IS NOT NULL;

-- One row per registration: a solo gamer, or a team registered by its
-- captain. Withdrawn/rejected entries stay for history; the partial
-- unique indexes below only constrain active (pending/approved) rows,
-- so a gamer who withdrew may register again while registration is open.
CREATE TABLE IF NOT EXISTS tournament_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  captain_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  team_name TEXT,
  status TEXT NOT NULL DEFAULT 'approved'
    CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn')),
  seed INT CHECK (seed IS NULL OR seed >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT tournament_entries_team_name_len CHECK (
    team_name IS NULL OR char_length(team_name) BETWEEN 2 AND 48
  )
);

-- No duplicate active registration by the same captain.
CREATE UNIQUE INDEX IF NOT EXISTS uq_tournament_entries_active_captain
  ON tournament_entries (tournament_id, captain_id)
  WHERE status IN ('pending', 'approved');

-- No duplicate active team names (case-insensitive) in a tournament.
CREATE UNIQUE INDEX IF NOT EXISTS uq_tournament_entries_active_team_name
  ON tournament_entries (tournament_id, lower(team_name))
  WHERE status IN ('pending', 'approved') AND team_name IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tournament_entries_tournament_status
  ON tournament_entries (tournament_id, status, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_tournament_entries_captain
  ON tournament_entries (captain_id, created_at DESC);

-- Champion / runner-up point at entries; added after the entries table
-- exists to avoid a circular CREATE TABLE dependency.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'tournaments_champion_entry_fk'
  ) THEN
    ALTER TABLE tournaments
      ADD CONSTRAINT tournaments_champion_entry_fk
      FOREIGN KEY (champion_entry_id)
      REFERENCES tournament_entries(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'tournaments_runner_up_entry_fk'
  ) THEN
    ALTER TABLE tournaments
      ADD CONSTRAINT tournaments_runner_up_entry_fk
      FOREIGN KEY (runner_up_entry_id)
      REFERENCES tournament_entries(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Team rosters (solo entries have exactly one member: the captain).
-- tournament_id is denormalized so one gamer cannot be an active member
-- of two entries in the same tournament. Members are deactivated when
-- their entry is withdrawn or rejected, freeing them to join another.
CREATE TABLE IF NOT EXISTS tournament_entry_members (
  entry_id UUID NOT NULL REFERENCES tournament_entries(id) ON DELETE CASCADE,
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES gamer_profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('captain', 'member')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (entry_id, profile_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tournament_entry_members_active_profile
  ON tournament_entry_members (tournament_id, profile_id)
  WHERE is_active;

CREATE INDEX IF NOT EXISTS idx_tournament_entry_members_profile
  ON tournament_entry_members (profile_id, created_at DESC);

-- Single-elimination bracket matches. entry_two_id is NULL for a bye;
-- next_match_id/next_slot say where the winner advances.
CREATE TABLE IF NOT EXISTS tournament_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  round INT NOT NULL CHECK (round >= 1),
  position INT NOT NULL CHECK (position >= 1),
  entry_one_id UUID REFERENCES tournament_entries(id) ON DELETE SET NULL,
  entry_two_id UUID REFERENCES tournament_entries(id) ON DELETE SET NULL,
  winner_entry_id UUID REFERENCES tournament_entries(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN (
      'pending', 'ready', 'awaiting_confirmation',
      'disputed', 'completed', 'bye'
    )),
  score_one INT CHECK (score_one IS NULL OR score_one >= 0),
  score_two INT CHECK (score_two IS NULL OR score_two >= 0),
  submitted_by_entry_id UUID REFERENCES tournament_entries(id) ON DELETE SET NULL,
  submitted_by_profile_id UUID REFERENCES gamer_profiles(id) ON DELETE SET NULL,
  confirmed_by_profile_id UUID REFERENCES gamer_profiles(id) ON DELETE SET NULL,
  dispute_reason TEXT,
  scheduled_at TIMESTAMPTZ,
  next_match_id UUID REFERENCES tournament_matches(id) ON DELETE SET NULL,
  next_slot INT CHECK (next_slot IS NULL OR next_slot IN (1, 2)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT tournament_matches_dispute_len CHECK (
    dispute_reason IS NULL OR char_length(dispute_reason) <= 1000
  ),
  CONSTRAINT tournament_matches_no_self_match CHECK (
    entry_one_id IS NULL OR entry_two_id IS NULL
    OR entry_one_id <> entry_two_id
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tournament_matches_round_position
  ON tournament_matches (tournament_id, round, position);

CREATE INDEX IF NOT EXISTS idx_tournament_matches_tournament_status
  ON tournament_matches (tournament_id, status, round ASC, position ASC);

-- Tournament notifications reuse gamer_notifications. dedupe_key makes
-- each event idempotent per recipient (e.g. one "match ready" notice
-- per match, one completion notice per tournament) even on retries.
ALTER TABLE gamer_notifications
  ADD COLUMN IF NOT EXISTS tournament_id UUID
    REFERENCES tournaments(id) ON DELETE CASCADE;

ALTER TABLE gamer_notifications
  ADD COLUMN IF NOT EXISTS tournament_match_id UUID
    REFERENCES tournament_matches(id) ON DELETE CASCADE;

ALTER TABLE gamer_notifications
  ADD COLUMN IF NOT EXISTS dedupe_key TEXT;

-- Keep ALL existing types ('like','comment','reply','follow' from 006,
-- 'message' from 009, 'live' from 010) and add 'tournament'.
ALTER TABLE gamer_notifications
  DROP CONSTRAINT IF EXISTS gamer_notifications_type_check;

ALTER TABLE gamer_notifications
  ADD CONSTRAINT gamer_notifications_type_check
    CHECK (type IN (
      'like', 'comment', 'reply', 'follow', 'message', 'live', 'tournament'
    ));

CREATE UNIQUE INDEX IF NOT EXISTS uq_gamer_notifications_dedupe
  ON gamer_notifications (recipient_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_gamer_notifications_tournament
  ON gamer_notifications (tournament_id, created_at DESC)
  WHERE tournament_id IS NOT NULL;
