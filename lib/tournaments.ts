import { query, withTransaction } from "@/lib/db";
import type { GamerProfile } from "@/lib/profiles";
import {
  MATCH_FORMATS,
  TOURNAMENT_GAMES,
  type CompetitionType,
  type EntryStatus,
  type GlobalLeaderboardRow,
  type LeaderboardRow,
  type MatchStatus,
  type TournamentDetail,
  type TournamentEntryView,
  type TournamentHistoryRow,
  type TournamentMatchView,
  type TournamentStatus,
  type TournamentSummary,
  type TournamentVisibility,
} from "@/lib/tournament-types";

/**
 * Phase 9: gaming events & tournaments.
 *
 * Free-entry single-elimination tournaments (solo or team), public or
 * community-only, with organizer-approved registration as an option,
 * byes for odd fields, participant-submitted results that need opponent
 * confirmation or organizer verification, disputes, leaderboards and
 * notifications through gamer_notifications.
 *
 * Every function takes an explicit Db executor so the whole engine is
 * testable against an ephemeral Postgres; API routes pass `defaultDb`.
 * All authorization is enforced here, server-side, inside transactions
 * that lock the tournament row for capacity/bracket/result changes.
 */

export type Db = {
  query: (
    text: string,
    params?: unknown[]
  ) => Promise<{ rows: Record<string, unknown>[] }>;
  transaction: <T>(fn: (tx: Db) => Promise<T>) => Promise<T>;
};

export const defaultDb: Db = {
  query: (text, params) => query(text, params),
  transaction: (fn) =>
    withTransaction((client) =>
      fn({
        query: (text, params) => client.query(text, params),
        transaction: (inner) => inner({
          query: (text, params) => client.query(text, params),
          transaction: (nested) => nested(defaultDbTx(client)),
        }),
      })
    ),
};

function defaultDbTx(client: {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
}): Db {
  return {
    query: (text, params) => client.query(text, params),
    transaction: (fn) => fn(defaultDbTx(client)),
  };
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export class TournamentError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.name = "TournamentError";
    this.status = status;
    this.code = code;
  }
}

/* ---------- pure helpers (unit-tested) ---------- */

export function validateTitle(input: unknown): string {
  if (typeof input !== "string") throw new TournamentError("Tournament title is required.");
  const title = input.trim().replace(/\s+/g, " ");
  if (title.length < 3) throw new TournamentError("Title must be at least 3 characters.");
  if (title.length > 120) throw new TournamentError("Title must be 120 characters or fewer.");
  return title;
}

export function validateGame(input: unknown): string {
  if (typeof input !== "string" || !(TOURNAMENT_GAMES as readonly string[]).includes(input.trim())) {
    throw new TournamentError("Select a valid game category.");
  }
  return input.trim();
}

export function validateText(input: unknown, label: string, max: number): string {
  if (input == null) return "";
  if (typeof input !== "string") throw new TournamentError(`${label} must be text.`);
  const value = input.trim();
  if (value.length > max) throw new TournamentError(`${label} must be ${max} characters or fewer.`);
  return value;
}

export function validateCoverUrl(input: unknown): string | null {
  if (input == null || input === "") return null;
  if (typeof input !== "string") throw new TournamentError("Cover image must be a URL.");
  const url = input.trim();
  if (!url) return null;
  if (!/^https:\/\//i.test(url) || url.length > 2048) {
    throw new TournamentError("Cover image URL must use HTTPS.");
  }
  return url;
}

export function validateDate(input: unknown, label: string): Date {
  if (typeof input !== "string" || !input.trim()) {
    throw new TournamentError(`${label} is required.`);
  }
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) throw new TournamentError(`${label} is not a valid date.`);
  return date;
}

export function nextPowerOfTwo(n: number): number {
  let size = 1;
  while (size < n) size *= 2;
  return size;
}

/**
 * Standard single-elimination seed order for a bracket of `size` slots,
 * e.g. size 8 -> [1,8,4,5,2,7,3,6]. Consecutive pairs play each other;
 * a seed greater than the entrant count is a bye for its opponent, so
 * top seeds receive byes first.
 */
export function seedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const nextSize = order.length * 2;
    const next: number[] = [];
    for (const seed of order) {
      next.push(seed, nextSize + 1 - seed);
    }
    order = next;
  }
  return order.slice(0, size);
}

export function roundName(round: number, totalRounds: number): string {
  const remaining = totalRounds - round;
  if (remaining === 0) return "Final";
  if (remaining === 1) return "Semifinal";
  if (remaining === 2) return "Quarterfinal";
  return `Round ${round}`;
}

/** Leaderboard points: 3 per win, +5 champion bonus, +2 runner-up. */
export function leaderboardPoints(wins: number, placement: "champion" | "runner_up" | null): number {
  return wins * 3 + (placement === "champion" ? 5 : placement === "runner_up" ? 2 : 0);
}

export function validateScores(scoreOne: unknown, scoreTwo: unknown): [number, number] {
  const one = Number(scoreOne);
  const two = Number(scoreTwo);
  if (!Number.isInteger(one) || !Number.isInteger(two) || one < 0 || two < 0 || one > 999 || two > 999) {
    throw new TournamentError("Scores must be whole numbers between 0 and 999.");
  }
  if (one === two) throw new TournamentError("A knockout match cannot end in a draw. Enter the deciding score.");
  return [one, two];
}

/* ---------- schema / visibility ---------- */

function isMissingSchema(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : "";
  return (
    msg.includes("tournaments") ||
    msg.includes("tournament_entries") ||
    msg.includes("tournament_matches") ||
    msg.includes("tournament_id") ||
    msg.includes("does not exist")
  );
}

function setupError(): TournamentError {
  return new TournamentError(
    "Tournaments are not set up yet. Apply migrations/011_tournaments.sql in Neon.",
    503,
    "migration_required"
  );
}

async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof TournamentError) throw err;
    if (isMissingSchema(err)) throw setupError();
    throw err;
  }
}

/** SQL fragment: tournament $alias is visible to viewer param. */
function visibleClause(alias: string, viewerParam: string): string {
  return `(
    ${alias}.visibility = 'public'
    OR ${alias}.organizer_id = ${viewerParam}
    OR EXISTS (
      SELECT 1 FROM community_memberships cm
      WHERE cm.community_id = ${alias}.community_id
        AND cm.gamer_id = ${viewerParam}
    )
  )`;
}

type TournamentRow = Record<string, unknown>;

