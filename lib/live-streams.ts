import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { query, withTransaction } from "@/lib/db";
import { decodeCursor, encodeCursor, isUuid } from "@/lib/direct-messages";
import { ALLOWED_GAMES, type GamerProfile } from "@/lib/profiles";
import {
  LIVE_GAME_CATEGORIES,
  type LiveChatMessage,
  type LiveStreamDetail,
  type LiveStreamSummary,
  type StreamIngestDetails,
} from "@/lib/live-types";

/**
 * Phase 8: gaming live streaming foundation.
 *
 * Provider-independent design: this app owns stream records, lifecycle,
 * hashed stream keys, chat, viewer presence and notifications. A
 * replaceable media server (recommended: self-hosted MediaMTX) only
 * moves media, configured purely through environment variables — see
 * docs/streaming.md. No provider secrets are hardcoded, plain stream
 * keys are never stored, and public responses never contain keys.
 *
 * A mobile website cannot capture arbitrary Android gameplay in the
 * background; broadcasting phone gameplay requires the future native
 * Android companion app (MediaProjection) or OBS/another RTMP encoder.
 */

export const LIVE_CHAT_MAX_BODY = 500;
export const LIVE_CHAT_PAGE_SIZE = 50;
const VIEWER_FRESH_SECONDS = 45;

export class LiveError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.name = "LiveError";
    this.status = status;
    this.code = code;
  }
}

/* ---------- pure helpers (unit-tested) ---------- */

export function validateStreamTitle(input: unknown): string {
  if (typeof input !== "string") throw new LiveError("Stream title is required.");
  const title = input.trim().replace(/\s+/g, " ");
  if (title.length < 3) throw new LiveError("Stream title must be at least 3 characters.");
  if (title.length > 120) throw new LiveError("Stream title must be 120 characters or fewer.");
  return title;
}

export function validateGameCategory(input: unknown): string {
  if (typeof input !== "string") throw new LiveError("Select a game category.");
  const game = input.trim();
  const allowed = new Set<string>([...ALLOWED_GAMES, ...LIVE_GAME_CATEGORIES]);
  if (!allowed.has(game)) throw new LiveError("Select a valid game category.");
  return game;
}

export function validateStreamDescription(input: unknown): string {
  if (input == null) return "";
  if (typeof input !== "string") throw new LiveError("Description must be text.");
  const description = input.trim();
  if (description.length > 500) {
    throw new LiveError("Description must be 500 characters or fewer.");
  }
  return description;
}

export function validateChatBody(input: unknown): string {
  if (typeof input !== "string") throw new LiveError("Message must be text.");
  const body = input.trim();
  if (body.length < 1) throw new LiveError("Message cannot be empty.");
  if (body.length > LIVE_CHAT_MAX_BODY) {
    throw new LiveError(`Message must be ${LIVE_CHAT_MAX_BODY} characters or fewer.`);
  }
  return body;
}

export function isValidPublicId(value: string): boolean {
  return /^[a-z0-9][a-z0-9-]{5,63}$/.test(value);
}

export function generatePublicId(): string {
  return randomBytes(8).toString("hex");
}

export function generateStreamKey(): string {
  return randomBytes(24).toString("base64url");
}

export function hashStreamKey(streamKey: string): string {
  const pepper = process.env.STREAM_KEY_PEPPER || "";
  return createHash("sha256").update(`${pepper}:${streamKey}`).digest("hex");
}

