import { query, withTransaction } from "@/lib/db";

export const COMMUNITY_GAMES = [
  "Free Fire",
  "PUBG Mobile",
  "Call of Duty Mobile",
  "Fortnite",
  "Minecraft",
  "Valorant",
  "GTA V",
  "General",
  "Other",
] as const;

export type CommunityVisibility = "public" | "private";
export type MembershipRole = "owner" | "admin" | "member";

export type Community = {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  description: string;
  gameCategory: string;
  logoUrl: string | null;
  bannerUrl: string | null;
  visibility: CommunityVisibility;
  createdAt: string;
  updatedAt: string;
  memberCount: number;
};

export type CommunityMember = {
  gamerId: string;
  role: MembershipRole;
  joinedAt: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

export type JoinRequestRow = {
  id: string;
  status: string;
  createdAt: string;
  requester: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
};

export class CommunityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CommunityError";
  }
}

export function slugifyCommunityName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function validateSlug(slug: string): string {
  const s = slug.toLowerCase().trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) || s.length < 3 || s.length > 48) {
    throw new CommunityError(
      "Slug must be 3–48 characters: lowercase letters, numbers, and hyphens only."
    );
  }
  return s;
}

function mapCommunity(row: Record<string, unknown>): Community {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description || ""),
    gameCategory: String(row.game_category || "General"),
    logoUrl: row.logo_url ? String(row.logo_url) : null,
    bannerUrl: row.banner_url ? String(row.banner_url) : null,
    visibility: (row.visibility === "private" ? "private" : "public") as CommunityVisibility,
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
    memberCount: Number(row.member_count ?? 0),
  };
}

