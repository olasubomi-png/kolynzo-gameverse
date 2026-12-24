import { query, withTransaction } from "@/lib/db";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
  getProfileByUsername,
  type GamerProfile,
} from "@/lib/profiles";

/**
 * Phase 7: one-to-one direct messages.
 *
 * Privacy model: every read/write verifies server-side that the signed-in
 * gamer is a participant of the conversation. A conversation id alone
 * grants nothing. Notifications for DMs carry no message content.
 */

export const DM_MAX_BODY = 2000;
export const DM_PAGE_SIZE = 40;
const ONLINE_WINDOW_MS = 60_000;

export type DmProfile = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isPrivate: boolean;
  online: boolean;
  lastActiveAt: string | null;
};

export type ConversationSummary = {
  id: string;
  other: DmProfile;
  latestMessage: {
    body: string;
    createdAt: string;
    senderId: string;
    mine: boolean;
  } | null;
  unreadCount: number;
  lastMessageAt: string;
};

export type DmMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  mine: boolean;
  body: string;
  createdAt: string;
  readAt: string | null;
};

export type ConversationDetail = {
  id: string;
  other: DmProfile;
  messages: DmMessage[];
  hasMoreOlder: boolean;
  otherTyping: boolean;
  /** Latest of my messages the other gamer has read (ISO), for receipts. */
  readUpTo: string | null;
  /** Recently deleted message ids, so polling clients can drop them. */
  deletedIds: string[];
  /** Cursor for loading older messages (first returned message). */
  olderCursor: string | null;
  /** Cursor for polling newer messages (last returned message). */
  newerCursor: string | null;
};

export class DmError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "DmError";
    this.status = status;
  }
}

/* ---------- pure helpers (unit-tested) ---------- */

export function validateMessageBody(input: unknown): string {
  if (typeof input !== "string") {
    throw new DmError("Message must be text.");
  }
  const body = input.trim();
  if (body.length < 1) throw new DmError("Message cannot be empty.");
  if (body.length > DM_MAX_BODY) {
    throw new DmError(
      `Message must be ${DM_MAX_BODY} characters or fewer.`
    );
  }
  return body;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/** Canonical (ordered) pair so one conversation exists per two gamers. */
export function canonicalPair(
  a: string,
  b: string
): { userOneId: string; userTwoId: string } {
  return a.toLowerCase() < b.toLowerCase()
    ? { userOneId: a, userTwoId: b }
    : { userOneId: b, userTwoId: a };
}

export function isParticipant(
  conversation: { userOneId: string; userTwoId: string },
  profileId: string
): boolean {
  return (
    conversation.userOneId === profileId ||
    conversation.userTwoId === profileId
  );
}

export type MessageCursor = { createdAt: string; id: string };

export function encodeCursor(cursor: MessageCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeCursor(raw: string | null | undefined): MessageCursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8")
    ) as Partial<MessageCursor>;
    if (
      typeof parsed.createdAt !== "string" ||
      typeof parsed.id !== "string" ||
      !isUuid(parsed.id) ||
      Number.isNaN(Date.parse(parsed.createdAt))
    ) {
      return null;
    }
    return { createdAt: parsed.createdAt, id: parsed.id };
  } catch {
    return null;
  }
}

export function isOnline(lastActiveAt: string | null, now = Date.now()): boolean {
  if (!lastActiveAt) return false;
  const t = Date.parse(lastActiveAt);
  return !Number.isNaN(t) && now - t < ONLINE_WINDOW_MS;
}

/* ---------- auth ---------- */

/** Signed-in gamer profile, or null. Same pattern as other API routes. */
export async function requireCurrentProfile(): Promise<GamerProfile | null> {
  let session;
  try {
    ({ data: session } = await auth.getSession());
  } catch {
    return null;
  }
  if (!session?.user?.id) return null;
  await ensureGamerProfile({
    authUserId: session.user.id,
    email: session.user.email,
    name: session.user.name,
  });
  return getProfileByAuthUserId(session.user.id);
}

/* ---------- presence ---------- */

const presenceTouchedAt = new Map<string, number>();

/** Heartbeat; throttled per server instance to avoid write spam. */
export async function touchPresence(profileId: string): Promise<void> {
  const now = Date.now();
  const last = presenceTouchedAt.get(profileId) ?? 0;
  if (now - last < 20_000) return;
  presenceTouchedAt.set(profileId, now);
  try {
    await query(
      `INSERT INTO gamer_presence (profile_id, last_active_at)
       VALUES ($1, NOW())
       ON CONFLICT (profile_id) DO UPDATE SET last_active_at = NOW()`,
      [profileId]
    );
  } catch {
    /* presence table arrives with migration 009; never break requests */
  }
}

