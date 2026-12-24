# Phase 9 — Gaming Events & Tournaments

Free-entry, single-elimination tournaments (solo or team), public or
community-only. No paid entry, prize pools, or gambling — by design.

## Required database migration

Apply **`migrations/011_tournaments.sql`** manually in Neon (SQL Editor)
on the same production branch Vercel's `DATABASE_URL` points at. It is
additive only and idempotent:

- `tournaments`, `tournament_entries`, `tournament_entry_members`,
  `tournament_matches` (foreign keys, checks, partial unique indexes for
  duplicate registrations / team names / one active membership per gamer)
- `gamer_notifications` gains `tournament_id`, `tournament_match_id`,
  `dedupe_key`, and the type check expands to include `'tournament'`
  while keeping every existing type (`like`, `comment`, `reply`,
  `follow`, `message`, `live`)

Until 011 is applied, `/tournaments` shows a clear setup state and the
API returns `503 migration_required`; the rest of the site is unaffected.
Do **not** re-run migration 009 or 010 alone afterwards — their type
checks do not include `'tournament'`.

Also apply **`migrations/012_tournament_self_notification.sql`** (additive,
idempotent): it relaxes the notifications no-self check for tournament
notifications so an organizer who registers for their own tournament gets
the registration confirmation. Registration works before 012 is applied;
only that self-confirmation is skipped until then.

## How it works

- **Create** (`/tournaments/new`): any signed-in gamer. Title, game,
  solo/team (team size 2–5), max participants/teams (2–256), registration
  open/close + start dates, cover image (Vercel Blob upload or HTTPS URL,
  branded gradient fallback), public or community-only (creator and all
  entrants must be community members), rules, match format, and an
  optional "require my approval" toggle.
- **Discover** (`/tournaments`): Upcoming / Ongoing / Completed tabs,
  search, game filter, cover cards with participant counts and
  registration status, a global top-competitors leaderboard, and your
  own tournament history. Community-only events never leak to
  non-members (list, detail, and registration all enforce membership).
  `/events` redirects here; Tournaments is in the desktop sidebar and
  Discover (mobile bottom nav is unchanged).
- **Register**: solo in one tap; teams register a team name plus
  teammate usernames (captain + 1…teamSize−1 teammates, all resolved to
  real profiles). Duplicates and capacity are enforced inside a
  transaction that locks the tournament row, backed by partial unique
  indexes. One gamer cannot be on two active entries. Captains may
  withdraw before registration closes; withdrawing frees the slot and
  every roster member. With approval on, entries stay `pending` until
  the organizer approves/rejects them.
- **Bracket**: the organizer generates it from approved entries (seeded
  by registration order, standard seed pairing). Odd fields get byes for
  the top seeds, who advance automatically. Winners auto-advance when a
  result is confirmed; the final crowns champion + runner-up and
  completes the tournament.
- **Results**: any roster member of either side submits the score; the
  opposing side confirms or disputes with a reason. The organizer can
  verify/set the final score directly (ready, awaiting, or disputed
  matches) and schedule match times. Completed results are immutable.
  Draws are rejected — knockout matches need a deciding score.
- **Leaderboards**: per-tournament rankings (wins/losses/points) and a
  global competitor table. Points: 3 per win, +5 champion, +2 runner-up.
- **Notifications** (existing `gamer_notifications`, deduped by
  `dedupe_key`): registration confirmation, pending-registration alert
  to the organizer, approval/rejection, tournament started, match ready,
  result-confirmation request, dispute alert to the organizer, result
  confirmed, tournament completed/cancelled. No cron: the "starting
  reminder" fires when the organizer generates the bracket.

## Code map

- `lib/tournaments.ts` — engine (explicit `Db` executor for testability;
  routes pass `defaultDb`), `lib/tournament-types.ts` — shared types
- `app/api/tournaments/**` — discovery/create, detail, register/withdraw,
  entry approve/reject, start, cancel, match actions, global leaderboard
- `app/tournaments/**`, `components/TournamentsClient.tsx`,
  `components/CreateTournamentForm.tsx`,
  `components/TournamentDetailClient.tsx`

## Known limitations

- Single-elimination only (no double-elimination, Swiss, or groups yet).
- Seeding is registration order; no skill-based seeding or shuffling.
- Match format (Best of 1/3/5) is descriptive; one score pair per match.
- Notifications go to captains (not every roster member) for match events.
- The organizer may also compete in their own tournament; organizer
  verification is then self-verification — use approval + opponent
  confirmation for fairness, or a neutral organizer.
