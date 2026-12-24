"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, Crown, ShieldAlert, Trophy, Users } from "lucide-react";
import type {
  TournamentDetail,
  TournamentMatchView,
} from "@/lib/tournament-types";
import { TournamentCover, formatDateTime, registrationLabel } from "@/components/TournamentsClient";

const inputClass =
  "rounded-lg border border-[#2a2a2a] bg-[#090909] px-2.5 py-2 text-sm text-white outline-none focus:border-[#FF3038]/60";
const primaryBtn =
  "rounded-full bg-[#FF3038] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#c41e26] disabled:opacity-50";
const ghostBtn =
  "rounded-full border border-[#2a2a2a] px-3.5 py-2 text-sm font-semibold text-white transition hover:border-[#FF3038]/50 disabled:opacity-50";

export function TournamentDetailClient({
  detail,
  signedIn,
  viewerId,
}: {
  detail: TournamentDetail;
  signedIn: boolean;
  viewerId: string | null;
}) {
  const router = useRouter();
  const t = detail.tournament;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [teamName, setTeamName] = useState("");
  const [teammates, setTeammates] = useState("");
  const [confirmAction, setConfirmAction] = useState<"withdraw" | "cancel" | null>(null);

  const myEntry = detail.entries.find((e) => e.id === detail.viewerEntryId);
  const approved = detail.entries.filter((e) => e.status === "approved");
  const pending = detail.entries.filter((e) => e.status === "pending");
  const rounds = [...new Set(detail.matches.map((m) => m.round))].sort((a, b) => a - b);

  async function act(key: string, url: string, body: unknown) {
    setBusy(key);
    setError(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body ?? {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Action failed");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-24">
      <div className="overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#121212]">
        <TournamentCover t={t} tall />
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wide">
            <span className="rounded-full bg-[#FF3038]/15 px-2.5 py-1 text-[#FF3038]">{t.gameCategory}</span>
            <span className="rounded-full bg-[#1a1a1a] px-2.5 py-1 text-[#c8c8c8]">
              {t.competitionType === "team" ? `Team · ${t.teamSize}v${t.teamSize}` : "Solo"}
            </span>
            <span className="rounded-full bg-[#1a1a1a] px-2.5 py-1 text-[#c8c8c8]">{t.matchFormat}</span>
            {t.visibility === "community" ? (
              <span className="rounded-full bg-[#1a1a1a] px-2.5 py-1 text-white">
                {t.communityName ?? "Community"} only
              </span>
            ) : null}
            <span className="rounded-full bg-[#1a1a1a] px-2.5 py-1 text-[#FF3038]">
              {t.status === "upcoming"
                ? "Upcoming"
                : t.status === "ongoing"
                  ? "● Ongoing"
                  : t.status === "cancelled"
                    ? "Cancelled"
                    : "Completed"}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t.title}</h1>
          {t.description ? <p className="text-sm text-[#c8c8c8]">{t.description}</p> : null}
          <div className="grid gap-2 text-xs text-[#8a8a8a] sm:grid-cols-2">
            <p className="flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden />
              Registration {formatDateTime(t.registrationOpensAt)} → {formatDateTime(t.registrationClosesAt)}
            </p>
            <p className="flex items-center gap-1.5">
              <Trophy className="h-3.5 w-3.5" aria-hidden /> Starts {formatDateTime(t.startsAt)}
            </p>
            <p className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" aria-hidden />
              {t.participantCount}/{t.maxParticipants}{" "}
              {t.competitionType === "team" ? "teams" : "players"} registered
              {t.pendingCount > 0 ? ` · ${t.pendingCount} pending` : ""}
            </p>
            <p>
              Organized by{" "}
              <Link href={`/u/${t.organizer.username}`} className="font-semibold text-white hover:underline">
                @{t.organizer.username}
              </Link>
            </p>
          </div>
          {t.status === "upcoming" || t.status === "ongoing" ? (
            <p className="text-sm font-semibold text-[#FF3038]">{registrationLabel(t)}</p>
          ) : t.status === "cancelled" ? (
            <p className="text-sm font-semibold text-[#8a8a8a]">
              This tournament was cancelled by the organizer.
            </p>
          ) : null}
          {t.championName ? (
            <p className="flex items-center gap-2 rounded-xl border border-[#FF3038]/40 bg-[#FF3038]/10 px-3 py-2.5 text-sm font-bold text-white">
              <Crown className="h-5 w-5 text-[#FF3038]" aria-hidden />
              Champion: {t.championName}
              {t.runnerUpName ? <span className="font-medium text-[#c8c8c8]">· Runner-up: {t.runnerUpName}</span> : null}
            </p>
          ) : null}
          {t.rules ? (
            <div className="rounded-xl bg-[#0e0e0e] p-3">
              <h2 className="text-xs font-bold uppercase tracking-wide text-[#8a8a8a]">Rules</h2>
              <p className="mt-1 whitespace-pre-wrap text-sm text-[#e8e8e8]">{t.rules}</p>
            </div>
          ) : null}

          {error ? (
            <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              {error}
            </p>
          ) : null}

          {/* Registration / organizer controls */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {!signedIn && t.registrationState === "open" ? (
              <Link href="/auth/sign-in" className={primaryBtn}>Sign in to register</Link>
            ) : null}
            {signedIn && !myEntry && t.registrationState === "open" && t.competitionType === "solo" ? (
              <button type="button" disabled={busy !== null} className={primaryBtn}
                onClick={() => void act("register", `/api/tournaments/${t.id}/register`, { action: "register" })}>
                {busy === "register" ? "Registering…" : t.requiresApproval ? "Apply to compete" : "Register now"}
              </button>
            ) : null}
            {myEntry && t.status === "upcoming" ? (
              <>
                <span className="rounded-full bg-[#1a1a1a] px-3 py-2 text-sm font-semibold text-white">
                  You&apos;re {myEntry.status === "pending" ? "pending approval" : "registered"}
                  {myEntry.teamName ? ` · ${myEntry.teamName}` : ""}
                </span>
                {myEntry.captainId === viewerId ? (
                  <button type="button" disabled={busy !== null} className={ghostBtn}
                    onClick={() => setConfirmAction("withdraw")}>
                    Withdraw
                  </button>
                ) : null}
              </>
            ) : null}
            {t.isOrganizer && t.status === "upcoming" ? (
              <>
                <button type="button" disabled={busy !== null || approved.length < 2} className={primaryBtn}
                  onClick={() => void act("start", `/api/tournaments/${t.id}/start`, {})}>
                  {busy === "start" ? "Generating bracket…" : `Generate bracket & start (${approved.length} approved)`}
                </button>
                <button type="button" disabled={busy !== null} className={ghostBtn}
                  onClick={() => setConfirmAction("cancel")}>
                  Cancel tournament
                </button>
              </>
            ) : null}
          </div>

          {t.isOrganizer && t.status === "upcoming" && approved.length < 2 ? (
            <p className="text-xs text-[#8a8a8a]">
              The bracket needs at least 2 approved participants before you can
              start — currently {approved.length} approved
              {pending.length > 0 ? ` and ${pending.length} pending approval` : ""}.
              {t.registrationState === "open"
                ? " Registration is still open; share the tournament to get more gamers in."
                : t.registrationState === "not_open"
                  ? " Registration has not opened yet."
                  : " Registration is closed."}
            </p>
          ) : null}

          {signedIn && !myEntry && t.registrationState === "open" && t.competitionType === "team" ? (
            <form
              className="space-y-2 rounded-xl bg-[#0e0e0e] p-3"
              onSubmit={(e) => {
                e.preventDefault();
                void act("register", `/api/tournaments/${t.id}/register`, {
                  action: "register",
                  teamName,
                  memberUsernames: teammates.split(/[\s,]+/).filter(Boolean),
                });
              }}
            >
              <p className="text-sm font-bold text-white">Register your team</p>
              <input className={`${inputClass} w-full`} value={teamName} required minLength={2} maxLength={48}
                onChange={(e) => setTeamName(e.target.value)} placeholder="Team name" />
              <input className={`${inputClass} w-full`} value={teammates} required
                onChange={(e) => setTeammates(e.target.value)}
                placeholder={`Teammate usernames (1–${t.teamSize - 1}), separated by spaces`} />
              <button type="submit" disabled={busy !== null} className={primaryBtn}>
                {busy === "register" ? "Registering…" : t.requiresApproval ? "Apply as a team" : "Register team"}
              </button>
            </form>
          ) : null}
        </div>
      </div>

      {/* Organizer: pending approvals */}
      {t.isOrganizer && pending.length > 0 ? (
        <section className="rounded-2xl border border-[#FF3038]/35 bg-[#121212] p-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-white">
            Pending registrations ({pending.length})
          </h2>
          <ul className="mt-3 space-y-2">
            {pending.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate text-white">
                  {e.displayName} <span className="text-[#8a8a8a]">@{e.captainUsername}</span>
                </span>
                <button type="button" disabled={busy !== null} className={primaryBtn}
                  onClick={() => void act(`approve-${e.id}`, `/api/tournaments/${t.id}/entries/${e.id}`, { decision: "approved" })}>
                  Approve
                </button>
                <button type="button" disabled={busy !== null} className={ghostBtn}
                  onClick={() => void act(`reject-${e.id}`, `/api/tournaments/${t.id}/entries/${e.id}`, { decision: "rejected" })}>
                  Reject
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Participants */}
      <section className="rounded-2xl border border-[#2a2a2a] bg-[#121212] p-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-white">
          Participants ({approved.length})
        </h2>
        {approved.length === 0 ? (
          <p className="mt-2 text-sm text-[#8a8a8a]">No approved participants yet.</p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {approved.map((e) => (
              <li key={e.id} className="rounded-xl bg-[#0e0e0e] px-3 py-2.5 text-sm">
                <span className="font-semibold text-white">
                  {e.seed ? `#${e.seed} ` : ""}{e.displayName}
                </span>
                <span className="block text-xs text-[#8a8a8a]">
                  {e.members.map((m) => `@${m.username}`).join(" · ") || `@${e.captainUsername}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Bracket */}
      {detail.matches.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#2a2a2a] bg-[#121212] p-4 text-center">
          <Trophy className="mx-auto h-7 w-7 text-[#FF3038]/70" aria-hidden />
          <h2 className="mt-2 text-sm font-bold uppercase tracking-wide text-white">Bracket</h2>
          <p className="mt-1 text-sm text-[#8a8a8a]">
            {t.status === "cancelled"
              ? "This tournament was cancelled before the bracket was generated."
              : t.status === "completed"
                ? "No bracket was generated for this tournament."
                : `The bracket will appear here once the organizer starts the tournament (needs at least 2 approved participants — currently ${approved.length}).`}
          </p>
        </section>
      ) : (
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <Trophy className="h-5 w-5 text-[#FF3038]" aria-hidden /> Bracket
          </h2>
          {rounds.map((round) => (
            <div key={round} className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#FF3038]">
                {detail.matches.find((m) => m.round === round)?.roundName}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {detail.matches
                  .filter((m) => m.round === round)
                  .map((m) => (
                    <MatchCard
                      key={m.id}
                      match={m}
                      tournamentId={t.id}
                      isOrganizer={t.isOrganizer}
                      viewerEntryId={detail.viewerEntryId}
                      busy={busy}
                      act={act}
                    />
                  ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Leaderboard */}
      {detail.leaderboard.length > 0 ? (
        <section className="rounded-2xl border border-[#2a2a2a] bg-[#121212] p-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-white">Leaderboard</h2>
          <ol className="mt-3 space-y-2">
            {detail.leaderboard.map((row, i) => (
              <li key={row.entryId} className="flex items-center gap-3 text-sm">
                <span className="w-6 font-bold text-[#FF3038]">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-white">
                  {row.displayName}
                  {row.placement === "champion" ? " 🏆" : row.placement === "runner_up" ? " 🥈" : ""}
                </span>
                <span className="text-xs text-[#8a8a8a]">{row.wins}W–{row.losses}L</span>
                <span className="font-bold text-white">{row.points} pts</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[11px] text-[#6a6a6a]">
            3 points per win · +5 champion · +2 runner-up
          </p>
        </section>
      ) : null}

      {confirmAction ? (
        <ConfirmModal
          title={
            confirmAction === "cancel"
              ? "Cancel this tournament?"
              : "Withdraw from this tournament?"
          }
          message={
            confirmAction === "cancel"
              ? "Registered gamers will be notified and this cannot be undone."
              : "Your spot will be freed for another gamer."
          }
          keepLabel={confirmAction === "cancel" ? "Keep tournament" : "Stay registered"}
          confirmLabel={confirmAction === "cancel" ? "Yes, cancel it" : "Yes, withdraw"}
          onDismiss={() => setConfirmAction(null)}
          onConfirm={() => {
            const action = confirmAction;
            setConfirmAction(null);
            if (action === "cancel") {
              void act("cancel", `/api/tournaments/${t.id}/cancel`, {});
            } else {
              void act("withdraw", `/api/tournaments/${t.id}/register`, { action: "withdraw" });
            }
          }}
        />
      ) : null}
    </div>
  );
}

function ConfirmModal({
  title,
  message,
  keepLabel,
  confirmLabel,
  onDismiss,
  onConfirm,
}: {
  title: string;
  message: string;
  keepLabel: string;
  confirmLabel: string;
  onDismiss: () => void;
  onConfirm: () => void;
}) {
  const keepRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    keepRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onDismiss();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
      onClick={onDismiss}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tournament-confirm-title"
        aria-describedby="tournament-confirm-message"
        className="w-full max-w-sm rounded-2xl border border-[#2a2a2a] bg-[#121212] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="tournament-confirm-title" className="text-lg font-bold text-white">
          {title}
        </h2>
        <p id="tournament-confirm-message" className="mt-2 text-sm text-[#c8c8c8]">
          {message}
        </p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={keepRef}
            type="button"
            className={ghostBtn}
            onClick={onDismiss}
          >
            {keepLabel}
          </button>
          <button type="button" className={primaryBtn} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function MatchCard({
  match,
  tournamentId,
  isOrganizer,
  viewerEntryId,
  busy,
  act,
}: {
  match: TournamentMatchView;
  tournamentId: string;
  isOrganizer: boolean;
  viewerEntryId: string | null;
  busy: string | null;
  act: (key: string, url: string, body: unknown) => Promise<void>;
}) {
  const [scoreOne, setScoreOne] = useState("");
  const [scoreTwo, setScoreTwo] = useState("");
  const [reason, setReason] = useState("");
  const [showDispute, setShowDispute] = useState(false);
  const [schedule, setSchedule] = useState("");

  const iPlay =
    viewerEntryId !== null &&
    (viewerEntryId === match.entryOneId || viewerEntryId === match.entryTwoId);
  const iSubmitted = viewerEntryId !== null && viewerEntryId === match.submittedByEntryId;
  const url = `/api/tournaments/${tournamentId}/matches/${match.id}`;
  const scores = { scoreOne: Number(scoreOne), scoreTwo: Number(scoreTwo) };

  const side = (name: string | null, entryId: string | null, score: number | null) => (
    <div className="flex items-center justify-between gap-2">
      <span className={`min-w-0 truncate text-sm ${
        match.winnerEntryId && match.winnerEntryId === entryId
          ? "font-bold text-white"
          : "text-[#e8e8e8]"
      }`}>
        {name ?? "TBD"}
        {match.winnerEntryId && match.winnerEntryId === entryId ? " ✓" : ""}
      </span>
      <span className="font-bold text-[#FF3038]">{score ?? "–"}</span>
    </div>
  );

  return (
    <article className="space-y-2.5 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-3.5">
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[#8a8a8a]">
        <span>Match {match.position}</span>
        <span className={match.status === "disputed" ? "text-red-300" : "text-[#FF3038]"}>
          {match.status.replaceAll("_", " ")}
        </span>
      </div>
      {side(match.entryOneName, match.entryOneId, match.scoreOne)}
      {side(match.entryTwoName, match.entryTwoId, match.scoreTwo)}
      {match.scheduledAt ? (
        <p className="text-[11px] text-[#8a8a8a]">{formatDateTime(match.scheduledAt)}</p>
      ) : null}
      {match.status === "bye" ? (
        <p className="text-[11px] text-[#8a8a8a]">Bye — advances automatically.</p>
      ) : null}
      {match.status === "disputed" && match.disputeReason ? (
        <p className="flex gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-2 text-xs text-red-200">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          Disputed: {match.disputeReason}
        </p>
      ) : null}

      {match.status === "ready" && iPlay ? (
        <form className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => { e.preventDefault(); void act(`submit-${match.id}`, url, { action: "submit", ...scores }); }}>
          <input aria-label="Score for first player" type="number" min={0} max={999} required
            className={`${inputClass} w-20`} value={scoreOne} onChange={(e) => setScoreOne(e.target.value)} placeholder="Score" />
          <span className="text-[#8a8a8a]">–</span>
          <input aria-label="Score for second player" type="number" min={0} max={999} required
            className={`${inputClass} w-20`} value={scoreTwo} onChange={(e) => setScoreTwo(e.target.value)} placeholder="Score" />
          <button type="submit" disabled={busy !== null} className={primaryBtn}>Submit result</button>
        </form>
      ) : null}

      {match.status === "awaiting_confirmation" && iPlay && !iSubmitted ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy !== null} className={primaryBtn}
              onClick={() => void act(`confirm-${match.id}`, url, { action: "confirm" })}>
              Confirm result
            </button>
            <button type="button" disabled={busy !== null} className={ghostBtn}
              onClick={() => setShowDispute((v) => !v)}>
              Dispute
            </button>
          </div>
          {showDispute ? (
            <form className="flex flex-wrap gap-2"
              onSubmit={(e) => { e.preventDefault(); void act(`dispute-${match.id}`, url, { action: "dispute", reason }); }}>
              <input className={`${inputClass} min-w-0 flex-1`} value={reason} required minLength={3}
                onChange={(e) => setReason(e.target.value)} placeholder="What is wrong with this result?" />
              <button type="submit" disabled={busy !== null} className={primaryBtn}>Send dispute</button>
            </form>
          ) : null}
        </div>
      ) : null}

      {match.status === "awaiting_confirmation" && iSubmitted ? (
        <p className="text-[11px] text-[#8a8a8a]">Waiting for your opponent to confirm.</p>
      ) : null}

      {isOrganizer && ["ready", "awaiting_confirmation", "disputed"].includes(match.status) ? (
        <form className="flex flex-wrap items-center gap-2 border-t border-[#2a2a2a] pt-2.5"
          onSubmit={(e) => { e.preventDefault(); void act(`verify-${match.id}`, url, { action: "verify", ...scores }); }}>
          <span className="w-full text-[11px] font-semibold uppercase tracking-wide text-[#8a8a8a]">
            Organizer verification
          </span>
          <input aria-label="Verified score for first player" type="number" min={0} max={999} required
            className={`${inputClass} w-20`} value={scoreOne} onChange={(e) => setScoreOne(e.target.value)} placeholder="Score" />
          <span className="text-[#8a8a8a]">–</span>
          <input aria-label="Verified score for second player" type="number" min={0} max={999} required
            className={`${inputClass} w-20`} value={scoreTwo} onChange={(e) => setScoreTwo(e.target.value)} placeholder="Score" />
          <button type="submit" disabled={busy !== null} className={ghostBtn}>Verify final score</button>
        </form>
      ) : null}

      {isOrganizer && !["completed", "bye"].includes(match.status) ? (
        <form className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void act(`schedule-${match.id}`, url, {
              action: "schedule",
              scheduledAt: schedule ? new Date(schedule).toISOString() : null,
            });
          }}>
          <input aria-label="Match date and time" type="datetime-local" className={inputClass}
            value={schedule} onChange={(e) => setSchedule(e.target.value)} />
          <button type="submit" disabled={busy !== null} className={ghostBtn}>Set match time</button>
        </form>
      ) : null}
    </article>
  );
}
