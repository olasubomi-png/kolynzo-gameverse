import { query } from "@/lib/db";

export type NotificationType =
  | "like"
  | "comment"
  | "reply"
  | "follow"
  | "message";

export type NotificationItem = {
  id: string;
  type: NotificationType;
  read: boolean;
  createdAt: string;
  actor: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  videoId: string | null;
  commentId: string | null;
  conversationId: string | null;
};

/**
 * Best-effort create. Never throws to callers of likes/comments/follows.
 */
export async function createNotification(input: {
  recipientId: string;
  actorId: string;
  type: NotificationType;
  videoId?: string | null;
  commentId?: string | null;
}): Promise<void> {
  if (input.recipientId === input.actorId) return;
  try {
    await query(
      `INSERT INTO gamer_notifications
         (recipient_id, actor_id, type, video_id, comment_id)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING`,
      [
        input.recipientId,
        input.actorId,
        input.type,
        input.videoId || null,
        input.commentId || null,
      ]
    );
  } catch (err) {
    // Table may be missing until migration 006 is applied
    const msg = err instanceof Error ? err.message : "";
    if (!msg.includes("gamer_notifications") && !msg.includes("does not exist")) {
      console.error("[createNotification]", msg);
    }
  }
}

export async function removeLikeNotification(input: {
  recipientId: string;
  actorId: string;
  videoId: string;
}): Promise<void> {
  try {
    await query(
      `DELETE FROM gamer_notifications
       WHERE recipient_id = $1 AND actor_id = $2 AND video_id = $3 AND type = 'like'`,
      [input.recipientId, input.actorId, input.videoId]
    );
  } catch {
    /* ignore */
  }
}

export async function listNotifications(
  recipientId: string,
  limit = 50
): Promise<NotificationItem[]> {
  try {
    let res;
    try {
      res = await query(
        `SELECT
           n.id, n.type, n.read_at, n.created_at, n.video_id, n.comment_id,
           n.conversation_id,
           p.id AS actor_id, p.username, p.display_name, p.avatar_url
         FROM gamer_notifications n
         JOIN gamer_profiles p ON p.id = n.actor_id
         WHERE n.recipient_id = $1
         ORDER BY n.created_at DESC
         LIMIT $2`,
        [recipientId, limit]
      );
    } catch (err) {
      // conversation_id arrives with migration 009; keep existing
      // notifications working before it is applied.
      const msg = err instanceof Error ? err.message : "";
      if (!msg.includes("conversation_id")) throw err;
      res = await query(
        `SELECT
           n.id, n.type, n.read_at, n.created_at, n.video_id, n.comment_id,
           NULL AS conversation_id,
           p.id AS actor_id, p.username, p.display_name, p.avatar_url
         FROM gamer_notifications n
         JOIN gamer_profiles p ON p.id = n.actor_id
         WHERE n.recipient_id = $1
         ORDER BY n.created_at DESC
         LIMIT $2`,
        [recipientId, limit]
      );
    }
    return res.rows.map((r) => ({
      id: String(r.id),
      type: r.type as NotificationType,
      read: Boolean(r.read_at),
      createdAt: new Date(String(r.created_at)).toISOString(),
      actor: {
        id: String(r.actor_id),
        username: String(r.username),
        displayName: String(r.display_name),
        avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
      },
      videoId: r.video_id ? String(r.video_id) : null,
      commentId: r.comment_id ? String(r.comment_id) : null,
      conversationId: r.conversation_id ? String(r.conversation_id) : null,
    }));
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("gamer_notifications") || msg.includes("does not exist")) {
      return [];
    }
    throw err;
  }
}

export async function countUnreadNotifications(
  recipientId: string
): Promise<number> {
  try {
    const res = await query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM gamer_notifications
       WHERE recipient_id = $1 AND read_at IS NULL`,
      [recipientId]
    );
    return res.rows[0]?.n ?? 0;
  } catch {
    return 0;
  }
}

export async function markNotificationRead(input: {
  recipientId: string;
  notificationId: string;
}): Promise<boolean> {
  const res = await query(
    `UPDATE gamer_notifications
     SET read_at = COALESCE(read_at, NOW())
     WHERE id = $1 AND recipient_id = $2
     RETURNING id`,
    [input.notificationId, input.recipientId]
  );
  return Boolean(res.rows[0]);
}

export async function markAllNotificationsRead(
  recipientId: string
): Promise<number> {
  const res = await query(
    `UPDATE gamer_notifications
     SET read_at = NOW()
     WHERE recipient_id = $1 AND read_at IS NULL
     RETURNING id`,
    [recipientId]
  );
  return res.rows.length;
}
