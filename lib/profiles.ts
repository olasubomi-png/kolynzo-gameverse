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
  return base || "gamer";
}

/**
 * Ensure a gamer profile exists for the authenticated Neon Auth user.
 * Idempotent — safe on every sign-in / registration.
 */
export async function ensureGamerProfile(input: {
  authUserId: string;
  email?: string | null;
  name?: string | null;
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
    let username = slugifyUsername(emailLocal);
    let attempt = 0;

    while (attempt < 8) {
      const candidate =
        attempt === 0 ? username : `${username}${Math.floor(Math.random() * 9000 + 1000)}`;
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
          attempt += 1;
          continue;
        }
        throw err;
      }
    }
    return null;
  } catch (err) {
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
