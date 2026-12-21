import { query, withTransaction } from "@/lib/db";
import {
  CommunityError,
  getCommunityBySlug,
  getMembership,
  type Community,
  type MembershipRole,
} from "@/lib/communities";

export type ChannelType = "text" | "announcements" | "game";

export type CommunityChannel = {
  id: string;
  communityId: string;
  name: string;
  slug: string;
  description: string;
  channelType: ChannelType;
  createdAt: string;
};

export type ChannelMessage = {
  id: string;
  channelId: string;
  body: string;
  createdAt: string;
  author: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
};

function mapChannel(row: Record<string, unknown>): CommunityChannel {
  return {
    id: String(row.id),
    communityId: String(row.community_id),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description || ""),
    channelType: (row.channel_type as ChannelType) || "text",
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

function mapMessage(row: Record<string, unknown>): ChannelMessage {
  return {
    id: String(row.id),
    channelId: String(row.channel_id),
    body: String(row.body),
    createdAt: new Date(String(row.created_at)).toISOString(),
    author: {
      id: String(row.author_id),
      username: String(row.username),
      displayName: String(row.display_name),
      avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    },
  };
}

export function isStaff(role: MembershipRole | null | undefined): boolean {
  return role === "owner" || role === "admin";
}

/** Members can access chat; private non-members blocked via membership. */
export async function requireChatAccess(
  community: Community,
  gamerId: string | null
): Promise<{ role: MembershipRole } | null> {
  if (!gamerId) return null;
  if (community.ownerId === gamerId) {
    return { role: "owner" };
  }
  return getMembership(community.id, gamerId);
}

export async function ensureDefaultChannels(
  communityId: string,
  createdBy: string | null
): Promise<void> {
  try {
    const existing = await query(
      `SELECT 1 FROM community_channels WHERE community_id = $1 LIMIT 1`,
      [communityId]
    );
    if (existing.rows[0]) return;

    const defaults: { name: string; slug: string; type: ChannelType; desc: string }[] = [
      {
        name: "general",
        slug: "general",
        type: "text",
        desc: "General chat for the community",
      },
      {
        name: "announcements",
        slug: "announcements",
        type: "announcements",
        desc: "Official announcements",
      },
    ];

    for (const d of defaults) {
      await query(
        `INSERT INTO community_channels
           (community_id, name, slug, description, channel_type, created_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT DO NOTHING`,
        [communityId, d.name, d.slug, d.desc, d.type, createdBy]
      );
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("community_channels") || msg.includes("does not exist")) {
      throw new CommunityError(
        "Channels table missing. Apply migrations/008_community_channels.sql in Neon."
      );
    }
    throw err;
  }
}

export async function listChannels(
  communityId: string
): Promise<CommunityChannel[]> {
  try {
    const res = await query(
      `SELECT * FROM community_channels
       WHERE community_id = $1
       ORDER BY
         CASE channel_type
           WHEN 'announcements' THEN 0
           WHEN 'text' THEN 1
           ELSE 2
         END,
         created_at ASC`,
      [communityId]
    );
    return res.rows.map((r) => mapChannel(r));
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("community_channels") || msg.includes("does not exist")) {
      return [];
    }
    throw err;
  }
}

export async function getChannelBySlug(
  communityId: string,
  channelSlug: string
): Promise<CommunityChannel | null> {
  const res = await query(
    `SELECT * FROM community_channels
     WHERE community_id = $1 AND slug = $2
     LIMIT 1`,
    [communityId, channelSlug.toLowerCase()]
  );
  if (!res.rows[0]) return null;
  return mapChannel(res.rows[0]);
}

export async function getChannelById(
  channelId: string
): Promise<CommunityChannel | null> {
  const res = await query(
    `SELECT * FROM community_channels WHERE id = $1 LIMIT 1`,
    [channelId]
  );
  if (!res.rows[0]) return null;
  return mapChannel(res.rows[0]);
}

