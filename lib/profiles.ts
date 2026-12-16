import { query } from "@/lib/db";

export type GamerProfile = {
  id: string;
  authUserId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  bio: string | null;
  isPrivate: boolean;
  favoriteGames: string[];
  createdAt: string;
  updatedAt: string;
};

/** Safe fields for non-owners viewing a private profile. */
export type PublicProfileView = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isPrivate: boolean;
  createdAt: string;
  bio: string | null;
  coverUrl: string | null;
  favoriteGames: string[];
  restricted: boolean;
};

export type FollowRequestRow = {
  id: string;
  status: string;
  createdAt: string;
  requester: Pick<GamerProfile, "id" | "username" | "displayName" | "avatarUrl">;
};

export class ProfileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProfileError";
  }
}

export const ALLOWED_GAMES = [
  "Free Fire",
  "PUBG Mobile",
  "Call of Duty Mobile",
  "Fortnite",
  "Minecraft",
  "Valorant",
  "GTA V",
] as const;

function mapRow(row: Record<string, unknown>): GamerProfile {
  const games = row.favorite_games;
  return {
    id: String(row.id),
    authUserId: String(row.auth_user_id),
    username: String(row.username),
    displayName: String(row.display_name),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    coverUrl: row.cover_url ? String(row.cover_url) : null,
    bio: row.bio != null ? String(row.bio) : null,
    isPrivate: Boolean(row.is_private),
    favoriteGames: Array.isArray(games)
      ? games.map(String)
      : typeof games === "string"
        ? (JSON.parse(games) as string[])
        : [],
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

export function validateUsername(username: string): string | null {
  const u = username.trim();
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(u)) {
    return "Username must be 3–20 characters and use only letters, numbers, and underscores.";
  }
  return null;
}

export function sanitizeBio(bio: string | null | undefined): string | null {
  if (bio == null) return null;
  const t = bio.trim().slice(0, 500);
  return t || null;
}

export function sanitizeDisplayName(name: string): string {
  return name.trim().slice(0, 48);
}

/** Only http(s) URLs — never store base64/data URLs in the database. */
export function sanitizeImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const t = url.trim();
  if (!t) return null;
  if (t.startsWith("data:")) {
    throw new ProfileError(
      "Inline images are not stored. Upload an image file instead."
    );
  }
  if (!/^https:\/\//i.test(t)) {
    throw new ProfileError("Image URL must use HTTPS.");
  }
  if (t.length > 2048) {
    throw new ProfileError("Image URL is too long.");
  }
  return t;
}

export function normalizeFavoriteGames(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const allowed = new Set<string>(ALLOWED_GAMES);
  const out: string[] = [];
  for (const g of input) {
    const s = String(g);
    if (allowed.has(s) && !out.includes(s)) out.push(s);
  }
  return out.slice(0, 7);
}

export function toPublicView(
  profile: GamerProfile,
  opts: { isOwner: boolean; isApprovedFollower: boolean }
): PublicProfileView {
  const canSeeDetails =
    opts.isOwner || !profile.isPrivate || opts.isApprovedFollower;

  if (canSeeDetails) {
    return {
      id: profile.id,
      username: profile.username,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      coverUrl: profile.coverUrl,
      bio: profile.bio,
      isPrivate: profile.isPrivate,
      favoriteGames: profile.favoriteGames,
      createdAt: profile.createdAt,
      restricted: false,
    };
  }

  return {
    id: profile.id,
    username: profile.username,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl,
    coverUrl: null,
    bio: null,
    isPrivate: true,
    favoriteGames: [],
    createdAt: profile.createdAt,
    restricted: true,
  };
}

