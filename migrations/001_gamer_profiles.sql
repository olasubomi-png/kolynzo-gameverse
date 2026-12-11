-- Application gamer profiles linked to Neon Auth users.
-- Passwords are NEVER stored here; Neon Auth manages credentials.

CREATE TABLE IF NOT EXISTS gamer_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  bio TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gamer_profiles_username ON gamer_profiles (username);
CREATE INDEX IF NOT EXISTS idx_gamer_profiles_auth_user ON gamer_profiles (auth_user_id);
