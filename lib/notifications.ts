import { query } from "@/lib/db";

export type NotificationType =
  | "like"
  | "comment"
  | "reply"
  | "follow"
  | "message"
  | "live"
  | "tournament"
  | "marketplace";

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
  /** Live stream public id (for /live/<publicId> links), Phase 8. */
  streamPublicId: string | null;
  /** Tournament id (for /tournaments/<id> links), Phase 9. */
  tournamentId: string | null;
  /** Tournament title for display, when the tournaments table exists. */
  tournamentTitle: string | null;
  /** Marketplace listing id (for /marketplace/<id> links), Phase 10. */
  marketplaceListingId: string | null;
  /** Listing title for display, when the marketplace table exists. */
  marketplaceTitle: string | null;
  /** contact | report | moderated, for marketplace notifications. */
  marketplaceEvent: string | null;
  /** True when actor === recipient (e.g. own registration confirmation). */
  isSelf: boolean;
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
  // conversation_id arrives with migration 009, stream_id with 010,
  // tournament_id with 011 and marketplace_listing_id with 013; keep
  // existing notifications working before
  // any of them are applied by trying progressively older schemas.
  const variants = [
    `n.conversation_id, ls.public_id AS stream_public_id, n.tournament_id, tr.title AS tournament_title, n.marketplace_listing_id, ml.title AS marketplace_title, n.marketplace_event`,
    `n.conversation_id, ls.public_id AS stream_public_id, n.tournament_id, tr.title AS tournament_title, n.marketplace_listing_id, NULL AS marketplace_title, n.marketplace_event`,
    `n.conversation_id, ls.public_id AS stream_public_id, n.tournament_id, tr.title AS tournament_title, NULL AS marketplace_listing_id, NULL AS marketplace_title, NULL AS marketplace_event`,
    `n.conversation_id, ls.public_id AS stream_public_id, n.tournament_id, NULL AS tournament_title, NULL AS marketplace_listing_id, NULL AS marketplace_title, NULL AS marketplace_event`,
    `n.conversation_id, ls.public_id AS stream_public_id, NULL AS tournament_id, NULL AS tournament_title, NULL AS marketplace_listing_id, NULL AS marketplace_title, NULL AS marketplace_event`,
    `NULL AS conversation_id, ls.public_id AS stream_public_id, NULL AS tournament_id, NULL AS tournament_title, NULL AS marketplace_listing_id, NULL AS marketplace_title, NULL AS marketplace_event`,
    `n.conversation_id, NULL AS stream_public_id, NULL AS tournament_id, NULL AS tournament_title, NULL AS marketplace_listing_id, NULL AS marketplace_title, NULL AS marketplace_event`,
    `NULL AS conversation_id, NULL AS stream_public_id, NULL AS tournament_id, NULL AS tournament_title, NULL AS marketplace_listing_id, NULL AS marketplace_title, NULL AS marketplace_event`,
  ];
  try {
    let res;
    let lastErr: unknown = null;
    for (const cols of variants) {
      const join = [
        cols.includes("ls.public_id")
          ? "LEFT JOIN live_streams ls ON ls.id = n.stream_id"
          : "",
        cols.includes("tr.title")
          ? "LEFT JOIN tournaments tr ON tr.id = n.tournament_id"
          : "",
        cols.includes("ml.title")
          ? "LEFT JOIN marketplace_listings ml ON ml.id = n.marketplace_listing_id"
          : "",
      ]
        .filter(Boolean)
        .join("\n           ");
      try {
        res = await query(
          `SELECT
             n.id, n.type, n.read_at, n.created_at, n.video_id, n.comment_id,
             ${cols},
             p.id AS actor_id, p.username, p.display_name, p.avatar_url
           FROM gamer_notifications n
           JOIN gamer_profiles p ON p.id = n.actor_id
           ${join}
           WHERE n.recipient_id = $1
           ORDER BY n.created_at DESC
           LIMIT $2`,
          [recipientId, limit]
        );
        break;
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : "";
        if (
          !msg.includes("conversation_id") &&
          !msg.includes("stream_id") &&
          !msg.includes("live_streams") &&
          !msg.includes("tournament_id") &&
          !msg.includes("tournament_title") &&
          !msg.includes("tournaments") &&
          !msg.includes("marketplace_listing_id") &&
          !msg.includes("marketplace_title") &&
          !msg.includes("marketplace_event") &&
          !msg.includes("marketplace_listings")
        ) {
          throw err;
        }
      }
    }
    if (!res) throw lastErr;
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
      streamPublicId: r.stream_public_id ? String(r.stream_public_id) : null,
      tournamentId: r.tournament_id ? String(r.tournament_id) : null,
      tournamentTitle: r.tournament_title ? String(r.tournament_title) : null,
      marketplaceListingId: r.marketplace_listing_id
        ? String(r.marketplace_listing_id)
        : null,
      marketplaceTitle: r.marketplace_title
        ? String(r.marketplace_title)
        : null,
      marketplaceEvent: r.marketplace_event
        ? String(r.marketplace_event)
        : null,
      isSelf: String(r.actor_id) === recipientId,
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
