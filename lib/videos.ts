import { query } from "@/lib/db";
import type { FeedVideo } from "@/lib/video-types";

export type { FeedVideo } from "@/lib/video-types";

export class VideoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VideoError";
  }
}

const MAX_CAPTION = 300;
const MAX_GAME = 64;

/**
 * Cache-bust stored video URLs for playback. A feed video was transcoded
 * from HEVC to H.264 and overwritten at the same Blob URL, but browsers
 * holding the old file in their 30-day cache kept rendering black.
 * Appending ?v=2 forces a fresh fetch of the current file. Playback-only:
 * the stored URL is unchanged, so publish/upload validation is unaffected.
 */
export function cacheBustedVideoUrl(url: string): string {
  if (!url || url.includes("?")) return url;
  return `${url}?v=2`;
}

export function sanitizeCaption(v: string): string {
  return v.trim().slice(0, MAX_CAPTION);
}

export function sanitizeGameTitle(v: string): string {
  return v.trim().slice(0, MAX_GAME);
}

export async function createPublishedVideo(input: {
  creatorId: string;
  videoUrl: string;
  caption: string;
  gameTitle: string;
  mimeType?: string | null;
  byteSize?: number | null;
}): Promise<{ id: string }> {
  if (!input.videoUrl.startsWith("https://")) {
    throw new VideoError("Video URL must be HTTPS.");
  }
  const caption = sanitizeCaption(input.caption);
  const gameTitle = sanitizeGameTitle(input.gameTitle) || "Other";

  try {
    const res = await query(
      `INSERT INTO gaming_videos (
         creator_id, video_url, caption, game_title, visibility, status, mime_type, byte_size
       ) VALUES ($1, $2, $3, $4, 'public', 'published', $5, $6)
       RETURNING id`,
      [
        input.creatorId,
        input.videoUrl,
        caption,
        gameTitle,
        input.mimeType || null,
        input.byteSize ?? null,
      ]
    );
    return { id: String(res.rows[0].id) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("gaming_videos")) {
      throw new VideoError(
        "Videos table missing. Apply migrations/004_gaming_videos.sql in Neon."
      );
    }
    throw new VideoError("Could not publish video.");
  }
}

export async function listPublicFeed(opts: {
  limit?: number;
  cursor?: string | null;
  viewerGamerId?: string | null;
}): Promise<{ items: FeedVideo[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(opts.limit ?? 10, 1), 30);
  const cursor = opts.cursor || null;
  const viewer = opts.viewerGamerId || null;

  try {
    const res = await query(
      `SELECT
         v.id, v.video_url, v.caption, v.game_title, v.created_at,
         p.id AS pid, p.username, p.display_name, p.avatar_url, p.is_private,
         (SELECT COUNT(*)::int FROM gaming_video_likes l WHERE l.video_id = v.id) AS like_count,
         (SELECT COUNT(*)::int FROM gaming_video_comments c WHERE c.video_id = v.id) AS comment_count,
         CASE WHEN $3::uuid IS NULL THEN FALSE
              ELSE EXISTS (
                SELECT 1 FROM gaming_video_likes l2
                WHERE l2.video_id = v.id AND l2.gamer_id = $3::uuid
              )
         END AS liked_by_me
       FROM gaming_videos v
       JOIN gamer_profiles p ON p.id = v.creator_id
       WHERE v.status = 'published'
         AND v.visibility = 'public'
         AND p.is_private = FALSE
         AND ($1::timestamptz IS NULL OR v.created_at < $1::timestamptz)
       ORDER BY v.created_at DESC
       LIMIT $2`,
      [cursor, limit, viewer]
    );

    const items: FeedVideo[] = res.rows.map((row) => ({
      id: String(row.id),
      videoUrl: cacheBustedVideoUrl(String(row.video_url)),
      caption: String(row.caption || ""),
      gameTitle: String(row.game_title || ""),
      createdAt: new Date(String(row.created_at)).toISOString(),
      likeCount: Number(row.like_count) || 0,
      commentCount: Number(row.comment_count) || 0,
      likedByMe: Boolean(row.liked_by_me),
      creator: {
        id: String(row.pid),
        username: String(row.username),
        displayName: String(row.display_name),
        avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
      },
    }));

    const nextCursor =
      items.length === limit ? items[items.length - 1].createdAt : null;
    return { items, nextCursor };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("gaming_videos") || msg.includes("does not exist")) {
      return { items: [], nextCursor: null };
    }
    console.error("[listPublicFeed]", msg);
    return { items: [], nextCursor: null };
  }
}