function mapSummary(
  row: TournamentRow,
  viewerId: string | null,
  now = new Date()
): TournamentSummary {
  const status = String(row.status) as TournamentStatus;
  const participantCount = Number(row.participant_count ?? 0);
  const maxParticipants = Number(row.max_participants);
  const opens = new Date(String(row.registration_opens_at));
  const closes = new Date(String(row.registration_closes_at));
  let registrationState: TournamentSummary["registrationState"];
  if (status === "completed" || status === "cancelled") registrationState = "completed";
  else if (status === "ongoing") registrationState = "started";
  else if (now < opens) registrationState = "not_open";
  else if (now >= closes) registrationState = "closed";
  else if (participantCount >= maxParticipants) registrationState = "full";
  else registrationState = "open";
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description || ""),
    gameCategory: String(row.game_category),
    competitionType: String(row.competition_type) as CompetitionType,
    teamSize: Number(row.team_size),
    maxParticipants,
    registrationOpensAt: opens.toISOString(),
    registrationClosesAt: closes.toISOString(),
    startsAt: new Date(String(row.starts_at)).toISOString(),
    coverUrl: row.cover_url ? String(row.cover_url) : null,
    visibility: String(row.visibility) as TournamentVisibility,
    communityId: row.community_id ? String(row.community_id) : null,
    communityName: row.community_name ? String(row.community_name) : null,
    rules: String(row.rules || ""),
    matchFormat: String(row.match_format || "Single elimination"),
    requiresApproval: Boolean(row.requires_approval),
    status,
    organizer: {
      id: String(row.organizer_id),
      username: String(row.organizer_username),
      displayName: String(row.organizer_display_name),
      avatarUrl: row.organizer_avatar_url ? String(row.organizer_avatar_url) : null,
    },
    participantCount,
    pendingCount: Number(row.pending_count ?? 0),
    registrationState,
    viewerEntryStatus: row.viewer_entry_status
      ? (String(row.viewer_entry_status) as EntryStatus)
      : null,
    isOrganizer: Boolean(viewerId && viewerId === String(row.organizer_id)),
    championName: row.champion_name ? String(row.champion_name) : null,
    runnerUpName: row.runner_up_name ? String(row.runner_up_name) : null,
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

const SUMMARY_SELECT = `
  SELECT t.*,
    op.username AS organizer_username,
    op.display_name AS organizer_display_name,
    op.avatar_url AS organizer_avatar_url,
    gc.name AS community_name,
    (SELECT COUNT(*)::int FROM tournament_entries e
      WHERE e.tournament_id = t.id AND e.status IN ('pending','approved'))
      AS participant_count,
    (SELECT COUNT(*)::int FROM tournament_entries e
      WHERE e.tournament_id = t.id AND e.status = 'pending')
      AS pending_count,
    (SELECT e.status FROM tournament_entries e
      WHERE e.tournament_id = t.id AND e.captain_id = $VIEWER
        AND e.status IN ('pending','approved')
      ORDER BY e.created_at DESC LIMIT 1) AS viewer_entry_status,
    (SELECT COALESCE(ce.team_name, cp.display_name)
       FROM tournament_entries ce
       JOIN gamer_profiles cp ON cp.id = ce.captain_id
      WHERE ce.id = t.champion_entry_id) AS champion_name,
    (SELECT COALESCE(re.team_name, rp.display_name)
       FROM tournament_entries re
       JOIN gamer_profiles rp ON rp.id = re.captain_id
      WHERE re.id = t.runner_up_entry_id) AS runner_up_name
  FROM tournaments t
  JOIN gamer_profiles op ON op.id = t.organizer_id
  LEFT JOIN gaming_communities gc ON gc.id = t.community_id
`;

async function fetchTournamentRow(
  db: Db,
  tournamentId: string,
  viewerId: string | null,
  opts: { forUpdate?: boolean } = {}
): Promise<TournamentRow | null> {
  if (!isUuid(tournamentId)) return null;
  const sql =
    SUMMARY_SELECT.replaceAll("$VIEWER", "$2") +
    ` WHERE t.id = $1 AND ${visibleClause("t", "$2")}` +
    (opts.forUpdate ? " FOR UPDATE OF t" : "");
  const res = await db.query(sql, [tournamentId, viewerId]);
  return res.rows[0] ?? null;
}

async function notify(
  db: Db,
  input: {
    recipientId: string;
    actorId: string;
    tournamentId: string;
    matchId?: string | null;
    dedupeKey: string;
    /** Registration confirmations must reach the registrant even when
     *  they are also the organizer (actor === recipient). Other
     *  self-notifications stay suppressed to avoid spam. */
    allowSelf?: boolean;
  }
): Promise<void> {
  if (input.recipientId === input.actorId && !input.allowSelf) return;
  const insert = () =>
    db.query(
      `INSERT INTO gamer_notifications
         (recipient_id, actor_id, type, tournament_id, tournament_match_id, dedupe_key)
       VALUES ($1, $2, 'tournament', $3, $4, $5)
       ON CONFLICT DO NOTHING`,
      [input.recipientId, input.actorId, input.tournamentId, input.matchId ?? null, input.dedupeKey]
    );
  if (input.recipientId === input.actorId) {
    // Self-notification needs migration 012 (relaxes the no-self
    // check for tournament notifications). Savepoint so registration
    // still succeeds before 012 is applied.
    await db.query("SAVEPOINT tournament_self_notify");
    try {
      await insert();
      await db.query("RELEASE SAVEPOINT tournament_self_notify");
    } catch (err) {
      await db.query("ROLLBACK TO SAVEPOINT tournament_self_notify");
      const msg = err instanceof Error ? err.message : "";
      if (!msg.includes("gamer_notifications_no_self")) throw err;
    }
    return;
  }
  await insert();
}

/* ---------- creation & discovery ---------- */

export type CreateTournamentInput = {
  title: unknown;
  description?: unknown;
  gameCategory: unknown;
  competitionType?: unknown;
  teamSize?: unknown;
  maxParticipants: unknown;
  registrationOpensAt: unknown;
  registrationClosesAt: unknown;
  startsAt: unknown;
  coverUrl?: unknown;
  visibility?: unknown;
  communityId?: unknown;
  rules?: unknown;
  matchFormat?: unknown;
  requiresApproval?: unknown;
};

export async function createTournament(
  db: Db,
  organizer: GamerProfile,
  input: CreateTournamentInput
): Promise<TournamentSummary> {
  const title = validateTitle(input.title);
  const description = validateText(input.description, "Description", 2000);
  const gameCategory = validateGame(input.gameCategory);
  const competitionType: CompetitionType =
    input.competitionType === "team" ? "team" : "solo";
  const teamSize =
    competitionType === "solo" ? 1 : Math.trunc(Number(input.teamSize));
  if (competitionType === "team" && (teamSize < 2 || teamSize > 5)) {
    throw new TournamentError("Team size must be between 2 and 5 players.");
  }
  const maxParticipants = Math.trunc(Number(input.maxParticipants));
  if (!Number.isFinite(maxParticipants) || maxParticipants < 2 || maxParticipants > 256) {
    throw new TournamentError("Maximum participants must be between 2 and 256.");
  }
  const opens = validateDate(input.registrationOpensAt, "Registration opening date");
  const closes = validateDate(input.registrationClosesAt, "Registration closing date");
  const starts = validateDate(input.startsAt, "Tournament start date");
  if (!(opens < closes)) {
    throw new TournamentError("Registration must open before it closes.");
  }
  if (closes > starts) {
    throw new TournamentError("Registration must close on or before the start date.");
  }
  const coverUrl = validateCoverUrl(input.coverUrl);
  const visibility: TournamentVisibility =
    input.visibility === "community" ? "community" : "public";
  const rules = validateText(input.rules, "Rules", 4000);
  const matchFormat =
    typeof input.matchFormat === "string" &&
    (MATCH_FORMATS as readonly string[]).includes(input.matchFormat)
      ? input.matchFormat
      : "Single elimination";
  const requiresApproval = input.requiresApproval === true;
  const communityId =
    visibility === "community" && typeof input.communityId === "string"
      ? input.communityId
      : null;
  if (visibility === "community" && (!communityId || !isUuid(communityId))) {
    throw new TournamentError("Select the community for a community-only tournament.");
  }

  return guard(() =>
    db.transaction(async (tx) => {
      if (visibility === "community") {
        const member = await tx.query(
          `SELECT role FROM community_memberships
           WHERE community_id = $1 AND gamer_id = $2`,
          [communityId, organizer.id]
        );
        if (!member.rows[0]) {
          throw new TournamentError(
            "You must be a member of that community to create a community tournament.",
            403
          );
        }
      }
      const res = await tx.query(
        `INSERT INTO tournaments
           (organizer_id, community_id, title, description, game_category,
            competition_type, team_size, max_participants,
            registration_opens_at, registration_closes_at, starts_at,
            cover_url, visibility, rules, match_format, requires_approval)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
         RETURNING id`,
        [
          organizer.id,
          communityId,
          title,
          description,
          gameCategory,
          competitionType,
          teamSize,
          maxParticipants,
          opens.toISOString(),
          closes.toISOString(),
          starts.toISOString(),
          coverUrl,
          visibility,
          rules,
          matchFormat,
          requiresApproval,
        ]
      );
      const row = await fetchTournamentRow(tx, String(res.rows[0].id), organizer.id);
      if (!row) throw new TournamentError("Tournament could not be loaded.", 500);
      return mapSummary(row, organizer.id);
    })
  );
}