export function verifyStreamKey(streamKey: string, expectedHash: string): boolean {
  if (!streamKey || !expectedHash) return false;
  const actual = Buffer.from(hashStreamKey(streamKey), "hex");
  let expected: Buffer;
  try {
    expected = Buffer.from(expectedHash, "hex");
  } catch {
    return false;
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Anti-spam decision for live chat (pure, unit-tested). */
export function chatRateLimit(input: {
  lastMessageAt: string | null;
  messagesLastMinute: number;
  now?: number;
}): { allowed: boolean; retryAfterSeconds: number } {
  const now = input.now ?? Date.now();
  if (input.messagesLastMinute >= 20) {
    return { allowed: false, retryAfterSeconds: 30 };
  }
  if (input.lastMessageAt) {
    const elapsed = now - Date.parse(input.lastMessageAt);
    if (!Number.isNaN(elapsed) && elapsed < 2000) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((2000 - elapsed) / 1000)),
      };
    }
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function isValidViewerKey(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(value);
}

/* ---------- provider adapter (env-configured, no secrets in code) ---------- */

export type StreamingConfig = {
  providerName: string | null;
  ingestBaseUrl: string | null;
  whipIngestTemplate: string | null;
  hlsPlaybackTemplate: string | null;
  whepPlaybackTemplate: string | null;
  /** Ingest + playback both configured: real broadcasting can work. */
  configured: boolean;
};

function cleanEnv(value: string | undefined): string | null {
  const v = value?.trim().replace(/\/+$/, "");
  return v ? v : null;
}

export function getStreamingConfig(): StreamingConfig {
  const ingestBaseUrl = cleanEnv(process.env.STREAM_RTMP_INGEST_BASE);
  const hlsPlaybackTemplate = cleanEnv(process.env.STREAM_HLS_PLAYBACK_TEMPLATE);
  return {
    providerName: cleanEnv(process.env.STREAM_PROVIDER),
    ingestBaseUrl,
    whipIngestTemplate: cleanEnv(process.env.STREAM_WHIP_INGEST_TEMPLATE),
    hlsPlaybackTemplate,
    whepPlaybackTemplate: cleanEnv(process.env.STREAM_WHEP_PLAYBACK_TEMPLATE),
    configured: Boolean(ingestBaseUrl && hlsPlaybackTemplate),
  };
}

function fillTemplate(template: string, publicId: string): string {
  return template
    .replaceAll("{streamId}", publicId)
    .replaceAll("{publicId}", publicId);
}

export function buildPlaybackUrl(publicId: string): string | null {
  const { hlsPlaybackTemplate } = getStreamingConfig();
  if (!hlsPlaybackTemplate) return null;
  if (hlsPlaybackTemplate.includes("{streamId}") || hlsPlaybackTemplate.includes("{publicId}")) {
    return fillTemplate(hlsPlaybackTemplate, publicId);
  }
  return `${hlsPlaybackTemplate}/${publicId}/index.m3u8`;
}

export function buildIngestDetails(
  publicId: string,
  streamKey: string
): StreamIngestDetails {
  const config = getStreamingConfig();
  // OBS/Android-encoder convention: Server = ingest base,
  // Stream Key = "<publicId>?user=<publicId>&pass=<secret>" so the
  // media server's HTTP auth callback can verify the secret against
  // the stored hash (see /api/live/provider-auth and docs/streaming.md).
  const obsStreamKey = `${publicId}?user=${publicId}&pass=${streamKey}`;
  return {
    providerConfigured: config.configured,
    providerName: config.providerName,
    ingestServerUrl: config.ingestBaseUrl,
    streamKey: obsStreamKey,
    ingestUrl: config.ingestBaseUrl
      ? `${config.ingestBaseUrl}/${obsStreamKey}`
      : null,
  };
}

/* ---------- errors / mapping ---------- */

function isMissingLiveSchema(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : "";
  return (
    msg.includes("live_streams") ||
    msg.includes("live_chat_messages") ||
    msg.includes("live_viewers") ||
    msg.includes("does not exist")
  );
}

function setupError(): LiveError {
  return new LiveError(
    "Live streaming is not set up yet. Apply migrations/010_live_streaming.sql in Neon.",
    503,
    "migration_required"
  );
}

function mapStream(row: Record<string, unknown>): LiveStreamSummary {
  return {
    id: String(row.id),
    publicId: String(row.public_id),
    title: String(row.title),
    gameCategory: String(row.game_category),
    description: String(row.description || ""),
    status: row.status === "ended" ? "ended" : "live",
    startedAt: new Date(String(row.started_at)).toISOString(),
    endedAt: row.ended_at ? new Date(String(row.ended_at)).toISOString() : null,
    viewerCount: Number(row.viewer_count ?? 0),
    creator: {
      id: String(row.creator_id),
      username: String(row.creator_username),
      displayName: String(row.creator_display_name),
      avatarUrl: row.creator_avatar_url ? String(row.creator_avatar_url) : null,
      isPrivate: Boolean(row.creator_is_private),
    },
  };
}

const STREAM_SELECT = `
  SELECT s.id, s.public_id, s.title, s.game_category, s.description,
         s.status, s.started_at, s.ended_at, s.creator_id,
         p.username AS creator_username,
         p.display_name AS creator_display_name,
         p.avatar_url AS creator_avatar_url,
         p.is_private AS creator_is_private,
         (SELECT COUNT(*)::int FROM live_viewers v
           WHERE v.stream_id = s.id
             AND v.last_seen_at > NOW() - INTERVAL '${VIEWER_FRESH_SECONDS} seconds'
         ) AS viewer_count
  FROM live_streams s
  JOIN gamer_profiles p ON p.id = s.creator_id`;

/**
 * Private creators' streams are visible only to themselves and their
 * approved followers. Public creators' streams are discoverable by all.
 */
const VISIBILITY = `(
  p.is_private = FALSE
  OR ($VIEWER::uuid IS NOT NULL AND (
    s.creator_id = $VIEWER::uuid
    OR EXISTS (SELECT 1 FROM gamer_follows f
               WHERE f.follower_id = $VIEWER::uuid
                 AND f.following_id = s.creator_id)
  ))
)`;

function visibilityFor(paramIndex: number): string {
  return VISIBILITY.replaceAll("$VIEWER", `$${paramIndex}`);
}

/* ---------- discovery / detail ---------- */

export async function listLiveStreams(
  viewerProfileId: string | null,
  limit = 50
): Promise<LiveStreamSummary[]> {
  try {
    const res = await query(
      `${STREAM_SELECT}
       WHERE s.status = 'live' AND ${visibilityFor(1)}
       ORDER BY s.started_at DESC
       LIMIT $2`,
      [viewerProfileId, Math.min(Math.max(limit, 1), 100)]
    );
    return res.rows.map(mapStream);
  } catch (err) {
    if (isMissingLiveSchema(err)) throw setupError();
    throw err;
  }
}

export async function getStreamDetail(
  publicId: string,
  viewer: GamerProfile | null
): Promise<LiveStreamDetail | null> {
  if (!isValidPublicId(publicId)) return null;
  let row: Record<string, unknown> | undefined;
  try {
    const res = await query(
      `${STREAM_SELECT}
       WHERE s.public_id = $1 AND ${visibilityFor(2)}
       LIMIT 1`,
      [publicId, viewer?.id ?? null]
    );
    row = res.rows[0];
  } catch (err) {
    if (isMissingLiveSchema(err)) throw setupError();
    throw err;
  }
  if (!row) return null;
  const summary = mapStream(row);
  const config = getStreamingConfig();
  const isOwner = Boolean(viewer && viewer.id === summary.creator.id);

  let followState: LiveStreamDetail["followState"] = "signed-out";
  if (viewer) {
    if (isOwner) followState = "self";
    else {
      const { isFollowing, getPendingRequest } = await import("@/lib/profiles");
      if (await isFollowing(viewer.id, summary.creator.id)) followState = "following";
      else if (await getPendingRequest(viewer.id, summary.creator.id)) followState = "requested";
      else followState = "none";
    }
  }

  return {
    ...summary,
    providerConfigured: config.configured,
    providerName: config.providerName,
    playbackUrl:
      summary.status === "live" && config.configured
        ? buildPlaybackUrl(summary.publicId)
        : null,
    isOwner,
    followState,
  };
}

function toSummary(detail: LiveStreamDetail): LiveStreamSummary {
  return {
    id: detail.id,
    publicId: detail.publicId,
    title: detail.title,
    gameCategory: detail.gameCategory,
    description: detail.description,
    status: detail.status,
    startedAt: detail.startedAt,
    endedAt: detail.endedAt,
    viewerCount: detail.viewerCount,
    creator: detail.creator,
  };
}

export async function getActiveStreamForCreator(
  creatorId: string
): Promise<LiveStreamSummary | null> {
  try {
    const res = await query(
      `${STREAM_SELECT} WHERE s.creator_id = $1 AND s.status = 'live' LIMIT 1`,
      [creatorId]
    );
    return res.rows[0] ? mapStream(res.rows[0]) : null;
  } catch (err) {
    if (isMissingLiveSchema(err)) throw setupError();
    throw err;
  }
}

/* ---------- lifecycle ---------- */

export async function createStream(
  me: GamerProfile,
  input: { title: unknown; gameCategory: unknown; description: unknown }
): Promise<{ stream: LiveStreamSummary; ingest: StreamIngestDetails }> {
  const title = validateStreamTitle(input.title);
  const gameCategory = validateGameCategory(input.gameCategory);
  const description = validateStreamDescription(input.description);
  const publicId = generatePublicId();
  const streamKey = generateStreamKey();

  let streamId: string;
  try {
    streamId = await withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO live_streams
           (public_id, creator_id, title, game_category, description, stream_key_hash)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [publicId, me.id, title, gameCategory, description, hashStreamKey(streamKey)]
      );
      const id = String(inserted.rows[0].id);
      // Notify followers exactly once per stream session. Savepoint so a
      // notifications problem can never block going live.
      await client.query("SAVEPOINT notify_followers");
      try {
        await client.query(
          `INSERT INTO gamer_notifications (recipient_id, actor_id, type, stream_id)
           SELECT f.follower_id, $1, 'live', $2
           FROM gamer_follows f
           WHERE f.following_id = $1
           ON CONFLICT DO NOTHING`,
          [me.id, id]
        );
        await client.query("RELEASE SAVEPOINT notify_followers");
      } catch {
        await client.query("ROLLBACK TO SAVEPOINT notify_followers");
      }
      return id;
    });
  } catch (err) {
    if (isMissingLiveSchema(err)) throw setupError();
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("uq_live_streams_one_live_per_creator")) {
      const existing = await getActiveStreamForCreator(me.id).catch(() => null);
      throw new LiveError(
        existing
          ? `You already have an active stream: /live/${existing.publicId}. End it before starting another.`
          : "You already have an active stream. End it before starting another.",
        409,
        "already_live"
      );
    }
    throw err;
  }

  const detail = await getStreamDetail(publicId, me);
  if (!detail || detail.id !== streamId) {
    throw new LiveError("Stream created but could not be loaded.", 500);
  }
  return { stream: toSummary(detail), ingest: buildIngestDetails(publicId, streamKey) };
}