export async function toggleLike(
  videoId: string,
  gamerId: string
): Promise<{ liked: boolean; likeCount: number }> {
  const existing = await query(
    `SELECT 1 FROM gaming_video_likes WHERE video_id = $1 AND gamer_id = $2`,
    [videoId, gamerId]
  );
  if (existing.rows[0]) {
    await query(
      `DELETE FROM gaming_video_likes WHERE video_id = $1 AND gamer_id = $2`,
      [videoId, gamerId]
    );
    try {
      const owner = await query<{ creator_id: string }>(
        `SELECT creator_id FROM gaming_videos WHERE id = $1`,
        [videoId]
      );
      const creatorId = owner.rows[0]?.creator_id
        ? String(owner.rows[0].creator_id)
        : null;
      if (creatorId) {
        const { removeLikeNotification } = await import("@/lib/notifications");
        await removeLikeNotification({
          recipientId: creatorId,
          actorId: gamerId,
          videoId,
        });
      }
    } catch {
      /* ignore notification errors */
    }
  } else {
    await query(
      `INSERT INTO gaming_video_likes (video_id, gamer_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [videoId, gamerId]
    );
    try {
      const owner = await query<{ creator_id: string }>(
        `SELECT creator_id FROM gaming_videos WHERE id = $1`,
        [videoId]
      );
      const creatorId = owner.rows[0]?.creator_id
        ? String(owner.rows[0].creator_id)
        : null;
      if (creatorId && creatorId !== gamerId) {
        const { createNotification } = await import("@/lib/notifications");
        await createNotification({
          recipientId: creatorId,
          actorId: gamerId,
          type: "like",
          videoId,
        });
      }
    } catch {
      /* ignore */
    }
  }
  const count = await query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM gaming_video_likes WHERE video_id = $1`,
    [videoId]
  );
  const liked = !(existing.rows[0]);
  return { liked, likeCount: count.rows[0]?.n ?? 0 };
}

export type VideoComment = {
  id: string;
  body: string;
  createdAt: string;
  parentId: string | null;
  gamerId: string;
  author: {
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
};

export async function addComment(input: {
  videoId: string;
  gamerId: string;
  body: string;
  parentId?: string | null;
}): Promise<VideoComment> {
  const body = input.body.trim().slice(0, 500);
  if (body.length < 1) throw new VideoError("Comment cannot be empty.");
  const parentId = input.parentId || null;

  if (parentId) {
    const parent = await query(
      `SELECT id, video_id, parent_id FROM gaming_video_comments WHERE id = $1`,
      [parentId]
    );
    const prow = parent.rows[0];
    if (!prow || String(prow.video_id) !== input.videoId) {
      throw new VideoError("Reply target not found on this video.");
    }
    // Only one level of replies (reply to top-level or to a reply roots to top parent)
  }

  try {
    const res = await query(
      `INSERT INTO gaming_video_comments (video_id, gamer_id, body, parent_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id, body, created_at, parent_id, gamer_id`,
      [input.videoId, input.gamerId, body, parentId]
    );
    const row = res.rows[0];
    const author = await query(
      `SELECT username, display_name, avatar_url FROM gamer_profiles WHERE id = $1`,
      [input.gamerId]
    );
    const a = author.rows[0];
    const comment: VideoComment = {
      id: String(row.id),
      body: String(row.body),
      createdAt: new Date(String(row.created_at)).toISOString(),
      parentId: row.parent_id ? String(row.parent_id) : null,
      gamerId: String(row.gamer_id),
      author: {
        username: String(a.username),
        displayName: String(a.display_name),
        avatarUrl: a.avatar_url ? String(a.avatar_url) : null,
      },
    };
    await notifyForComment({
      videoId: input.videoId,
      actorId: input.gamerId,
      commentId: comment.id,
      parentId: comment.parentId,
    });
    return comment;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    // Fallback if migration 005 not applied yet
    if (msg.includes("parent_id") || msg.includes("column")) {
      const res = await query(
        `INSERT INTO gaming_video_comments (video_id, gamer_id, body)
         VALUES ($1, $2, $3) RETURNING id, body, created_at, gamer_id`,
        [input.videoId, input.gamerId, body]
      );
      const row = res.rows[0];
      const author = await query(
        `SELECT username, display_name, avatar_url FROM gamer_profiles WHERE id = $1`,
        [input.gamerId]
      );
      const a = author.rows[0];
      const comment: VideoComment = {
        id: String(row.id),
        body: String(row.body),
        createdAt: new Date(String(row.created_at)).toISOString(),
        parentId: null,
        gamerId: String(row.gamer_id),
        author: {
          username: String(a.username),
          displayName: String(a.display_name),
          avatarUrl: a.avatar_url ? String(a.avatar_url) : null,
        },
      };
      await notifyForComment({
        videoId: input.videoId,
        actorId: input.gamerId,
        commentId: comment.id,
        parentId: null,
      });
      return comment;
    }
    throw err;
  }
}

async function notifyForComment(input: {
  videoId: string;
  actorId: string;
  commentId: string;
  parentId: string | null;
}): Promise<void> {
  try {
    const { createNotification } = await import("@/lib/notifications");
    if (input.parentId) {
      const parent = await query<{ gamer_id: string }>(
        `SELECT gamer_id FROM gaming_video_comments WHERE id = $1`,
        [input.parentId]
      );
      const recipientId = parent.rows[0]?.gamer_id
        ? String(parent.rows[0].gamer_id)
        : null;
      if (recipientId) {
        await createNotification({
          recipientId,
          actorId: input.actorId,
          type: "reply",
          videoId: input.videoId,
          commentId: input.commentId,
        });
      }
      return;
    }
    const owner = await query<{ creator_id: string }>(
      `SELECT creator_id FROM gaming_videos WHERE id = $1`,
      [input.videoId]
    );
    const recipientId = owner.rows[0]?.creator_id
      ? String(owner.rows[0].creator_id)
      : null;
    if (recipientId) {
      await createNotification({
        recipientId,
        actorId: input.actorId,
        type: "comment",
        videoId: input.videoId,
        commentId: input.commentId,
      });
    }
  } catch {
    /* never break comment post */
  }
}

export async function listComments(
  videoId: string,
  limit = 100
): Promise<VideoComment[]> {
  try {
    const res = await query(
      `SELECT c.id, c.body, c.created_at, c.parent_id, c.gamer_id,
              p.username, p.display_name, p.avatar_url
       FROM gaming_video_comments c
       JOIN gamer_profiles p ON p.id = c.gamer_id
       WHERE c.video_id = $1
       ORDER BY c.created_at ASC
       LIMIT $2`,
      [videoId, limit]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      body: String(r.body),
      createdAt: new Date(String(r.created_at)).toISOString(),
      parentId: r.parent_id ? String(r.parent_id) : null,
      gamerId: String(r.gamer_id),
      author: {
        username: String(r.username),
        displayName: String(r.display_name),
        avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
      },
    }));
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("parent_id")) {
      const res = await query(
        `SELECT c.id, c.body, c.created_at, c.gamer_id,
                p.username, p.display_name, p.avatar_url
         FROM gaming_video_comments c
         JOIN gamer_profiles p ON p.id = c.gamer_id
         WHERE c.video_id = $1
         ORDER BY c.created_at ASC
         LIMIT $2`,
        [videoId, limit]
      );
      return res.rows.map((r) => ({
        id: String(r.id),
        body: String(r.body),
        createdAt: new Date(String(r.created_at)).toISOString(),
        parentId: null,
        gamerId: String(r.gamer_id),
        author: {
          username: String(r.username),
          displayName: String(r.display_name),
          avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
        },
      }));
    }
    throw err;
  }
}