/* ---------- internal mapping / errors ---------- */

function mapOther(row: Record<string, unknown>): DmProfile {
  const lastActiveAt = row.last_active_at
    ? new Date(String(row.last_active_at)).toISOString()
    : null;
  return {
    id: String(row.other_id),
    username: String(row.other_username),
    displayName: String(row.other_display_name),
    avatarUrl: row.other_avatar_url ? String(row.other_avatar_url) : null,
    isPrivate: Boolean(row.other_is_private),
    online: isOnline(lastActiveAt),
    lastActiveAt,
  };
}

function mapMessage(
  row: Record<string, unknown>,
  meId: string
): DmMessage {
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    senderId: String(row.sender_id),
    mine: String(row.sender_id) === meId,
    body: String(row.body),
    createdAt: new Date(String(row.created_at)).toISOString(),
    readAt: row.read_at ? new Date(String(row.read_at)).toISOString() : null,
  };
}

function rethrowSetupError(err: unknown): never {
  const msg = err instanceof Error ? err.message : "";
  if (
    msg.includes("dm_conversations") ||
    msg.includes("dm_messages") ||
    msg.includes("does not exist")
  ) {
    throw new DmError(
      "Direct messages are not set up yet. Apply migrations/009_direct_messages.sql in Neon.",
      503
    );
  }
  throw err;
}

type ConversationRow = {
  id: string;
  userOneId: string;
  userTwoId: string;
  other: DmProfile;
};

/**
 * Load a conversation only if `meId` participates in it.
 * Returns null for missing conversations AND for non-participants,
 * so existence of other people's conversations is not revealed.
 */
async function getConversationForParticipant(
  conversationId: string,
  meId: string
): Promise<ConversationRow | null> {
  if (!isUuid(conversationId)) return null;
  try {
    const res = await query(
      `SELECT c.id, c.user_one_id, c.user_two_id,
              other.id AS other_id, other.username AS other_username,
              other.display_name AS other_display_name,
              other.avatar_url AS other_avatar_url,
              other.is_private AS other_is_private,
              pres.last_active_at
       FROM dm_conversations c
       JOIN gamer_profiles other
         ON other.id = CASE WHEN c.user_one_id = $2
                            THEN c.user_two_id ELSE c.user_one_id END
       LEFT JOIN gamer_presence pres ON pres.profile_id = other.id
       WHERE c.id = $1
         AND (c.user_one_id = $2 OR c.user_two_id = $2)
       LIMIT 1`,
      [conversationId, meId]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      userOneId: String(row.user_one_id),
      userTwoId: String(row.user_two_id),
      other: mapOther(row),
    };
  } catch (err) {
    return rethrowSetupError(err);
  }
}

async function requireParticipant(
  conversationId: string,
  meId: string
): Promise<ConversationRow> {
  const conversation = await getConversationForParticipant(conversationId, meId);
  if (!conversation) throw new DmError("Conversation not found.", 404);
  return conversation;
}

/* ---------- inbox / starting conversations ---------- */

export async function listConversations(
  meId: string
): Promise<ConversationSummary[]> {
  try {
    const res = await query(
      `SELECT c.id, c.last_message_at,
              other.id AS other_id, other.username AS other_username,
              other.display_name AS other_display_name,
              other.avatar_url AS other_avatar_url,
              other.is_private AS other_is_private,
              pres.last_active_at,
              latest.body AS latest_body,
              latest.created_at AS latest_created_at,
              latest.sender_id AS latest_sender_id,
              COALESCE(unread.n, 0)::int AS unread_count
       FROM dm_conversations c
       JOIN gamer_profiles other
         ON other.id = CASE WHEN c.user_one_id = $1
                            THEN c.user_two_id ELSE c.user_one_id END
       LEFT JOIN gamer_presence pres ON pres.profile_id = other.id
       LEFT JOIN LATERAL (
         SELECT body, created_at, sender_id
         FROM dm_messages
         WHERE conversation_id = c.id AND deleted_at IS NULL
         ORDER BY created_at DESC, id DESC
         LIMIT 1
       ) latest ON TRUE
       LEFT JOIN LATERAL (
         SELECT COUNT(*) AS n
         FROM dm_messages
         WHERE conversation_id = c.id
           AND sender_id <> $1
           AND read_at IS NULL
           AND deleted_at IS NULL
       ) unread ON TRUE
       WHERE c.user_one_id = $1 OR c.user_two_id = $1
       ORDER BY c.last_message_at DESC, c.id DESC
       LIMIT 200`,
      [meId]
    );
    return res.rows.map((row) => ({
      id: String(row.id),
      other: mapOther(row),
      latestMessage: row.latest_body
        ? {
            body: String(row.latest_body),
            createdAt: new Date(String(row.latest_created_at)).toISOString(),
            senderId: String(row.latest_sender_id),
            mine: String(row.latest_sender_id) === meId,
          }
        : null,
      unreadCount: Number(row.unread_count ?? 0),
      lastMessageAt: new Date(String(row.last_message_at)).toISOString(),
    }));
  } catch (err) {
    return rethrowSetupError(err);
  }
}