async function requireOwnedStream(
  me: GamerProfile,
  publicId: string
): Promise<Record<string, unknown>> {
  if (!isValidPublicId(publicId)) throw new LiveError("Stream not found.", 404);
  let res;
  try {
    res = await query(
      `SELECT id, public_id, creator_id, status FROM live_streams WHERE public_id = $1 LIMIT 1`,
      [publicId]
    );
  } catch (err) {
    if (isMissingLiveSchema(err)) throw setupError();
    throw err;
  }
  const row = res.rows[0];
  if (!row) throw new LiveError("Stream not found.", 404);
  if (String(row.creator_id) !== me.id) {
    throw new LiveError("Only the stream creator can do that.", 403);
  }
  return row;
}

export async function endStream(
  me: GamerProfile,
  publicId: string
): Promise<LiveStreamSummary> {
  await requireOwnedStream(me, publicId);
  await query(
    `UPDATE live_streams
     SET status = 'ended', ended_at = COALESCE(ended_at, NOW()), updated_at = NOW()
     WHERE public_id = $1 AND creator_id = $2`,
    [publicId, me.id]
  );
  const detail = await getStreamDetail(publicId, me);
  if (!detail) throw new LiveError("Stream not found.", 404);
  return toSummary(detail);
}

export async function rotateStreamKey(
  me: GamerProfile,
  publicId: string
): Promise<StreamIngestDetails> {
  const row = await requireOwnedStream(me, publicId);
  if (row.status !== "live") {
    throw new LiveError("This stream has ended.", 409);
  }
  const streamKey = generateStreamKey();
  await query(
    `UPDATE live_streams SET stream_key_hash = $1, updated_at = NOW()
     WHERE public_id = $2 AND creator_id = $3 AND status = 'live'`,
    [hashStreamKey(streamKey), publicId, me.id]
  );
  return buildIngestDetails(publicId, streamKey);
}