export async function listTournaments(
  db: Db,
  opts: {
    viewerId: string | null;
    status?: string | null;
    q?: string | null;
    game?: string | null;
    limit?: number;
  }
): Promise<TournamentSummary[]> {
  const status: TournamentStatus | null =
    opts.status === "ongoing" || opts.status === "completed" || opts.status === "upcoming"
      ? opts.status
      : null;
  const q = (opts.q || "").trim().slice(0, 80);
  const game =
    opts.game && (TOURNAMENT_GAMES as readonly string[]).includes(opts.game)
      ? opts.game
      : null;
  const limit = Math.min(Math.max(opts.limit ?? 60, 1), 100);
  return guard(async () => {
    const res = await db.query(
      SUMMARY_SELECT.replaceAll("$VIEWER", "$1") +
        ` WHERE ${visibleClause("t", "$1")}
            AND t.status <> 'cancelled'
            AND ($2::text IS NULL OR t.status = $2)
            AND ($3::text IS NULL OR t.game_category = $3)
            AND ($4::text = '' OR t.title ILIKE '%' || $4 || '%'
                 OR t.description ILIKE '%' || $4 || '%')
          ORDER BY
            CASE t.status WHEN 'ongoing' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END,
            t.starts_at ASC
          LIMIT $5`,
      [opts.viewerId, status, game, q, limit]
    );
    return res.rows.map((row) => mapSummary(row, opts.viewerId));
  });
}

/* ---------- detail, entries, bracket, leaderboard ---------- */

async function fetchEntries(
  db: Db,
  tournamentId: string,
  viewerId: string | null,
  isOrganizer: boolean
): Promise<TournamentEntryView[]> {
  const res = await db.query(
    `SELECT e.*, p.username AS captain_username, p.display_name AS captain_display_name
     FROM tournament_entries e
     JOIN gamer_profiles p ON p.id = e.captain_id
     WHERE e.tournament_id = $1
       AND (
         e.status = 'approved'
         OR $3::boolean
         OR e.captain_id = $2
       )
     ORDER BY e.seed ASC NULLS LAST, e.created_at ASC`,
    [tournamentId, viewerId, isOrganizer]
  );
  const entryIds = res.rows.map((r) => String(r.id));
  const membersByEntry = new Map<string, TournamentEntryView["members"]>();
  if (entryIds.length > 0) {
    const members = await db.query(
      `SELECT m.entry_id, m.profile_id, m.role, p.username, p.display_name, p.avatar_url
       FROM tournament_entry_members m
       JOIN gamer_profiles p ON p.id = m.profile_id
       WHERE m.entry_id = ANY($1::uuid[]) AND m.is_active
       ORDER BY CASE m.role WHEN 'captain' THEN 0 ELSE 1 END, m.created_at ASC`,
      [entryIds]
    );
    for (const m of members.rows) {
      const list = membersByEntry.get(String(m.entry_id)) ?? [];
      list.push({
        profileId: String(m.profile_id),
        username: String(m.username),
        displayName: String(m.display_name),
        avatarUrl: m.avatar_url ? String(m.avatar_url) : null,
        role: String(m.role) === "captain" ? "captain" : "member",
      });
      membersByEntry.set(String(m.entry_id), list);
    }
  }
  return res.rows.map((r) => ({
    id: String(r.id),
    captainId: String(r.captain_id),
    captainUsername: String(r.captain_username),
    displayName: r.team_name ? String(r.team_name) : String(r.captain_display_name),
    teamName: r.team_name ? String(r.team_name) : null,
    status: String(r.status) as EntryStatus,
    seed: r.seed == null ? null : Number(r.seed),
    members: membersByEntry.get(String(r.id)) ?? [],
    createdAt: new Date(String(r.created_at)).toISOString(),
  }));
}

async function fetchMatches(
  db: Db,
  tournamentId: string
): Promise<TournamentMatchView[]> {
  const res = await db.query(
    `SELECT m.*,
       COALESCE(e1.team_name, p1.display_name) AS entry_one_name,
       COALESCE(e2.team_name, p2.display_name) AS entry_two_name
     FROM tournament_matches m
     LEFT JOIN tournament_entries e1 ON e1.id = m.entry_one_id
     LEFT JOIN gamer_profiles p1 ON p1.id = e1.captain_id
     LEFT JOIN tournament_entries e2 ON e2.id = m.entry_two_id
     LEFT JOIN gamer_profiles p2 ON p2.id = e2.captain_id
     WHERE m.tournament_id = $1
     ORDER BY m.round ASC, m.position ASC`,
    [tournamentId]
  );
  const totalRounds = res.rows.reduce((max, r) => Math.max(max, Number(r.round)), 0);
  return res.rows.map((r) => ({
    id: String(r.id),
    round: Number(r.round),
    roundName: roundName(Number(r.round), totalRounds),
    position: Number(r.position),
    entryOneId: r.entry_one_id ? String(r.entry_one_id) : null,
    entryTwoId: r.entry_two_id ? String(r.entry_two_id) : null,
    entryOneName: r.entry_one_name ? String(r.entry_one_name) : null,
    entryTwoName: r.entry_two_name ? String(r.entry_two_name) : null,
    winnerEntryId: r.winner_entry_id ? String(r.winner_entry_id) : null,
    status: String(r.status) as MatchStatus,
    scoreOne: r.score_one == null ? null : Number(r.score_one),
    scoreTwo: r.score_two == null ? null : Number(r.score_two),
    submittedByEntryId: r.submitted_by_entry_id ? String(r.submitted_by_entry_id) : null,
    disputeReason: r.dispute_reason ? String(r.dispute_reason) : null,
    scheduledAt: r.scheduled_at ? new Date(String(r.scheduled_at)).toISOString() : null,
  }));
}

