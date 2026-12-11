import { query } from "@/lib/db";

export type GamerProfile = {
  id: string;
  authUserId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  createdAt: string;
  updatedAt: string;
};

export class ProfileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProfileError";
  }
}

function mapRow(row: Record<string, unknown>): GamerProfile {
  return {
    id: String(row.id),
    authUserId: String(row.auth_user_id),
    username: String(row.username),
    displayName: String(row.display_name),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    bio: row.bio ? String(row.bio) : null,
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

function slugifyUsername(source: string): string {
  const base = source
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);
  return base.length >= 3 ? base : (base + "gamer").slice(0, 20);
}

/** Returns an error message if invalid; null if valid. */
export function validateUsername(username: string): string | null {
  const u = username.trim();
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(u)) {
    return "Username must be 3–20 characters and use only letters, numbers, and underscores.";
  }
  return null;
}

/**
 * Ensure a gamer profile exists for the authenticated Neon Auth user.
 * Existing profiles are never overwritten (safe on sign-in).
 * Optional username is stored as username; display name stays separate.
 */
export async function ensureGamerProfile(input: {
  authUserId: string;
  email?: string | null;
  /** Display name (not username). */
  name?: string | null;
  /** Optional preferred username. */
  username?: string | null;
}): Promise<GamerProfile | null> {
  if (!process.env.DATABASE_URL) {
    return null;
  }

  try {
    const existing = await query(
      `SELECT * FROM gamer_profiles WHERE auth_user_id = $1 LIMIT 1`,
      [input.authUserId]
    );
    if (existing.rows[0]) {
      return mapRow(existing.rows[0]);
    }

    const emailLocal = (input.email || "").split("@")[0] || "gamer";
    const displayName = (input.name || emailLocal || "Gamer").trim().slice(0, 48);

    let preferred = (input.username || "").trim();
    if (preferred) {
      const invalid = validateUsername(preferred);
      if (invalid) {
        throw new ProfileError(invalid);
      }
      preferred = preferred.toLowerCase();

      const taken = await query(
        `SELECT 1 FROM gamer_profiles WHERE LOWER(username) = $1 LIMIT 1`,
        [preferred]
      );
      if (taken.rows[0]) {
        throw new ProfileError("That username is already taken.");
      }
    }

    const baseUsername = preferred || slugifyUsername(emailLocal);
    let attempt = 0;

    while (attempt < 10) {
      const candidate =
        attempt === 0
          ? baseUsername
          : `${baseUsername.slice(0, 16)}${Math.floor(Math.random() * 9000 + 1000)}`;
      try {
        const inserted = await query(
          `INSERT INTO gamer_profiles (auth_user_id, username, display_name, avatar_url, bio)
           VALUES ($1, $2, $3, NULL, NULL)
           RETURNING *`,
          [input.authUserId, candidate, displayName]
        );
        return mapRow(inserted.rows[0]);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("unique") || msg.includes("duplicate")) {
          if (preferred && attempt === 0) {
            throw new ProfileError("That username is already taken.");
          }
          attempt += 1;
          continue;
        }
        throw err;
      }
    }
    throw new ProfileError("Could not allocate a unique username. Try another.");
  } catch (err) {
    if (err instanceof ProfileError) {
      throw err;
    }
    console.error(
      "[ensureGamerProfile]",
      err instanceof Error ? err.message : err
    );
    return null;
  }
}

export async function getProfileByAuthUserId(
  authUserId: string
): Promise<GamerProfile | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    const res = await query(
      `SELECT * FROM gamer_profiles WHERE auth_user_id = $1 LIMIT 1`,
      [authUserId]
    );
    return res.rows[0] ? mapRow(res.rows[0]) : null;
  } catch {
    return null;
  }
}