export async function ensureGamerProfile(input: {
  authUserId: string;
  email?: string | null;
  name?: string | null;
  username?: string | null;
}): Promise<GamerProfile | null> {
  if (!process.env.DATABASE_URL) return null;

  try {
    const existing = await query(
      `SELECT * FROM gamer_profiles WHERE auth_user_id = $1 LIMIT 1`,
      [input.authUserId]
    );
    if (existing.rows[0]) return mapRow(existing.rows[0]);

    const emailLocal = (input.email || "").split("@")[0] || "gamer";
    const displayName = sanitizeDisplayName(input.name || emailLocal || "Gamer");

    let preferred = (input.username || "").trim();
    if (preferred) {
      const invalid = validateUsername(preferred);
      if (invalid) throw new ProfileError(invalid);
      preferred = preferred.toLowerCase();
      const taken = await query(
        `SELECT 1 FROM gamer_profiles WHERE LOWER(username) = $1 LIMIT 1`,
        [preferred]
      );
      if (taken.rows[0]) throw new ProfileError("That username is already taken.");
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
    if (err instanceof ProfileError) throw err;
    console.error("[ensureGamerProfile]", err instanceof Error ? err.message : err);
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

export async function getProfileByUsername(
  username: string
): Promise<GamerProfile | null> {
  if (!process.env.DATABASE_URL) return null;
  const u = username.trim().toLowerCase();
  if (!u) return null;
  try {
    const res = await query(
      `SELECT * FROM gamer_profiles WHERE LOWER(username) = $1 LIMIT 1`,
      [u]
    );
    return res.rows[0] ? mapRow(res.rows[0]) : null;
  } catch {
    return null;
  }
}

/** Approved follows only. */
export async function getFollowCounts(profileId: string): Promise<{
  followers: number;
  following: number;
}> {
  try {
    const res = await query<{ followers: number; following: number }>(
      `SELECT
         (SELECT COUNT(*)::int FROM gamer_follows WHERE following_id = $1) AS followers,
         (SELECT COUNT(*)::int FROM gamer_follows WHERE follower_id = $1) AS following`,
      [profileId]
    );
    return {
      followers: res.rows[0]?.followers ?? 0,
      following: res.rows[0]?.following ?? 0,
    };
  } catch {
    return { followers: 0, following: 0 };
  }
}

export async function isFollowing(
  followerId: string,
  followingId: string
): Promise<boolean> {
  try {
    const res = await query(
      `SELECT 1 FROM gamer_follows WHERE follower_id = $1 AND following_id = $2 LIMIT 1`,
      [followerId, followingId]
    );
    return Boolean(res.rows[0]);
  } catch {
    return false;
  }
}

export async function getPendingRequest(
  requesterId: string,
  targetId: string
): Promise<{ id: string } | null> {
  try {
    const res = await query(
      `SELECT id FROM gamer_follow_requests
       WHERE requester_id = $1 AND target_id = $2 AND status = 'pending'
       LIMIT 1`,
      [requesterId, targetId]
    );
    return res.rows[0] ? { id: String(res.rows[0].id) } : null;
  } catch {
    return null;
  }
}

export async function followOrRequest(
  me: GamerProfile,
  target: GamerProfile
): Promise<"following" | "requested"> {
  if (me.id === target.id) {
    throw new ProfileError("You cannot follow yourself.");
  }
  if (await isFollowing(me.id, target.id)) {
    return "following";
  }

  if (target.isPrivate) {
    const existing = await getPendingRequest(me.id, target.id);
    if (existing) return "requested";
    try {
      await query(
        `INSERT INTO gamer_follow_requests (requester_id, target_id, status)
         VALUES ($1, $2, 'pending')`,
        [me.id, target.id]
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("uq_follow_request_pending") || msg.includes("unique")) {
        return "requested";
      }
      if (msg.includes("gamer_follow_requests")) {
        throw new ProfileError(
          "Follow requests table missing. Apply migrations/003_follow_requests.sql."
        );
      }
      throw new ProfileError("Could not send follow request.");
    }
    return "requested";
  }

  try {
    await query(
      `INSERT INTO gamer_follows (follower_id, following_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [me.id, target.id]
    );
  } catch {
    throw new ProfileError("Could not follow this gamer.");
  }
  try {
    const { createNotification } = await import("@/lib/notifications");
    await createNotification({
      recipientId: target.id,
      actorId: me.id,
      type: "follow",
    });
  } catch {
    /* never break follow on notification failure */
  }
  return "following";
}

export async function unfollowUser(
  followerId: string,
  followingId: string
): Promise<void> {
  await query(
    `DELETE FROM gamer_follows WHERE follower_id = $1 AND following_id = $2`,
    [followerId, followingId]
  );
  // Cancel pending request if any
  try {
    await query(
      `UPDATE gamer_follow_requests
       SET status = 'cancelled', updated_at = NOW()
       WHERE requester_id = $1 AND target_id = $2 AND status = 'pending'`,
      [followerId, followingId]
    );
  } catch {
    /* table may not exist yet */
  }
}

export async function cancelFollowRequest(
  requesterId: string,
  targetId: string
): Promise<void> {
  await query(
    `UPDATE gamer_follow_requests
     SET status = 'cancelled', updated_at = NOW()
     WHERE requester_id = $1 AND target_id = $2 AND status = 'pending'`,
    [requesterId, targetId]
  );
}

export async function respondToFollowRequest(input: {
  ownerProfileId: string;
  requestId: string;
  approve: boolean;
}): Promise<void> {
  const { withTransaction } = await import("@/lib/db");
  await withTransaction(async (client) => {
    const res = await client.query(
      `SELECT * FROM gamer_follow_requests
       WHERE id = $1 AND target_id = $2 AND status = 'pending'
       FOR UPDATE`,
      [input.requestId, input.ownerProfileId]
    );
    const row = res.rows[0];
    if (!row) throw new ProfileError("Request not found.");

    const requesterId = String(row.requester_id);
    if (requesterId === input.ownerProfileId) {
      throw new ProfileError("Invalid request.");
    }

    if (input.approve) {
      await client.query(
        `UPDATE gamer_follow_requests
         SET status = 'approved', updated_at = NOW()
         WHERE id = $1`,
        [input.requestId]
      );
      await client.query(
        `INSERT INTO gamer_follows (follower_id, following_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [requesterId, input.ownerProfileId]
      );
      // New follower after private approve → notify profile owner
      try {
        const { createNotification } = await import("@/lib/notifications");
        await createNotification({
          recipientId: input.ownerProfileId,
          actorId: requesterId,
          type: "follow",
        });
      } catch {
        /* ignore */
      }
    } else {
      await client.query(
        `UPDATE gamer_follow_requests
         SET status = 'rejected', updated_at = NOW()
         WHERE id = $1`,
        [input.requestId]
      );
    }
  });
}

export async function listIncomingFollowRequests(
  ownerProfileId: string
): Promise<FollowRequestRow[]> {
  try {
    const res = await query(
      `SELECT r.id, r.status, r.created_at,
              p.id AS pid, p.username, p.display_name, p.avatar_url
       FROM gamer_follow_requests r
       JOIN gamer_profiles p ON p.id = r.requester_id
       WHERE r.target_id = $1 AND r.status = 'pending'
       ORDER BY r.created_at DESC
       LIMIT 50`,
      [ownerProfileId]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      status: String(r.status),
      createdAt: new Date(String(r.created_at)).toISOString(),
      requester: {
        id: String(r.pid),
        username: String(r.username),
        displayName: String(r.display_name),
        avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
      },
    }));
  } catch {
    return [];
  }
}