/**
 * Media-server auth callback verification. Publish requires the secret
 * key for a live stream; read is allowed while the stream is live.
 */
export async function verifyProviderAccess(input: {
  publicId: string;
  streamKey?: string | null;
  action: "publish" | "read";
}): Promise<boolean> {
  if (!isValidPublicId(input.publicId)) return false;
  let res;
  try {
    res = await query(
      `SELECT status, stream_key_hash FROM live_streams WHERE public_id = $1 LIMIT 1`,
      [input.publicId]
    );
  } catch {
    return false;
  }
  const row = res.rows[0];
  if (!row || row.status !== "live") return false;
  if (input.action === "read") return true;
  return verifyStreamKey(input.streamKey || "", String(row.stream_key_hash));
}

/* ---------- viewer presence ---------- */

export async function viewerHeartbeat(input: {
  publicId: string;
  viewerKey: unknown;
  profileId: string | null;
}): Promise<{ viewerCount: number; status: string }> {
  if (!isValidPublicId(input.publicId)) throw new LiveError("Stream not found.", 404);
  if (!isValidViewerKey(input.viewerKey)) {
    throw new LiveError("Invalid viewer key.");
  }
  try {
    const stream = await query(
      `SELECT id, status FROM live_streams WHERE public_id = $1 LIMIT 1`,
      [input.publicId]
    );
    const row = stream.rows[0];
    if (!row) throw new LiveError("Stream not found.", 404);
    if (row.status !== "live") return { viewerCount: 0, status: "ended" };

    await query(
      `INSERT INTO live_viewers (stream_id, viewer_key, profile_id, last_seen_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (stream_id, viewer_key)
       DO UPDATE SET last_seen_at = NOW(), profile_id = EXCLUDED.profile_id`,
      [row.id, input.viewerKey, input.profileId]
    );
    // Lazy prune of stale presence rows for this stream.
    await query(
      `DELETE FROM live_viewers
       WHERE stream_id = $1 AND last_seen_at < NOW() - INTERVAL '10 minutes'`,
      [row.id]
    );
    const count = await query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM live_viewers
       WHERE stream_id = $1
         AND last_seen_at > NOW() - INTERVAL '${VIEWER_FRESH_SECONDS} seconds'`,
      [row.id]
    );
    return { viewerCount: count.rows[0]?.n ?? 0, status: "live" };
  } catch (err) {
    if (err instanceof LiveError) throw err;
    if (isMissingLiveSchema(err)) throw setupError();
    throw err;
  }
}

/* ---------- live chat ---------- */

function mapChat(row: Record<string, unknown>): LiveChatMessage {
  return {
    id: String(row.id),
    streamId: String(row.stream_id),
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

async function resolveVisibleStream(
  publicId: string,
  viewerProfileId: string | null
): Promise<{ id: string; status: string; creatorId: string }> {
  if (!isValidPublicId(publicId)) throw new LiveError("Stream not found.", 404);
  let res;
  try {
    res = await query(
      `SELECT s.id, s.status, s.creator_id
       FROM live_streams s
       JOIN gamer_profiles p ON p.id = s.creator_id
       WHERE s.public_id = $1 AND ${visibilityFor(2)}
       LIMIT 1`,
      [publicId, viewerProfileId]
    );
  } catch (err) {
    if (isMissingLiveSchema(err)) throw setupError();
    throw err;
  }
  const row = res.rows[0];
  if (!row) throw new LiveError("Stream not found.", 404);
  return {
    id: String(row.id),
    status: String(row.status),
    creatorId: String(row.creator_id),
  };
}

export async function listChatMessages(input: {
  publicId: string;
  viewerProfileId: string | null;
  after?: string | null;
}): Promise<{ messages: LiveChatMessage[]; cursor: string | null; status: string }> {
  const stream = await resolveVisibleStream(input.publicId, input.viewerProfileId);
  const cursor = decodeCursor(input.after);
  let rows: Record<string, unknown>[];
  if (cursor) {
    const res = await query(
      `SELECT m.id, m.stream_id, m.body, m.created_at, m.author_id,
              p.username, p.display_name, p.avatar_url
       FROM live_chat_messages m
       JOIN gamer_profiles p ON p.id = m.author_id
       WHERE m.stream_id = $1 AND m.deleted_at IS NULL
         AND (m.created_at, m.id) > ($2::timestamptz, $3::uuid)
       ORDER BY m.created_at ASC, m.id ASC
       LIMIT $4`,
      [stream.id, cursor.createdAt, cursor.id, LIVE_CHAT_PAGE_SIZE]
    );
    rows = res.rows;
  } else {
    const res = await query(
      `SELECT m.id, m.stream_id, m.body, m.created_at, m.author_id,
              p.username, p.display_name, p.avatar_url
       FROM live_chat_messages m
       JOIN gamer_profiles p ON p.id = m.author_id
       WHERE m.stream_id = $1 AND m.deleted_at IS NULL
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT $2`,
      [stream.id, LIVE_CHAT_PAGE_SIZE]
    );
    rows = [...res.rows].reverse();
  }
  const messages = rows.map(mapChat);
  const last = messages[messages.length - 1];
  return {
    messages,
    cursor: last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : input.after ?? null,
    status: stream.status,
  };
}

export async function sendChatMessage(input: {
  me: GamerProfile;
  publicId: string;
  body: unknown;
}): Promise<LiveChatMessage> {
  const body = validateChatBody(input.body);
  const stream = await resolveVisibleStream(input.publicId, input.me.id);
  if (stream.status !== "live") {
    throw new LiveError("This stream has ended. Chat is read-only.", 409);
  }

  const recent = await query<{ n: number; last_at: string | null }>(
    `SELECT COUNT(*)::int AS n, MAX(created_at) AS last_at
     FROM live_chat_messages
     WHERE author_id = $1 AND created_at > NOW() - INTERVAL '60 seconds'`,
    [input.me.id]
  );
  const limit = chatRateLimit({
    lastMessageAt: recent.rows[0]?.last_at
      ? new Date(String(recent.rows[0].last_at)).toISOString()
      : null,
    messagesLastMinute: recent.rows[0]?.n ?? 0,
  });
  if (!limit.allowed) {
    throw new LiveError(
      `Slow down — try again in ${limit.retryAfterSeconds}s.`,
      429,
      "rate_limited"
    );
  }

  const inserted = await query(
    `INSERT INTO live_chat_messages (stream_id, author_id, body)
     VALUES ($1, $2, $3)
     RETURNING id, stream_id, body, created_at, author_id`,
    [stream.id, input.me.id, body]
  );
  const row = inserted.rows[0];
  return {
    id: String(row.id),
    streamId: String(row.stream_id),
    body: String(row.body),
    createdAt: new Date(String(row.created_at)).toISOString(),
    author: {
      id: input.me.id,
      username: input.me.username,
      displayName: input.me.displayName,
      avatarUrl: input.me.avatarUrl,
    },
  };
}

export { isUuid };