export function computeLeaderboard(
  entries: TournamentEntryView[],
  matches: TournamentMatchView[],
  championEntryId: string | null,
  runnerUpEntryId: string | null
): LeaderboardRow[] {
  const approved = entries.filter((e) => e.status === "approved");
  const rows = new Map<string, LeaderboardRow>(
    approved.map((e) => [
      e.id,
      {
        entryId: e.id,
        displayName: e.displayName,
        captainUsername: e.captainUsername,
        wins: 0,
        losses: 0,
        points: 0,
        placement:
          e.id === championEntryId
            ? "champion"
            : e.id === runnerUpEntryId
              ? "runner_up"
              : null,
      },
    ])
  );
  for (const match of matches) {
    if (match.status !== "completed" || !match.winnerEntryId) continue;
    const winner = rows.get(match.winnerEntryId);
    if (winner) winner.wins += 1;
    const loserId =
      match.winnerEntryId === match.entryOneId ? match.entryTwoId : match.entryOneId;
    const loser = loserId ? rows.get(loserId) : undefined;
    if (loser) loser.losses += 1;
  }
  for (const row of rows.values()) {
    row.points = leaderboardPoints(row.wins, row.placement);
  }
  return [...rows.values()].sort(
    (a, b) => b.points - a.points || b.wins - a.wins || a.losses - b.losses ||
      a.displayName.localeCompare(b.displayName)
  );
}

export async function getTournamentDetail(
  db: Db,
  tournamentId: string,
  viewerId: string | null
): Promise<TournamentDetail | null> {
  return guard(async () => {
    const row = await fetchTournamentRow(db, tournamentId, viewerId);
    if (!row) return null;
    const summary = mapSummary(row, viewerId);
    const entries = await fetchEntries(db, tournamentId, viewerId, summary.isOrganizer);
    const matches = await fetchMatches(db, tournamentId);
    const viewerEntry = viewerId
      ? entries.find(
          (e) =>
            (e.captainId === viewerId ||
              e.members.some((m) => m.profileId === viewerId)) &&
            (e.status === "pending" || e.status === "approved")
        )
      : undefined;
    return {
      tournament: summary,
      entries,
      matches,
      leaderboard: computeLeaderboard(
        entries,
        matches,
        row.champion_entry_id ? String(row.champion_entry_id) : null,
        row.runner_up_entry_id ? String(row.runner_up_entry_id) : null
      ),
      viewerEntryId: viewerEntry?.id ?? null,
    };
  });
}

/* ---------- registration ---------- */

export type RegisterInput = {
  teamName?: unknown;
  memberUsernames?: unknown;
};