export async function searchGamers(
  meId: string,
  rawQuery: string
): Promise<DmProfile[]> {
  const q = rawQuery.trim().slice(0, 40);
  if (!q) return [];
  const escaped = q.replace(/[\\%_]/g, (ch) => `\\${ch}`);
  const res = await query(
    `SELECT p.id AS other_id, p.username AS other_username,
            p.display_name AS other_display_name,
            p.avatar_url AS other_avatar_url,
            p.is_private AS other_is_private,
            pres.last_active_at
     FROM gamer_profiles p
     LEFT JOIN gamer_presence pres ON pres.profile_id = p.id
     WHERE p.id <> $1
       AND (p.username ILIKE $2 ESCAPE '\\'
            OR p.display_name ILIKE $2 ESCAPE '\\')
     ORDER BY p.username ASC
     LIMIT 10`,
    [meId, `%${escaped}%`]
  ).catch((err) => {
    // Presence table may not exist yet; search should still work.
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("gamer_presence")) {
      return query(
        `SELECT id AS other_id, username AS other_username,
                display_name AS other_display_name,
                avatar_url AS other_avatar_url,
                is_private AS other_is_private,
                NULL AS last_active_at
         FROM gamer_profiles
         WHERE id <> $1
           AND (username ILIKE $2 ESCAPE '\\'
                OR display_name ILIKE $2 ESCAPE '\\')
         ORDER BY username ASC
         LIMIT 10`,
        [meId, `%${escaped}%`]
      );
    }
    throw err;
  });
  return res.rows.map((row) => mapOther(row));
}

export async function getOrCreateConversation(
  me: GamerProfile,
  target: { username?: string; profileId?: string }
): Promise<{ id: string; other: DmProfile }> {
  let otherProfile: GamerProfile | null = null;
  if (target.username) {
    otherProfile = await getProfileByUsername(target.username);
  } else if (target.profileId && isUuid(target.profileId)) {
    const res = await query(
      `SELECT * FROM gamer_profiles WHERE id = $1 LIMIT 1`,
      [target.profileId]
    );
    if (res.rows[0]) {
      const row = res.rows[0];
      otherProfile = {
        id: String(row.id),
        authUserId: String(row.auth_user_id),
        username: String(row.username),
        displayName: String(row.display_name),
        avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
        coverUrl: null,
        bio: null,
        isPrivate: Boolean(row.is_private),
        favoriteGames: [],
        createdAt: new Date(String(row.created_at)).toISOString(),
        updatedAt: new Date(String(row.updated_at)).toISOString(),
      };
    }
  }
  if (!otherProfile) throw new DmError("Gamer not found.", 404);
  if (otherProfile.id === me.id) {
    throw new DmError("You cannot message yourself.");
  }

  const { userOneId, userTwoId } = canonicalPair(me.id, otherProfile.id);
  try {
    const inserted = await query(
      `INSERT INTO dm_conversations (user_one_id, user_two_id)
       VALUES ($1, $2)
       ON CONFLICT (user_one_id, user_two_id) DO NOTHING
       RETURNING id`,
      [userOneId, userTwoId]
    );
    let id = inserted.rows[0] ? String(inserted.rows[0].id) : null;
    if (!id) {
      const existing = await query(
        `SELECT id FROM dm_conversations
         WHERE user_one_id = $1 AND user_two_id = $2
         LIMIT 1`,
        [userOneId, userTwoId]
      );
      id = existing.rows[0] ? String(existing.rows[0].id) : null;
    }
    if (!id) throw new DmError("Could not start conversation.", 500);
    const conversation = await requireParticipant(id, me.id);
    return { id, other: conversation.other };
  } catch (err) {
    if (err instanceof DmError) throw err;
    return rethrowSetupError(err);
  }
}