export async function countIncomingFollowRequests(
  ownerProfileId: string
): Promise<number> {
  try {
    const res = await query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM gamer_follow_requests
       WHERE target_id = $1 AND status = 'pending'`,
      [ownerProfileId]
    );
    return res.rows[0]?.n ?? 0;
  } catch {
    return 0;
  }
}

export async function listFollowers(profileId: string, limit = 50) {
  const res = await query(
    `SELECT p.* FROM gamer_follows f
     JOIN gamer_profiles p ON p.id = f.follower_id
     WHERE f.following_id = $1
     ORDER BY f.created_at DESC
     LIMIT $2`,
    [profileId, limit]
  );
  return res.rows.map(mapRow);
}

export async function listFollowing(profileId: string, limit = 50) {
  const res = await query(
    `SELECT p.* FROM gamer_follows f
     JOIN gamer_profiles p ON p.id = f.following_id
     WHERE f.follower_id = $1
     ORDER BY f.created_at DESC
     LIMIT $2`,
    [profileId, limit]
  );
  return res.rows.map(mapRow);
}

export async function updateOwnProfile(
  authUserId: string,
  input: {
    displayName: string;
    username: string;
    bio?: string | null;
    avatarUrl?: string | null;
    coverUrl?: string | null;
    isPrivate?: boolean;
    favoriteGames?: string[];
  }
): Promise<GamerProfile> {
  const displayName = sanitizeDisplayName(input.displayName);
  if (!displayName) throw new ProfileError("Display name is required.");

  const usernameRaw = input.username.trim().toLowerCase();
  const uErr = validateUsername(usernameRaw);
  if (uErr) throw new ProfileError(uErr);

  const bio = sanitizeBio(input.bio);
  const avatarUrl = sanitizeImageUrl(input.avatarUrl);
  const coverUrl = sanitizeImageUrl(input.coverUrl);
  const favoriteGames = normalizeFavoriteGames(input.favoriteGames ?? []);
  const isPrivate = Boolean(input.isPrivate);

  const current = await getProfileByAuthUserId(authUserId);
  if (!current) throw new ProfileError("Profile not found.");

  if (usernameRaw !== current.username.toLowerCase()) {
    const taken = await query(
      `SELECT 1 FROM gamer_profiles
       WHERE LOWER(username) = $1 AND auth_user_id <> $2
       LIMIT 1`,
      [usernameRaw, authUserId]
    );
    if (taken.rows[0]) throw new ProfileError("That username is already taken.");
  }

  try {
    const res = await query(
      `UPDATE gamer_profiles SET
         display_name = $2,
         username = $3,
         bio = $4,
         avatar_url = $5,
         cover_url = $6,
         is_private = $7,
         favorite_games = $8::text[],
         updated_at = NOW()
       WHERE auth_user_id = $1
       RETURNING *`,
      [
        authUserId,
        displayName,
        usernameRaw,
        bio,
        avatarUrl,
        coverUrl,
        isPrivate,
        favoriteGames,
      ]
    );
    if (!res.rows[0]) throw new ProfileError("Profile not found.");
    return mapRow(res.rows[0]);
  } catch (err) {
    if (err instanceof ProfileError) throw err;
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("unique") || msg.includes("duplicate")) {
      throw new ProfileError("That username is already taken.");
    }
    throw new ProfileError("Could not save profile.");
  }
}