export async function registerEntry(
  db: Db,
  tournamentId: string,
  me: GamerProfile,
  input: RegisterInput
): Promise<{ entryId: string; status: EntryStatus }> {
  return guard(() =>
    db.transaction(async (tx) => {
      const row = await fetchTournamentRow(tx, tournamentId, me.id, { forUpdate: true });
      if (!row) throw new TournamentError("Tournament not found.", 404);
      const summary = mapSummary(row, me.id);
      if (summary.status !== "upcoming") {
        throw new TournamentError("Registration is closed: this tournament has already started.");
      }
      if (summary.registrationState === "not_open") {
        throw new TournamentError("Registration has not opened yet.");
      }
      if (summary.registrationState === "closed") {
        throw new TournamentError("Registration has closed.");
      }
      // "full" is enforced after the duplicate check below so an
      // already-registered gamer gets the accurate error.

      // Resolve roster.
      let teamName: string | null = null;
      let memberIds: string[] = [];
      if (summary.competitionType === "team") {
        teamName = validateText(input.teamName, "Team name", 48);
        if (teamName.length < 2) throw new TournamentError("Team name must be at least 2 characters.");
        const usernames = Array.isArray(input.memberUsernames)
          ? input.memberUsernames
              .map((u) => String(u).trim().replace(/^@/, "").toLowerCase())
              .filter(Boolean)
          : [];
        const unique = [...new Set(usernames)];
        if (unique.length !== usernames.length) {
          throw new TournamentError("Team member usernames must not repeat.");
        }
        if (unique.length < 1 || unique.length > summary.teamSize - 1) {
          throw new TournamentError(
            `Add between 1 and ${summary.teamSize - 1} teammate usernames (team size ${summary.teamSize} including you).`
          );
        }
        if (unique.includes(me.username.toLowerCase())) {
          throw new TournamentError("You are the captain; do not list your own username as a teammate.");
        }
        const found = await tx.query(
          `SELECT id, username FROM gamer_profiles WHERE lower(username) = ANY($1::text[])`,
          [unique]
        );
        if (found.rows.length !== unique.length) {
          const foundNames = new Set(found.rows.map((r) => String(r.username).toLowerCase()));
          const missing = unique.filter((u) => !foundNames.has(u));
          throw new TournamentError(`No gamer found for: ${missing.map((u) => "@" + u).join(", ")}`);
        }
        memberIds = found.rows.map((r) => String(r.id));
      }

      // Community eligibility for captain and every teammate.
      if (summary.visibility === "community" && summary.communityId) {
        const everyone = [me.id, ...memberIds];
        const members = await tx.query(
          `SELECT gamer_id FROM community_memberships
           WHERE community_id = $1 AND gamer_id = ANY($2::uuid[])`,
          [summary.communityId, everyone]
        );
        if (members.rows.length !== everyone.length) {
          throw new TournamentError(
            "This is a community-only tournament: the captain and every teammate must be community members.",
            403
          );
        }
      }

      // Duplicate + capacity checks under the tournament row lock.
      const clash = await tx.query(
        `SELECT profile_id FROM tournament_entry_members
         WHERE tournament_id = $1 AND is_active AND profile_id = ANY($2::uuid[])`,
        [tournamentId, [me.id, ...memberIds]]
      );
      if (clash.rows.length > 0) {
        throw new TournamentError(
          clash.rows.some((r) => String(r.profile_id) === me.id)
            ? "You are already registered in this tournament."
            : "One of your teammates is already registered in this tournament."
        );
      }
      const counts = await tx.query(
        `SELECT COUNT(*)::int AS n FROM tournament_entries
         WHERE tournament_id = $1 AND status IN ('pending','approved')`,
        [tournamentId]
      );
      if (Number(counts.rows[0].n) >= summary.maxParticipants) {
        throw new TournamentError("This tournament is full.");
      }
      if (teamName) {
        const nameClash = await tx.query(
          `SELECT id FROM tournament_entries
           WHERE tournament_id = $1 AND status IN ('pending','approved')
             AND lower(team_name) = lower($2)`,
          [tournamentId, teamName]
        );
        if (nameClash.rows[0]) throw new TournamentError("That team name is already taken in this tournament.");
      }

      const status: EntryStatus = summary.requiresApproval ? "pending" : "approved";
      let entryId: string;
      try {
        const inserted = await tx.query(
          `INSERT INTO tournament_entries (tournament_id, captain_id, team_name, status)
           VALUES ($1, $2, $3, $4) RETURNING id`,
          [tournamentId, me.id, teamName, status]
        );
        entryId = String(inserted.rows[0].id);
        await tx.query(
          `INSERT INTO tournament_entry_members
             (entry_id, tournament_id, profile_id, role)
           VALUES ($1, $2, $3, 'captain')`,
          [entryId, tournamentId, me.id]
        );
        for (const memberId of memberIds) {
          await tx.query(
            `INSERT INTO tournament_entry_members
               (entry_id, tournament_id, profile_id, role)
             VALUES ($1, $2, $3, 'member')`,
            [entryId, tournamentId, memberId]
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("uq_tournament_entries") || msg.includes("uq_tournament_entry_members")) {
          throw new TournamentError("Duplicate registration: you or a teammate is already entered.");
        }
        throw err;
      }

      // Registration confirmation to the captain (actor: organizer) and
      // a heads-up to the organizer when approval is required.
      await notify(tx, {
        recipientId: me.id,
        actorId: summary.organizer.id,
        tournamentId,
        dedupeKey: `tournament:${tournamentId}:registered:${entryId}`,
        allowSelf: true,
      });
      if (status === "pending") {
        await notify(tx, {
          recipientId: summary.organizer.id,
          actorId: me.id,
          tournamentId,
          dedupeKey: `tournament:${tournamentId}:pending:${entryId}`,
        });
      }
      return { entryId, status };
    })
  );
}

export async function withdrawEntry(
  db: Db,
  tournamentId: string,
  me: GamerProfile
): Promise<void> {
  return guard(() =>
    db.transaction(async (tx) => {
      const row = await fetchTournamentRow(tx, tournamentId, me.id, { forUpdate: true });
      if (!row) throw new TournamentError("Tournament not found.", 404);
      const summary = mapSummary(row, me.id);
      if (summary.status !== "upcoming") {
        throw new TournamentError("You cannot withdraw after the tournament has started.");
      }
      if (new Date() >= new Date(summary.registrationClosesAt)) {
        throw new TournamentError("Registration has closed; withdrawal is no longer available.");
      }
      const entry = await tx.query(
        `SELECT id FROM tournament_entries
         WHERE tournament_id = $1 AND captain_id = $2
           AND status IN ('pending','approved')
         FOR UPDATE`,
        [tournamentId, me.id]
      );
      if (!entry.rows[0]) {
        throw new TournamentError("Only the captain of an active entry can withdraw it.", 403);
      }
      const entryId = String(entry.rows[0].id);
      await tx.query(
        `UPDATE tournament_entries SET status = 'withdrawn', updated_at = NOW() WHERE id = $1`,
        [entryId]
      );
      await tx.query(
        `UPDATE tournament_entry_members SET is_active = FALSE WHERE entry_id = $1`,
        [entryId]
      );
    })
  );
}

export async function respondToEntry(
  db: Db,
  tournamentId: string,
  entryId: string,
  organizer: GamerProfile,
  decision: "approved" | "rejected"
): Promise<void> {
  if (!isUuid(entryId)) throw new TournamentError("Entry not found.", 404);
  return guard(() =>
    db.transaction(async (tx) => {
      const row = await fetchTournamentRow(tx, tournamentId, organizer.id, { forUpdate: true });
      if (!row) throw new TournamentError("Tournament not found.", 404);
      const summary = mapSummary(row, organizer.id);
      if (!summary.isOrganizer) {
        throw new TournamentError("Only the organizer can approve or reject registrations.", 403);
      }
      if (summary.status !== "upcoming") {
        throw new TournamentError("Registrations can no longer be changed.");
      }
      const entry = await tx.query(
        `SELECT id, captain_id, status FROM tournament_entries
         WHERE id = $1 AND tournament_id = $2 FOR UPDATE`,
        [entryId, tournamentId]
      );
      if (!entry.rows[0]) throw new TournamentError("Entry not found.", 404);
      if (String(entry.rows[0].status) !== "pending") {
        throw new TournamentError("Only pending registrations can be approved or rejected.");
      }
      if (decision === "approved") {
        const counts = await tx.query(
          `SELECT COUNT(*)::int AS n FROM tournament_entries
           WHERE tournament_id = $1 AND status = 'approved'`,
          [tournamentId]
        );
        if (Number(counts.rows[0].n) >= summary.maxParticipants) {
          throw new TournamentError("This tournament is already full.");
        }
      }
      await tx.query(
        `UPDATE tournament_entries SET status = $2, updated_at = NOW() WHERE id = $1`,
        [entryId, decision]
      );
      if (decision === "rejected") {
        await tx.query(
          `UPDATE tournament_entry_members SET is_active = FALSE WHERE entry_id = $1`,
          [entryId]
        );
      }
      await notify(tx, {
        recipientId: String(entry.rows[0].captain_id),
        actorId: organizer.id,
        tournamentId,
        dedupeKey: `tournament:${tournamentId}:entry-${decision}:${entryId}`,
      });
    })
  );
}

/* ---------- bracket generation & match flow ---------- */

async function captainOf(db: Db, entryId: string): Promise<string | null> {
  const res = await db.query(
    `SELECT captain_id FROM tournament_entries WHERE id = $1`,
    [entryId]
  );
  return res.rows[0] ? String(res.rows[0].captain_id) : null;
}

async function notifyMatchReady(
  db: Db,
  tournamentId: string,
  organizerId: string,
  matchId: string,
  entryIds: (string | null)[]
): Promise<void> {
  for (const entryId of entryIds) {
    if (!entryId) continue;
    const captain = await captainOf(db, entryId);
    if (!captain) continue;
    await notify(db, {
      recipientId: captain,
      actorId: organizerId,
      tournamentId,
      matchId,
      dedupeKey: `tournament:${tournamentId}:match-ready:${matchId}:${entryId}`,
    });
  }
}

/**
 * Advance a confirmed winner into the next match (or crown the champion
 * when the final completes). Runs inside the caller's transaction.
 */
async function advanceWinner(
  tx: Db,
  summary: TournamentSummary,
  match: Record<string, unknown>,
  winnerEntryId: string
): Promise<void> {
  const nextMatchId = match.next_match_id ? String(match.next_match_id) : null;
  if (!nextMatchId) {
    // Final: crown champion + runner-up, complete, notify everyone.
    const loserEntryId =
      winnerEntryId === String(match.entry_one_id)
        ? String(match.entry_two_id)
        : String(match.entry_one_id);
    await tx.query(
      `UPDATE tournaments
       SET status = 'completed', champion_entry_id = $2,
           runner_up_entry_id = $3, updated_at = NOW()
       WHERE id = $1`,
      [summary.id, winnerEntryId, loserEntryId]
    );
    const captains = await tx.query(
      `SELECT captain_id, id FROM tournament_entries
       WHERE tournament_id = $1 AND status = 'approved'`,
      [summary.id]
    );
    for (const c of captains.rows) {
      await notify(tx, {
        recipientId: String(c.captain_id),
        actorId: summary.organizer.id,
        tournamentId: summary.id,
        dedupeKey: `tournament:${summary.id}:completed:${String(c.id)}`,
      });
    }
    return;
  }
  const slotColumn = Number(match.next_slot) === 1 ? "entry_one_id" : "entry_two_id";
  const updated = await tx.query(
    `UPDATE tournament_matches
     SET ${slotColumn} = $2, updated_at = NOW(),
         status = CASE
           WHEN (CASE WHEN $3 = 1 THEN $2::uuid ELSE entry_one_id END) IS NOT NULL
            AND (CASE WHEN $3 = 2 THEN $2::uuid ELSE entry_two_id END) IS NOT NULL
           THEN 'ready' ELSE status END
     WHERE id = $1
     RETURNING id, entry_one_id, entry_two_id, status`,
    [nextMatchId, winnerEntryId, Number(match.next_slot)]
  );
  const next = updated.rows[0];
  if (next && String(next.status) === "ready") {
    await notifyMatchReady(tx, summary.id, summary.organizer.id, nextMatchId, [
      next.entry_one_id ? String(next.entry_one_id) : null,
      next.entry_two_id ? String(next.entry_two_id) : null,
    ]);
  }
}

export async function startTournament(
  db: Db,
  tournamentId: string,
  organizer: GamerProfile
): Promise<{ matchCount: number; entrantCount: number }> {
  return guard(() =>
    db.transaction(async (tx) => {
      const row = await fetchTournamentRow(tx, tournamentId, organizer.id, { forUpdate: true });
      if (!row) throw new TournamentError("Tournament not found.", 404);
      const summary = mapSummary(row, organizer.id);
      if (!summary.isOrganizer) {
        throw new TournamentError("Only the organizer can start the tournament.", 403);
      }
      if (summary.status !== "upcoming") {
        throw new TournamentError("This tournament has already started.");
      }
      const entries = await tx.query(
        `SELECT id, captain_id FROM tournament_entries
         WHERE tournament_id = $1 AND status = 'approved'
         ORDER BY created_at ASC, id ASC
         FOR UPDATE`,
        [tournamentId]
      );
      const entrants = entries.rows.map((r) => ({
        id: String(r.id),
        captainId: String(r.captain_id),
      }));
      if (entrants.length < 2) {
        throw new TournamentError("At least 2 approved participants are needed to generate a bracket.");
      }

      const size = nextPowerOfTwo(entrants.length);
      const totalRounds = Math.log2(size);
      const order = seedOrder(size);
      const bySeed = new Map<number, string>();
      for (let i = 0; i < entrants.length; i += 1) {
        bySeed.set(i + 1, entrants[i].id);
        await tx.query(
          `UPDATE tournament_entries SET seed = $2, updated_at = NOW() WHERE id = $1`,
          [entrants[i].id, i + 1]
        );
      }

      // Create every round first (later rounds start empty), wiring
      // next_match_id/next_slot, then fill round 1 from the seed order.
      const matchIds = new Map<string, string>();
      for (let round = totalRounds; round >= 1; round -= 1) {
        const count = size / 2 ** round;
        for (let position = 1; position <= count; position += 1) {
          const nextId =
            round < totalRounds
              ? matchIds.get(`${round + 1}:${Math.ceil(position / 2)}`)
              : null;
          const inserted = await tx.query(
            `INSERT INTO tournament_matches
               (tournament_id, round, position, next_match_id, next_slot, status)
             VALUES ($1, $2, $3, $4, $5, 'pending')
             RETURNING id`,
            [
              tournamentId,
              round,
              position,
              nextId,
              round < totalRounds ? (position % 2 === 1 ? 1 : 2) : null,
            ]
          );
          matchIds.set(`${round}:${position}`, String(inserted.rows[0].id));
        }
      }

      for (let position = 1; position <= size / 2; position += 1) {
        const seedOne = order[(position - 1) * 2];
        const seedTwo = order[(position - 1) * 2 + 1];
        const entryOne = bySeed.get(seedOne) ?? null;
        const entryTwo = bySeed.get(seedTwo) ?? null;
        const matchId = matchIds.get(`1:${position}`)!;
        if (entryOne && entryTwo) {
          await tx.query(
            `UPDATE tournament_matches
             SET entry_one_id = $2, entry_two_id = $3, status = 'ready', updated_at = NOW()
             WHERE id = $1`,
            [matchId, entryOne, entryTwo]
          );
          await notifyMatchReady(tx, tournamentId, organizer.id, matchId, [entryOne, entryTwo]);
        } else {
          const winner = entryOne ?? entryTwo;
          if (!winner) continue; // cannot happen: size < 2 * entrants
          await tx.query(
            `UPDATE tournament_matches
             SET entry_one_id = $2, entry_two_id = $3,
                 winner_entry_id = $4, status = 'bye', updated_at = NOW()
             WHERE id = $1
             RETURNING *`,
            [matchId, entryOne, entryTwo, winner]
          );
          const matchRow = await tx.query(
            `SELECT * FROM tournament_matches WHERE id = $1`,
            [matchId]
          );
          if (totalRounds === 1) {
            // Two-slot bracket where one side is a bye means a single
            // entrant, already excluded above; keep a safe fallback.
            await advanceWinner(tx, summary, matchRow.rows[0], winner);
          } else {
            const nextId = String(matchRow.rows[0].next_match_id);
            const slotColumn =
              Number(matchRow.rows[0].next_slot) === 1 ? "entry_one_id" : "entry_two_id";
            const updated = await tx.query(
              `UPDATE tournament_matches SET ${slotColumn} = $2, updated_at = NOW()
               WHERE id = $1 RETURNING entry_one_id, entry_two_id`,
              [nextId, winner]
            );
            const next = updated.rows[0];
            if (next?.entry_one_id && next?.entry_two_id) {
              await tx.query(
                `UPDATE tournament_matches SET status = 'ready', updated_at = NOW() WHERE id = $1`,
                [nextId]
              );
              await notifyMatchReady(tx, tournamentId, organizer.id, nextId, [
                String(next.entry_one_id),
                String(next.entry_two_id),
              ]);
            }
          }
        }
      }

      await tx.query(
        `UPDATE tournaments SET status = 'ongoing', updated_at = NOW() WHERE id = $1`,
        [tournamentId]
      );
      // Starting reminder to every approved captain.
      for (const entrant of entrants) {
        await notify(tx, {
          recipientId: entrant.captainId,
          actorId: organizer.id,
          tournamentId,
          dedupeKey: `tournament:${tournamentId}:started:${entrant.id}`,
        });
      }
      return { matchCount: size - 1, entrantCount: entrants.length };
    })
  );
}

async function loadMatchForUpdate(
  tx: Db,
  tournamentId: string,
  matchId: string,
  viewer: GamerProfile
): Promise<{ summary: TournamentSummary; match: Record<string, unknown> }> {
  if (!isUuid(matchId)) throw new TournamentError("Match not found.", 404);
  const row = await fetchTournamentRow(tx, tournamentId, viewer.id, { forUpdate: true });
  if (!row) throw new TournamentError("Tournament not found.", 404);
  const summary = mapSummary(row, viewer.id);
  const match = await tx.query(
    `SELECT * FROM tournament_matches WHERE id = $1 AND tournament_id = $2 FOR UPDATE`,
    [matchId, tournamentId]
  );
  if (!match.rows[0]) throw new TournamentError("Match not found.", 404);
  return { summary, match: match.rows[0] };
}

/** Entry id the viewer plays for in this match, or null. */
async function viewerEntryInMatch(
  tx: Db,
  match: Record<string, unknown>,
  profileId: string
): Promise<string | null> {
  const entryIds = [match.entry_one_id, match.entry_two_id]
    .filter(Boolean)
    .map(String);
  if (entryIds.length === 0) return null;
  const res = await tx.query(
    `SELECT entry_id FROM tournament_entry_members
     WHERE entry_id = ANY($1::uuid[]) AND profile_id = $2 AND is_active`,
    [entryIds, profileId]
  );
  return res.rows[0] ? String(res.rows[0].entry_id) : null;
}

async function completeMatch(
  tx: Db,
  summary: TournamentSummary,
  match: Record<string, unknown>,
  scoreOne: number,
  scoreTwo: number,
  confirmedByProfileId: string
): Promise<void> {
  const winnerEntryId =
    scoreOne > scoreTwo ? String(match.entry_one_id) : String(match.entry_two_id);
  await tx.query(
    `UPDATE tournament_matches
     SET status = 'completed', score_one = $2, score_two = $3,
         winner_entry_id = $4, confirmed_by_profile_id = $5,
         dispute_reason = NULL, updated_at = NOW()
     WHERE id = $1`,
    [String(match.id), scoreOne, scoreTwo, winnerEntryId, confirmedByProfileId]
  );
  // Result confirmation to both captains.
  for (const entryId of [match.entry_one_id, match.entry_two_id]) {
    if (!entryId) continue;
    const captain = await captainOf(tx, String(entryId));
    if (!captain) continue;
    await notify(tx, {
      recipientId: captain,
      actorId: confirmedByProfileId,
      tournamentId: summary.id,
      matchId: String(match.id),
      dedupeKey: `tournament:${summary.id}:result:${String(match.id)}:${String(entryId)}`,
    });
  }
  await advanceWinner(tx, summary, match, winnerEntryId);
}

export async function submitResult(
  db: Db,
  tournamentId: string,
  matchId: string,
  me: GamerProfile,
  scoreOneInput: unknown,
  scoreTwoInput: unknown
): Promise<void> {
  const [scoreOne, scoreTwo] = validateScores(scoreOneInput, scoreTwoInput);
  return guard(() =>
    db.transaction(async (tx) => {
      const { summary, match } = await loadMatchForUpdate(tx, tournamentId, matchId, me);
      if (summary.status !== "ongoing") throw new TournamentError("This tournament is not in progress.");
      if (String(match.status) !== "ready") {
        throw new TournamentError("A result can only be submitted for a ready match.");
      }
      const myEntryId = await viewerEntryInMatch(tx, match, me.id);
      if (!myEntryId) {
        throw new TournamentError("Only a participant in this match can submit its result.", 403);
      }
      await tx.query(
        `UPDATE tournament_matches
         SET status = 'awaiting_confirmation', score_one = $2, score_two = $3,
             submitted_by_entry_id = $4, submitted_by_profile_id = $5,
             updated_at = NOW()
         WHERE id = $1`,
        [matchId, scoreOne, scoreTwo, myEntryId, me.id]
      );
      const opponentEntryId =
        myEntryId === String(match.entry_one_id)
          ? String(match.entry_two_id)
          : String(match.entry_one_id);
      const opponentCaptain = await captainOf(tx, opponentEntryId);
      if (opponentCaptain) {
        await notify(tx, {
          recipientId: opponentCaptain,
          actorId: me.id,
          tournamentId,
          matchId,
          dedupeKey: `tournament:${tournamentId}:confirm-request:${matchId}`,
        });
      }
    })
  );
}

export async function confirmResult(
  db: Db,
  tournamentId: string,
  matchId: string,
  me: GamerProfile
): Promise<void> {
  return guard(() =>
    db.transaction(async (tx) => {
      const { summary, match } = await loadMatchForUpdate(tx, tournamentId, matchId, me);
      if (String(match.status) !== "awaiting_confirmation") {
        throw new TournamentError("There is no submitted result awaiting confirmation.");
      }
      const myEntryId = await viewerEntryInMatch(tx, match, me.id);
      if (!myEntryId) {
        throw new TournamentError("Only a participant in this match can confirm its result.", 403);
      }
      if (myEntryId === String(match.submitted_by_entry_id)) {
        throw new TournamentError("The submitting side cannot confirm its own result; the opponent or organizer must confirm.", 403);
      }
      await completeMatch(
        tx,
        summary,
        match,
        Number(match.score_one),
        Number(match.score_two),
        me.id
      );
    })
  );
}

export async function disputeResult(
  db: Db,
  tournamentId: string,
  matchId: string,
  me: GamerProfile,
  reasonInput: unknown
): Promise<void> {
  const reason = validateText(reasonInput, "Dispute reason", 1000);
  if (reason.length < 3) throw new TournamentError("Explain the dispute in at least 3 characters.");
  return guard(() =>
    db.transaction(async (tx) => {
      const { summary, match } = await loadMatchForUpdate(tx, tournamentId, matchId, me);
      if (String(match.status) !== "awaiting_confirmation") {
        throw new TournamentError("Only a submitted result can be disputed.");
      }
      const myEntryId = await viewerEntryInMatch(tx, match, me.id);
      if (!myEntryId) {
        throw new TournamentError("Only a participant in this match can dispute its result.", 403);
      }
      if (myEntryId === String(match.submitted_by_entry_id)) {
        throw new TournamentError("The submitting side cannot dispute its own result.", 403);
      }
      await tx.query(
        `UPDATE tournament_matches
         SET status = 'disputed', dispute_reason = $2, updated_at = NOW()
         WHERE id = $1`,
        [matchId, reason]
      );
      await notify(tx, {
        recipientId: summary.organizer.id,
        actorId: me.id,
        tournamentId,
        matchId,
        dedupeKey: `tournament:${tournamentId}:dispute:${matchId}`,
      });
    })
  );
}

/** Organizer verification: set/confirm the final score directly. */
export async function organizerVerifyResult(
  db: Db,
  tournamentId: string,
  matchId: string,
  organizer: GamerProfile,
  scoreOneInput: unknown,
  scoreTwoInput: unknown
): Promise<void> {
  const [scoreOne, scoreTwo] = validateScores(scoreOneInput, scoreTwoInput);
  return guard(() =>
    db.transaction(async (tx) => {
      const { summary, match } = await loadMatchForUpdate(tx, tournamentId, matchId, organizer);
      if (!summary.isOrganizer) {
        throw new TournamentError("Only the organizer can verify results.", 403);
      }
      if (summary.status !== "ongoing") throw new TournamentError("This tournament is not in progress.");
      if (!["ready", "awaiting_confirmation", "disputed"].includes(String(match.status))) {
        throw new TournamentError("This match result can no longer be changed.");
      }
      if (!match.entry_one_id || !match.entry_two_id) {
        throw new TournamentError("Both opponents must be decided before a result can be verified.");
      }
      await completeMatch(tx, summary, match, scoreOne, scoreTwo, organizer.id);
    })
  );
}

export async function scheduleMatch(
  db: Db,
  tournamentId: string,
  matchId: string,
  organizer: GamerProfile,
  scheduledAtInput: unknown
): Promise<void> {
  const scheduledAt =
    scheduledAtInput == null || scheduledAtInput === ""
      ? null
      : validateDate(scheduledAtInput, "Match date");
  return guard(() =>
    db.transaction(async (tx) => {
      const { summary, match } = await loadMatchForUpdate(tx, tournamentId, matchId, organizer);
      if (!summary.isOrganizer) {
        throw new TournamentError("Only the organizer can schedule matches.", 403);
      }
      if (["completed", "bye"].includes(String(match.status))) {
        throw new TournamentError("Completed matches cannot be rescheduled.");
      }
      await tx.query(
        `UPDATE tournament_matches SET scheduled_at = $2, updated_at = NOW() WHERE id = $1`,
        [matchId, scheduledAt ? scheduledAt.toISOString() : null]
      );
    })
  );
}

export async function cancelTournament(
  db: Db,
  tournamentId: string,
  organizer: GamerProfile
): Promise<void> {
  return guard(() =>
    db.transaction(async (tx) => {
      const row = await fetchTournamentRow(tx, tournamentId, organizer.id, { forUpdate: true });
      if (!row) throw new TournamentError("Tournament not found.", 404);
      const summary = mapSummary(row, organizer.id);
      if (!summary.isOrganizer) {
        throw new TournamentError("Only the organizer can cancel this tournament.", 403);
      }
      if (summary.status !== "upcoming") {
        throw new TournamentError("Only an upcoming tournament can be cancelled.");
      }
      await tx.query(
        `UPDATE tournaments SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
        [tournamentId]
      );
      const captains = await tx.query(
        `SELECT id, captain_id FROM tournament_entries
         WHERE tournament_id = $1 AND status IN ('pending','approved')`,
        [tournamentId]
      );
      for (const c of captains.rows) {
        await notify(tx, {
          recipientId: String(c.captain_id),
          actorId: organizer.id,
          tournamentId,
          dedupeKey: `tournament:${tournamentId}:cancelled:${String(c.id)}`,
        });
      }
    })
  );
}

/* ---------- global leaderboard & history ---------- */

export async function globalLeaderboard(
  db: Db,
  viewerId: string | null,
  limit = 25
): Promise<GlobalLeaderboardRow[]> {
  return guard(async () => {
    const res = await db.query(
      `WITH visible AS (
         SELECT t.id, t.champion_entry_id
         FROM tournaments t
         WHERE t.status IN ('ongoing','completed')
           AND ${visibleClause("t", "$1")}
       ),
       entry_results AS (
         SELECT e.id AS entry_id, e.captain_id, e.tournament_id,
           (SELECT COUNT(*)::int FROM tournament_matches m
             WHERE m.tournament_id = e.tournament_id
               AND m.status = 'completed' AND m.winner_entry_id = e.id) AS wins,
           (SELECT COUNT(*)::int FROM tournament_matches m
             WHERE m.tournament_id = e.tournament_id
               AND m.status = 'completed'
               AND (m.entry_one_id = e.id OR m.entry_two_id = e.id)
               AND m.winner_entry_id <> e.id) AS losses,
           EXISTS (SELECT 1 FROM visible v WHERE v.champion_entry_id = e.id) AS is_champion,
           EXISTS (
             SELECT 1 FROM tournaments t2
             WHERE t2.runner_up_entry_id = e.id
               AND t2.id IN (SELECT id FROM visible)
           ) AS is_runner_up
         FROM tournament_entries e
         WHERE e.status = 'approved'
           AND e.tournament_id IN (SELECT id FROM visible)
       )
       SELECT p.id AS profile_id, p.username, p.display_name, p.avatar_url,
         COUNT(*)::int AS tournaments_played,
         COALESCE(SUM(er.wins),0)::int AS wins,
         COALESCE(SUM(er.losses),0)::int AS losses,
         COUNT(*) FILTER (WHERE er.is_champion)::int AS titles,
         COALESCE(SUM(er.wins * 3
           + CASE WHEN er.is_champion THEN 5 WHEN er.is_runner_up THEN 2 ELSE 0 END),0)::int AS points
       FROM entry_results er
       JOIN gamer_profiles p ON p.id = er.captain_id
       GROUP BY p.id, p.username, p.display_name, p.avatar_url
       ORDER BY points DESC, wins DESC, titles DESC, p.username ASC
       LIMIT $2`,
      [viewerId, Math.min(Math.max(limit, 1), 100)]
    );
    return res.rows.map((r) => ({
      profileId: String(r.profile_id),
      username: String(r.username),
      displayName: String(r.display_name),
      avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
      tournamentsPlayed: Number(r.tournaments_played),
      wins: Number(r.wins),
      losses: Number(r.losses),
      titles: Number(r.titles),
      points: Number(r.points),
    }));
  });
}

export async function myTournamentHistory(
  db: Db,
  profileId: string,
  limit = 20
): Promise<TournamentHistoryRow[]> {
  return guard(async () => {
    // One row per tournament even when the gamer is both organizer
    // and participant, or withdrew and re-registered (multiple entry
    // rows): DISTINCT ON picks the best entry (approved > pending >
    // withdrawn/rejected, newest first), then FULL OUTER JOIN with
    // organized tournaments and label the roles.
    const res = await db.query(
      `WITH participant AS (
         SELECT DISTINCT ON (t.id)
           t.id, t.title, t.game_category, t.status, t.starts_at,
           e.status AS entry_status,
           COALESCE(e.team_name, p.display_name) AS display_name,
           CASE WHEN t.champion_entry_id = e.id THEN 'champion'
                WHEN t.runner_up_entry_id = e.id THEN 'runner_up'
                ELSE NULL END AS placement
         FROM tournament_entry_members m
         JOIN tournament_entries e ON e.id = m.entry_id
         JOIN tournaments t ON t.id = e.tournament_id
         JOIN gamer_profiles p ON p.id = e.captain_id
         WHERE m.profile_id = $1
         ORDER BY t.id,
           CASE e.status WHEN 'approved' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END,
           e.created_at DESC
       ),
       organized AS (
         SELECT t.id, t.title, t.game_category, t.status, t.starts_at
         FROM tournaments t
         WHERE t.organizer_id = $1
       )
       SELECT
         COALESCE(p.id, o.id) AS id,
         COALESCE(p.title, o.title) AS title,
         COALESCE(p.game_category, o.game_category) AS game_category,
         COALESCE(p.status, o.status) AS status,
         COALESCE(p.starts_at, o.starts_at) AS starts_at,
         p.entry_status,
         p.display_name,
         p.placement,
         (o.id IS NOT NULL) AS is_organizer,
         (p.id IS NOT NULL) AS is_participant
       FROM participant p
       FULL OUTER JOIN organized o ON o.id = p.id
       ORDER BY COALESCE(p.starts_at, o.starts_at) DESC
       LIMIT $2`,
      [profileId, Math.min(Math.max(limit, 1), 50)]
    );
    return res.rows.map((r) => ({
      tournamentId: String(r.id),
      title: String(r.title),
      gameCategory: String(r.game_category),
      status: String(r.status) as TournamentStatus,
      startsAt: new Date(String(r.starts_at)).toISOString(),
      entryStatus: r.entry_status ? (String(r.entry_status) as EntryStatus) : null,
      displayName: r.display_name ? String(r.display_name) : "",
      placement: r.placement ? (String(r.placement) as "champion" | "runner_up") : null,
      isOrganizer: Boolean(r.is_organizer),
      isParticipant: Boolean(r.is_participant),
    }));
  });
}