export async function countUnreadMessages(meId: string): Promise<number> {
  try {
    const res = await query<{ n: number }>(
      `SELECT COUNT(*)::int AS n
       FROM dm_messages m
       JOIN dm_conversations c ON c.id = m.conversation_id
       WHERE (c.user_one_id = $1 OR c.user_two_id = $1)
         AND m.sender_id <> $1
         AND m.read_at IS NULL
         AND m.deleted_at IS NULL`,
      [meId]
    );
    return res.rows[0]?.n ?? 0;
  } catch {
    return 0;
  }
}

/* ---------- reading / sending / deleting ---------- */

async function markConversationRead(
  conversationId: string,
  meId: string
): Promise<void> {
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE dm_messages
       SET read_at = NOW()
       WHERE conversation_id = $1
         AND sender_id <> $2
         AND read_at IS NULL
         AND deleted_at IS NULL`,
      [conversationId, meId]
    );
    // Clear the coalesced DM notification for this conversation.
    await client.query(
      `UPDATE gamer_notifications
       SET read_at = COALESCE(read_at, NOW())
       WHERE recipient_id = $2
         AND conversation_id = $1
         AND type = 'message'
         AND read_at IS NULL`,
      [conversationId, meId]
    );
  });
}

export async function getConversationDetail(input: {
  conversationId: string;
  meId: string;
  before?: string | null;
  after?: string | null;
  limit?: number;
}): Promise<ConversationDetail> {
  const conversation = await requireParticipant(input.conversationId, input.meId);
  const limit = Math.min(Math.max(input.limit ?? DM_PAGE_SIZE, 1), 80);
  const before = decodeCursor(input.before);
  const after = decodeCursor(input.after);

  // Opening / polling the conversation marks the other gamer's
  // messages as read.
  await markConversationRead(conversation.id, input.meId);

  let rows: Record<string, unknown>[];
  let hasMoreOlder = false;
  if (after) {
    const res = await query(
      `SELECT id, conversation_id, sender_id, body, created_at, read_at
       FROM dm_messages
       WHERE conversation_id = $1
         AND deleted_at IS NULL
         AND (created_at, id) > ($2::timestamptz, $3::uuid)
       ORDER BY created_at ASC, id ASC
       LIMIT $4`,
      [conversation.id, after.createdAt, after.id, limit]
    );
    rows = res.rows;
  } else if (before) {
    const res = await query(
      `SELECT id, conversation_id, sender_id, body, created_at, read_at
       FROM dm_messages
       WHERE conversation_id = $1
         AND deleted_at IS NULL
         AND (created_at, id) < ($2::timestamptz, $3::uuid)
       ORDER BY created_at DESC, id DESC
       LIMIT $4`,
      [conversation.id, before.createdAt, before.id, limit + 1]
    );
    hasMoreOlder = res.rows.length > limit;
    rows = res.rows.slice(0, limit).reverse();
  } else {
    const res = await query(
      `SELECT id, conversation_id, sender_id, body, created_at, read_at
       FROM dm_messages
       WHERE conversation_id = $1
         AND deleted_at IS NULL
       ORDER BY created_at DESC, id DESC
       LIMIT $2`,
      [conversation.id, limit + 1]
    );
    hasMoreOlder = res.rows.length > limit;
    rows = res.rows.slice(0, limit).reverse();
  }

  const [typingRes, readRes, deletedRes] = await Promise.all([
    query(
      `SELECT 1 FROM dm_typing
       WHERE conversation_id = $1 AND profile_id = $2
         AND typing_until > NOW()
       LIMIT 1`,
      [conversation.id, conversation.other.id]
    ),
    query(
      `SELECT MAX(created_at) AS read_up_to
       FROM dm_messages
       WHERE conversation_id = $1
         AND sender_id = $2
         AND read_at IS NOT NULL
         AND deleted_at IS NULL`,
      [conversation.id, input.meId]
    ),
    query(
      `SELECT id FROM dm_messages
       WHERE conversation_id = $1
         AND deleted_at IS NOT NULL
         AND deleted_at > NOW() - INTERVAL '15 minutes'
       ORDER BY deleted_at DESC
       LIMIT 100`,
      [conversation.id]
    ),
  ]);

  const messages = rows.map((row) => mapMessage(row, input.meId));
  return {
    id: conversation.id,
    other: conversation.other,
    messages,
    olderCursor: messages.length
      ? encodeCursor({
          createdAt: messages[0].createdAt,
          id: messages[0].id,
        })
      : null,
    newerCursor: messages.length
      ? encodeCursor({
          createdAt: messages[messages.length - 1].createdAt,
          id: messages[messages.length - 1].id,
        })
      : null,
    hasMoreOlder,
    otherTyping: Boolean(typingRes.rows[0]),
    readUpTo: readRes.rows[0]?.read_up_to
      ? new Date(String(readRes.rows[0].read_up_to)).toISOString()
      : null,
    deletedIds: deletedRes.rows.map((row) => String(row.id)),
  };
}

export async function sendDirectMessage(input: {
  conversationId: string;
  meId: string;
  body: unknown;
}): Promise<DmMessage> {
  const body = validateMessageBody(input.body);
  const conversation = await requireParticipant(input.conversationId, input.meId);

  return withTransaction(async (client) => {
    const inserted = await client.query(
      `INSERT INTO dm_messages (conversation_id, sender_id, body)
       VALUES ($1, $2, $3)
       RETURNING id, conversation_id, sender_id, body, created_at, read_at`,
      [conversation.id, input.meId, body]
    );
    await client.query(
      `UPDATE dm_conversations
       SET last_message_at = NOW()
       WHERE id = $1`,
      [conversation.id]
    );
    await client.query(
      `DELETE FROM dm_typing
       WHERE conversation_id = $1 AND profile_id = $2`,
      [conversation.id, input.meId]
    );
    // One coalesced unread notification per recipient + conversation.
    // No message content is stored in the notification.
    await client.query(
      `INSERT INTO gamer_notifications
         (recipient_id, actor_id, type, conversation_id)
       VALUES ($1, $2, 'message', $3)
       ON CONFLICT (recipient_id, conversation_id)
         WHERE type = 'message' AND conversation_id IS NOT NULL
       DO UPDATE SET actor_id = EXCLUDED.actor_id,
                     read_at = NULL,
                     created_at = NOW()`,
      [conversation.other.id, input.meId, conversation.id]
    );
    return mapMessage(inserted.rows[0], input.meId);
  });
}

export async function deleteDirectMessage(input: {
  conversationId: string;
  messageId: string;
  meId: string;
}): Promise<void> {
  const conversation = await requireParticipant(input.conversationId, input.meId);
  if (!isUuid(input.messageId)) throw new DmError("Message not found.", 404);

  await withTransaction(async (client) => {
    const res = await client.query(
      `SELECT id, sender_id FROM dm_messages
       WHERE id = $1 AND conversation_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [input.messageId, conversation.id]
    );
    const row = res.rows[0];
    if (!row) throw new DmError("Message not found.", 404);
    if (String(row.sender_id) !== input.meId) {
      throw new DmError("You can only delete your own messages.", 403);
    }
    // Soft-delete and scrub the body so content cannot leak anywhere.
    await client.query(
      `UPDATE dm_messages
       SET deleted_at = NOW(), body = '[message deleted]'
       WHERE id = $1`,
      [input.messageId]
    );
    await client.query(
      `UPDATE dm_conversations c
       SET last_message_at = COALESCE(
             (SELECT MAX(created_at) FROM dm_messages
              WHERE conversation_id = c.id AND deleted_at IS NULL),
             c.created_at)
       WHERE c.id = $1`,
      [conversation.id]
    );
    // If that was the last unread message, clear the DM notification.
    await client.query(
      `UPDATE gamer_notifications n
       SET read_at = COALESCE(n.read_at, NOW())
       WHERE n.recipient_id = $2
         AND n.conversation_id = $1
         AND n.type = 'message'
         AND n.read_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM dm_messages
           WHERE conversation_id = $1
             AND sender_id = $3
             AND read_at IS NULL
             AND deleted_at IS NULL
         )`,
      [conversation.id, conversation.other.id, input.meId]
    );
  });
}

export async function setTyping(input: {
  conversationId: string;
  meId: string;
  typing: boolean;
}): Promise<void> {
  const conversation = await requireParticipant(input.conversationId, input.meId);
  if (input.typing) {
    await query(
      `INSERT INTO dm_typing (conversation_id, profile_id, typing_until)
       VALUES ($1, $2, NOW() + INTERVAL '6 seconds')
       ON CONFLICT (conversation_id, profile_id)
       DO UPDATE SET typing_until = NOW() + INTERVAL '6 seconds'`,
      [conversation.id, input.meId]
    );
  } else {
    await query(
      `DELETE FROM dm_typing
       WHERE conversation_id = $1 AND profile_id = $2`,
      [conversation.id, input.meId]
    );
  }
}