export async function createChannel(input: {
  communityId: string;
  actorId: string;
  actorRole: MembershipRole;
  name: string;
  description?: string;
  channelType?: ChannelType;
}): Promise<CommunityChannel> {
  if (!isStaff(input.actorRole)) {
    throw new CommunityError("Only owners or admins can create channels.");
  }
  const name = input.name.trim().toLowerCase().replace(/\s+/g, "-");
  if (name.length < 1 || name.length > 48) {
    throw new CommunityError("Channel name must be 1–48 characters.");
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
    throw new CommunityError(
      "Channel name may only use lowercase letters, numbers, and hyphens."
    );
  }
  const description = (input.description || "").trim().slice(0, 200);
  const channelType: ChannelType =
    input.channelType === "announcements" || input.channelType === "game"
      ? input.channelType
      : "text";

  try {
    const res = await query(
      `INSERT INTO community_channels
         (community_id, name, slug, description, channel_type, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        input.communityId,
        name,
        name,
        description,
        channelType,
        input.actorId,
      ]
    );
    return mapChannel(res.rows[0]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("uq_community_channels_slug") || msg.includes("duplicate")) {
      throw new CommunityError("A channel with that name already exists.");
    }
    throw new CommunityError("Could not create channel.");
  }
}

export async function renameChannel(input: {
  channelId: string;
  communityId: string;
  actorRole: MembershipRole;
  name: string;
  description?: string;
}): Promise<CommunityChannel> {
  if (!isStaff(input.actorRole)) {
    throw new CommunityError("Only owners or admins can rename channels.");
  }
  const name = input.name.trim().toLowerCase().replace(/\s+/g, "-");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) || name.length < 1) {
    throw new CommunityError("Invalid channel name.");
  }
  const description =
    input.description !== undefined
      ? input.description.trim().slice(0, 200)
      : undefined;

  try {
    const res = await query(
      description !== undefined
        ? `UPDATE community_channels
           SET name = $1, slug = $1, description = $2, updated_at = NOW()
           WHERE id = $3 AND community_id = $4
           RETURNING *`
        : `UPDATE community_channels
           SET name = $1, slug = $1, updated_at = NOW()
           WHERE id = $2 AND community_id = $3
           RETURNING *`,
      description !== undefined
        ? [name, description, input.channelId, input.communityId]
        : [name, input.channelId, input.communityId]
    );
    if (!res.rows[0]) throw new CommunityError("Channel not found.");
    return mapChannel(res.rows[0]);
  } catch (err) {
    if (err instanceof CommunityError) throw err;
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("uq_community_channels_slug") || msg.includes("duplicate")) {
      throw new CommunityError("A channel with that name already exists.");
    }
    throw new CommunityError("Could not rename channel.");
  }
}

export async function deleteChannel(input: {
  channelId: string;
  communityId: string;
  actorRole: MembershipRole;
}): Promise<void> {
  if (!isStaff(input.actorRole)) {
    throw new CommunityError("Only owners or admins can delete channels.");
  }
  const ch = await getChannelById(input.channelId);
  if (!ch || ch.communityId !== input.communityId) {
    throw new CommunityError("Channel not found.");
  }
  if (ch.slug === "general") {
    throw new CommunityError("The general channel cannot be deleted.");
  }
  await query(
    `DELETE FROM community_channels WHERE id = $1 AND community_id = $2`,
    [input.channelId, input.communityId]
  );
}

export async function listMessages(input: {
  channelId: string;
  limit?: number;
  before?: string | null;
  after?: string | null;
}): Promise<ChannelMessage[]> {
  const limit = Math.min(Math.max(input.limit ?? 40, 1), 80);
  try {
    if (input.after) {
      const res = await query(
        `SELECT m.id, m.channel_id, m.body, m.created_at, m.author_id,
                p.username, p.display_name, p.avatar_url
         FROM community_channel_messages m
         JOIN gamer_profiles p ON p.id = m.author_id
         WHERE m.channel_id = $1
           AND m.deleted_at IS NULL
           AND m.created_at > $2::timestamptz
         ORDER BY m.created_at ASC
         LIMIT $3`,
        [input.channelId, input.after, limit]
      );
      return res.rows.map((r) => mapMessage(r));
    }

    if (input.before) {
      const res = await query(
        `SELECT m.id, m.channel_id, m.body, m.created_at, m.author_id,
                p.username, p.display_name, p.avatar_url
         FROM community_channel_messages m
         JOIN gamer_profiles p ON p.id = m.author_id
         WHERE m.channel_id = $1
           AND m.deleted_at IS NULL
           AND m.created_at < $2::timestamptz
         ORDER BY m.created_at DESC
         LIMIT $3`,
        [input.channelId, input.before, limit]
      );
      return res.rows.map((r) => mapMessage(r)).reverse();
    }

    const res = await query(
      `SELECT m.id, m.channel_id, m.body, m.created_at, m.author_id,
              p.username, p.display_name, p.avatar_url
       FROM community_channel_messages m
       JOIN gamer_profiles p ON p.id = m.author_id
       WHERE m.channel_id = $1
         AND m.deleted_at IS NULL
       ORDER BY m.created_at DESC
       LIMIT $2`,
      [input.channelId, limit]
    );
    return res.rows.map((r) => mapMessage(r)).reverse();
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("community_channel_messages") || msg.includes("does not exist")) {
      return [];
    }
    throw err;
  }
}

export async function sendMessage(input: {
  channelId: string;
  authorId: string;
  body: string;
  /** announcements: only staff can post */
  actorRole: MembershipRole;
  channelType: ChannelType;
}): Promise<ChannelMessage> {
  if (input.channelType === "announcements" && !isStaff(input.actorRole)) {
    throw new CommunityError("Only owners or admins can post in announcements.");
  }
  const body = input.body.trim();
  if (body.length < 1) throw new CommunityError("Message cannot be empty.");
  if (body.length > 2000) {
    throw new CommunityError("Message must be 2000 characters or fewer.");
  }

  const res = await query(
    `INSERT INTO community_channel_messages (channel_id, author_id, body)
     VALUES ($1, $2, $3)
     RETURNING id, channel_id, body, created_at, author_id`,
    [input.channelId, input.authorId, body]
  );
  const row = res.rows[0];
  const author = await query(
    `SELECT username, display_name, avatar_url FROM gamer_profiles WHERE id = $1`,
    [input.authorId]
  );
  const a = author.rows[0];
  return {
    id: String(row.id),
    channelId: String(row.channel_id),
    body: String(row.body),
    createdAt: new Date(String(row.created_at)).toISOString(),
    author: {
      id: input.authorId,
      username: String(a.username),
      displayName: String(a.display_name),
      avatarUrl: a.avatar_url ? String(a.avatar_url) : null,
    },
  };
}

export async function softDeleteMessage(input: {
  messageId: string;
  actorId: string;
  actorRole: MembershipRole;
}): Promise<boolean> {
  const res = await query(
    `SELECT id, author_id, channel_id FROM community_channel_messages
     WHERE id = $1 AND deleted_at IS NULL`,
    [input.messageId]
  );
  const row = res.rows[0];
  if (!row) return false;
  const isAuthor = String(row.author_id) === input.actorId;
  if (!isAuthor && !isStaff(input.actorRole)) {
    throw new CommunityError("You cannot delete this message.");
  }
  await query(
    `UPDATE community_channel_messages
     SET deleted_at = NOW()
     WHERE id = $1`,
    [input.messageId]
  );
  return true;
}

export async function resolveCommunityChatContext(slug: string) {
  const community = await getCommunityBySlug(slug);
  if (!community) return null;
  return community;
}