export async function deleteComment(input: {
  commentId: string;
  gamerId: string;
}): Promise<{ deleted: boolean; videoId: string | null }> {
  const res = await query(
    `DELETE FROM gaming_video_comments
     WHERE id = $1 AND gamer_id = $2
     RETURNING id, video_id`,
    [input.commentId, input.gamerId]
  );
  const row = res.rows[0];
  if (!row) return { deleted: false, videoId: null };
  return { deleted: true, videoId: String(row.video_id) };
}

export async function getCommentCount(videoId: string): Promise<number> {
  const res = await query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM gaming_video_comments WHERE video_id = $1`,
    [videoId]
  );
  return res.rows[0]?.n ?? 0;
}


/** Videos this gamer has liked (owner-only surface). */
export async function listLikedVideos(
  gamerId: string,
  limit = 48
): Promise<
  {
    id: string;
    videoUrl: string;
    caption: string;
    gameTitle: string;
    createdAt: string;
    likeCount: number;
  }[]
> {
  try {
    const res = await query(
      `SELECT
         v.id, v.video_url, v.caption, v.game_title, v.created_at,
         (SELECT COUNT(*)::int FROM gaming_video_likes l WHERE l.video_id = v.id) AS like_count
       FROM gaming_video_likes lk
       JOIN gaming_videos v ON v.id = lk.video_id
       WHERE lk.gamer_id = $1
         AND v.status = 'published'
       ORDER BY lk.created_at DESC
       LIMIT $2`,
      [gamerId, limit]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      videoUrl: cacheBustedVideoUrl(String(r.video_url)),
      caption: String(r.caption || ""),
      gameTitle: String(r.game_title || ""),
      createdAt: new Date(String(r.created_at)).toISOString(),
      likeCount: Number(r.like_count) || 0,
    }));
  } catch (err) {
    console.error(
      "[listLikedVideos]",
      err instanceof Error ? err.message : err
    );
    return [];
  }
}


/** Total likes received on this creator's published videos (includes self-likes). */
export async function getReceivedLikesCount(creatorId: string): Promise<number> {
  try {
    const res = await query<{ n: number }>(
      `SELECT COUNT(*)::int AS n
       FROM gaming_video_likes lk
       JOIN gaming_videos v ON v.id = lk.video_id
       WHERE v.creator_id = $1
         AND v.status = 'published'`,
      [creatorId]
    );
    return res.rows[0]?.n ?? 0;
  } catch (err) {
    console.error(
      "[getReceivedLikesCount]",
      err instanceof Error ? err.message : err
    );
    return 0;
  }
}

export type CreatorVideoGridItem = {
  id: string;
  videoUrl: string;
  caption: string;
  gameTitle: string;
  createdAt: string;
  likeCount: number;
};

/** Published videos for a creator profile grid. */
export async function listCreatorVideos(
  creatorId: string,
  limit = 48
): Promise<CreatorVideoGridItem[]> {
  try {
    const res = await query(
      `SELECT
         v.id, v.video_url, v.caption, v.game_title, v.created_at,
         (SELECT COUNT(*)::int FROM gaming_video_likes l WHERE l.video_id = v.id) AS like_count
       FROM gaming_videos v
       WHERE v.creator_id = $1
         AND v.status = 'published'
       ORDER BY v.created_at DESC
       LIMIT $2`,
      [creatorId, limit]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      videoUrl: cacheBustedVideoUrl(String(r.video_url)),
      caption: String(r.caption || ""),
      gameTitle: String(r.game_title || ""),
      createdAt: new Date(String(r.created_at)).toISOString(),
      likeCount: Number(r.like_count) || 0,
    }));
  } catch (err) {
    console.error(
      "[listCreatorVideos]",
      err instanceof Error ? err.message : err
    );
    return [];
  }
}