export async function createCommunity(input: {
  ownerId: string;
  name: string;
  slug: string;
  description?: string;
  gameCategory?: string;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  visibility?: CommunityVisibility;
}): Promise<Community> {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 64) {
    throw new CommunityError("Community name must be 2–64 characters.");
  }
  const slug = validateSlug(input.slug || slugifyCommunityName(name));
  const description = (input.description || "").trim().slice(0, 1000);
  const gameCategory = (input.gameCategory || "General").trim().slice(0, 48) || "General";
  const visibility = input.visibility === "private" ? "private" : "public";
  const logoUrl = input.logoUrl?.startsWith("https://") ? input.logoUrl : null;
  if (!logoUrl) {
    throw new CommunityError("A community logo is required. Upload an image before creating.");
  }
  const bannerUrl = input.bannerUrl?.startsWith("https://") ? input.bannerUrl : null;

  try {
    return await withTransaction(async (client) => {
      const res = await client.query(
        `INSERT INTO gaming_communities
           (owner_id, name, slug, description, game_category, logo_url, banner_url, visibility)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [input.ownerId, name, slug, description, gameCategory, logoUrl, bannerUrl, visibility]
      );
      const row = res.rows[0];
      await client.query(
        `INSERT INTO community_memberships (community_id, gamer_id, role)
         VALUES ($1, $2, 'owner')
         ON CONFLICT DO NOTHING`,
        [row.id, input.ownerId]
      );
      return mapCommunity({ ...row, member_count: 1 });
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("uq_gaming_communities_slug") || msg.includes("duplicate")) {
      throw new CommunityError("That community URL slug is already taken.");
    }
    if (msg.includes("gaming_communities") && msg.includes("does not exist")) {
      throw new CommunityError(
        "Communities table missing. Apply migrations/007_communities.sql in Neon."
      );
    }
    throw new CommunityError("Could not create community.");
  }
}

export async function listCommunities(opts: {
  q?: string;
  game?: string;
  sort?: "popular" | "recent";
  limit?: number;
  viewerId?: string | null;
}): Promise<Community[]> {
  const limit = Math.min(Math.max(opts.limit ?? 40, 1), 60);
  const q = opts.q?.trim() || null;
  const game = opts.game?.trim() || null;
  const sort = opts.sort === "recent" ? "recent" : "popular";

  try {
    const res = await query(
      `SELECT c.*,
         (SELECT COUNT(*)::int FROM community_memberships m WHERE m.community_id = c.id) AS member_count
       FROM gaming_communities c
       WHERE (
           c.visibility = 'public'
           OR c.owner_id = $1
           OR EXISTS (
             SELECT 1 FROM community_memberships m
             WHERE m.community_id = c.id AND m.gamer_id = $1
           )
         )
         AND ($2::text IS NULL OR c.name ILIKE '%' || $2 || '%' OR c.slug ILIKE '%' || $2 || '%')
         AND ($3::text IS NULL OR c.game_category = $3)
       ORDER BY
         CASE WHEN $4 = 'recent' THEN EXTRACT(EPOCH FROM c.created_at) ELSE 0 END DESC,
         CASE WHEN $4 = 'popular' THEN (SELECT COUNT(*) FROM community_memberships m WHERE m.community_id = c.id) ELSE 0 END DESC,
         c.created_at DESC
       LIMIT $5`,
      [opts.viewerId || null, q, game, sort, limit]
    );
    return res.rows.map((r) => mapCommunity(r));
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("gaming_communities") || msg.includes("does not exist")) {
      return [];
    }
    throw err;
  }
}

export async function getCommunityBySlug(
  slug: string
): Promise<Community | null> {
  try {
    const res = await query(
      `SELECT c.*,
         (SELECT COUNT(*)::int FROM community_memberships m WHERE m.community_id = c.id) AS member_count
       FROM gaming_communities c
       WHERE c.slug = $1
       LIMIT 1`,
      [slug.toLowerCase()]
    );
    if (!res.rows[0]) return null;
    return mapCommunity(res.rows[0]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("gaming_communities") || msg.includes("does not exist")) {
      return null;
    }
    throw err;
  }
}

export async function getMembership(
  communityId: string,
  gamerId: string
): Promise<{ role: MembershipRole } | null> {
  const res = await query(
    `SELECT role FROM community_memberships
     WHERE community_id = $1 AND gamer_id = $2
     LIMIT 1`,
    [communityId, gamerId]
  );
  if (!res.rows[0]) return null;
  return { role: String(res.rows[0].role) as MembershipRole };
}

export async function listMembers(
  communityId: string,
  limit = 40
): Promise<CommunityMember[]> {
  const res = await query(
    `SELECT m.gamer_id, m.role, m.joined_at,
            p.username, p.display_name, p.avatar_url
     FROM community_memberships m
     JOIN gamer_profiles p ON p.id = m.gamer_id
     WHERE m.community_id = $1
     ORDER BY
       CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,
       m.joined_at ASC
     LIMIT $2`,
    [communityId, limit]
  );
  return res.rows.map((r) => ({
    gamerId: String(r.gamer_id),
    role: String(r.role) as MembershipRole,
    joinedAt: new Date(String(r.joined_at)).toISOString(),
    username: String(r.username),
    displayName: String(r.display_name),
    avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
  }));
}

export async function getPendingJoinRequest(
  communityId: string,
  requesterId: string
): Promise<string | null> {
  try {
    const res = await query(
      `SELECT id FROM community_join_requests
       WHERE community_id = $1 AND requester_id = $2 AND status = 'pending'
       LIMIT 1`,
      [communityId, requesterId]
    );
    return res.rows[0] ? String(res.rows[0].id) : null;
  } catch {
    return null;
  }
}

export async function joinCommunity(input: {
  community: Community;
  gamerId: string;
}): Promise<"joined" | "requested" | "already_member"> {
  if (input.community.ownerId === input.gamerId) {
    return "already_member";
  }
  const existing = await getMembership(input.community.id, input.gamerId);
  if (existing) return "already_member";

  if (input.community.visibility === "private") {
    const pending = await getPendingJoinRequest(
      input.community.id,
      input.gamerId
    );
    if (pending) return "requested";
    try {
      await query(
        `INSERT INTO community_join_requests (community_id, requester_id, status)
         VALUES ($1, $2, 'pending')`,
        [input.community.id, input.gamerId]
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("uq_community_join_request_pending") || msg.includes("unique")) {
        return "requested";
      }
      throw new CommunityError("Could not send join request.");
    }
    return "requested";
  }

  try {
    await query(
      `INSERT INTO community_memberships (community_id, gamer_id, role)
       VALUES ($1, $2, 'member')
       ON CONFLICT DO NOTHING`,
      [input.community.id, input.gamerId]
    );
  } catch {
    throw new CommunityError("Could not join community.");
  }
  return "joined";
}

export async function leaveCommunity(input: {
  communityId: string;
  gamerId: string;
}): Promise<void> {
  const membership = await getMembership(input.communityId, input.gamerId);
  if (!membership) return;
  if (membership.role === "owner") {
    throw new CommunityError(
      "Owners cannot leave. Transfer ownership first (not available yet)."
    );
  }
  await query(
    `DELETE FROM community_memberships
     WHERE community_id = $1 AND gamer_id = $2`,
    [input.communityId, input.gamerId]
  );
  try {
    await query(
      `UPDATE community_join_requests
       SET status = 'cancelled', updated_at = NOW()
       WHERE community_id = $1 AND requester_id = $2 AND status = 'pending'`,
      [input.communityId, input.gamerId]
    );
  } catch {
    /* ignore */
  }
}

export async function listJoinRequests(
  communityId: string
): Promise<JoinRequestRow[]> {
  try {
    const res = await query(
      `SELECT r.id, r.status, r.created_at,
              p.id AS pid, p.username, p.display_name, p.avatar_url
       FROM community_join_requests r
       JOIN gamer_profiles p ON p.id = r.requester_id
       WHERE r.community_id = $1 AND r.status = 'pending'
       ORDER BY r.created_at ASC
       LIMIT 50`,
      [communityId]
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

export async function respondToJoinRequest(input: {
  communityId: string;
  requestId: string;
  actorId: string;
  approve: boolean;
}): Promise<void> {
  const membership = await getMembership(input.communityId, input.actorId);
  if (!membership || (membership.role !== "owner" && membership.role !== "admin")) {
    throw new CommunityError("Only owners or admins can manage join requests.");
  }

  await withTransaction(async (client) => {
    const res = await client.query(
      `SELECT * FROM community_join_requests
       WHERE id = $1 AND community_id = $2 AND status = 'pending'
       FOR UPDATE`,
      [input.requestId, input.communityId]
    );
    const row = res.rows[0];
    if (!row) throw new CommunityError("Join request not found.");
    const requesterId = String(row.requester_id);

    if (input.approve) {
      await client.query(
        `UPDATE community_join_requests
         SET status = 'approved', updated_at = NOW()
         WHERE id = $1`,
        [input.requestId]
      );
      await client.query(
        `INSERT INTO community_memberships (community_id, gamer_id, role)
         VALUES ($1, $2, 'member')
         ON CONFLICT DO NOTHING`,
        [input.communityId, requesterId]
      );
    } else {
      await client.query(
        `UPDATE community_join_requests
         SET status = 'rejected', updated_at = NOW()
         WHERE id = $1`,
        [input.requestId]
      );
    }
  });
}

export async function canViewCommunity(
  community: Community,
  viewerId: string | null
): Promise<boolean> {
  if (community.visibility === "public") return true;
  if (!viewerId) return false;
  if (community.ownerId === viewerId) return true;
  const m = await getMembership(community.id, viewerId);
  return Boolean(m);
}
