"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Search, Trophy, Users } from "lucide-react";
import {
  TOURNAMENT_GAMES,
  type GlobalLeaderboardRow,
  type TournamentHistoryRow,
  type TournamentSummary,
} from "@/lib/tournament-types";

type Tab = "upcoming" | "ongoing" | "completed";

const TABS: { id: Tab; label: string }[] = [
  { id: "upcoming", label: "Upcoming" },
  { id: "ongoing", label: "Ongoing" },
  { id: "completed", label: "Completed" },
];

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function registrationLabel(t: TournamentSummary): string {
  if (t.status === "cancelled") return "Cancelled";
  switch (t.registrationState) {
    case "open":
      return t.requiresApproval ? "Registration open · approval required" : "Registration open";
    case "not_open":
      return `Registration opens ${formatDateTime(t.registrationOpensAt)}`;
    case "closed":
      return "Registration closed";
    case "full":
      return "Tournament full";
    case "started":
      return "In progress";
    case "completed":
      return t.championName ? `Champion: ${t.championName}` : "Completed";
  }
}

export function TournamentCover({ t, tall = false }: { t: TournamentSummary; tall?: boolean }) {
  if (t.coverUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={t.coverUrl}
        alt=""
        className={`${tall ? "h-44" : "h-32"} w-full object-cover`}
      />
    );
  }
  return (
    <div
      className={`${tall ? "h-44" : "h-32"} flex w-full items-center justify-center bg-gradient-to-br from-[#2a0a0c] via-[#161616] to-[#090909]`}
    >
      <Trophy className="h-10 w-10 text-[#FF3038]/80" aria-hidden />
    </div>
  );
}

export function TournamentsClient({
  initialTournaments,
  initialHistory,
  signedIn,
  setupRequired,
}: {
  initialTournaments: TournamentSummary[];
  initialHistory: TournamentHistoryRow[];
  signedIn: boolean;
  setupRequired: boolean;
}) {
  const [tab, setTab] = useState<Tab>("upcoming");
  const [query, setQuery] = useState("");
  const [game, setGame] = useState("");
  const [items, setItems] = useState(initialTournaments);
  const [leaderboard, setLeaderboard] = useState<GlobalLeaderboardRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (setupRequired) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ status: tab });
        if (query.trim()) params.set("q", query.trim());
        if (game) params.set("game", game);
        const res = await fetch(`/api/tournaments?${params}`, {
          credentials: "same-origin",
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Failed to load tournaments");
        setItems(data.tournaments ?? []);
        setError(null);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError(err instanceof Error ? err.message : "Failed to load tournaments");
        }
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [tab, query, game, setupRequired]);

  useEffect(() => {
    if (setupRequired) return;
    fetch("/api/tournaments/leaderboard", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setLeaderboard(data?.leaderboard ?? []))
      .catch(() => setLeaderboard([]));
  }, [setupRequired]);

  const visible = useMemo(
    () => items.filter((t) => t.status === tab),
    [items, tab]
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-24">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white">
            <Trophy className="h-6 w-6 text-[#FF3038]" aria-hidden /> Tournaments
          </h1>
          <p className="mt-1 text-sm text-[#8a8a8a]">
            Free-entry gaming events. Register, battle through the bracket, lift the trophy.
          </p>
        </div>
        {signedIn ? (
          <Link
            href="/tournaments/new"
            className="rounded-full bg-[#FF3038] px-4 py-2.5 text-sm font-bold text-white shadow-[0_0_16px_rgba(255,48,56,0.4)] transition hover:bg-[#c41e26]"
          >
            Create tournament
          </Link>
        ) : (
          <Link
            href="/auth/sign-in"
            className="rounded-full border border-[#2a2a2a] px-4 py-2.5 text-sm font-semibold text-white"
          >
            Sign in to compete
          </Link>
        )}
      </header>

      {setupRequired ? (
        <div className="rounded-2xl border border-[#FF3038]/40 bg-[#121212] p-6 text-center">
          <Trophy className="mx-auto h-8 w-8 text-[#FF3038]/70" aria-hidden />
          <p className="mt-3 text-sm font-semibold text-white">Tournaments are almost here</p>
          <p className="mt-1 text-xs text-[#8a8a8a]">
            The tournament system is built and waiting on a database update
            (migration 011). Check back soon.
          </p>
        </div>
      ) : (
        <>
          <div className="flex gap-2" role="tablist" aria-label="Tournament status">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                  tab === t.id
                    ? "bg-[#FF3038] text-white"
                    : "border border-[#2a2a2a] bg-[#121212] text-[#c8c8c8] hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="flex flex-1 items-center gap-2 rounded-xl border border-[#2a2a2a] bg-[#121212] px-3 py-2.5">
              <Search className="h-4 w-4 text-[#8a8a8a]" aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tournaments…"
                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-[#6a6a6a]"
              />
            </label>
            <select
              value={game}
              onChange={(e) => setGame(e.target.value)}
              className="rounded-xl border border-[#2a2a2a] bg-[#121212] px-3 py-2.5 text-sm text-white outline-none"
              aria-label="Filter by game"
            >
              <option value="">All games</option>
              {TOURNAMENT_GAMES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          {error ? (
            <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              {error}
            </p>
          ) : null}

          {visible.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#2a2a2a] bg-[#121212] px-4 py-14 text-center">
              <Trophy className="mx-auto h-8 w-8 text-[#FF3038]/70" aria-hidden />
              <p className="mt-3 text-sm font-semibold text-white">
                {loading
                  ? "Loading…"
                  : query.trim() || game
                    ? "No tournaments match your filters"
                    : `No ${tab} tournaments yet`}
              </p>
              <p className="mt-1 text-xs text-[#8a8a8a]">
                {query.trim() || game
                  ? "Try a different search or game."
                  : tab === "upcoming"
                    ? "Be the first to host one for the community."
                    : "Check the other tabs for action."}
              </p>
              {query.trim() || game ? (
                <button
                  type="button"
                  onClick={() => { setQuery(""); setGame(""); }}
                  className="mt-4 rounded-full border border-[#2a2a2a] px-4 py-2 text-sm font-semibold text-white hover:border-[#FF3038]/50"
                >
                  Clear filters
                </button>
              ) : null}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {visible.map((t) => (
                <Link
                  key={t.id}
                  href={`/tournaments/${t.id}`}
                  className="overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#121212] transition hover:border-[#FF3038]/50"
                >
                  <div className="relative">
                    <TournamentCover t={t} />
                    <span className="absolute left-3 top-3 rounded-full bg-[#090909]/85 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#FF3038]">
                      {t.gameCategory}
                    </span>
                    {t.visibility === "community" ? (
                      <span className="absolute right-3 top-3 rounded-full bg-[#090909]/85 px-2.5 py-1 text-[11px] font-semibold text-white">
                        {t.communityName ?? "Community"}
                      </span>
                    ) : null}
                    {t.viewerEntryStatus ? (
                      <span className="absolute bottom-3 left-3 rounded-full bg-[#FF3038] px-2.5 py-1 text-[11px] font-bold text-white">
                        ✓ You&apos;re {t.viewerEntryStatus === "pending" ? "pending approval" : "registered"}
                      </span>
                    ) : t.isOrganizer ? (
                      <span className="absolute bottom-3 left-3 rounded-full bg-[#090909]/85 px-2.5 py-1 text-[11px] font-semibold text-white">
                        You organize this
                      </span>
                    ) : null}
                  </div>
                  <div className="space-y-2 p-4">
                    <h2 className="line-clamp-2 font-bold text-white">{t.title}</h2>
                    <p className="flex items-center gap-1.5 text-xs text-[#8a8a8a]">
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                      Starts {formatDateTime(t.startsAt)}
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-[#8a8a8a]">
                      <Users className="h-3.5 w-3.5" aria-hidden />
                      {t.participantCount}/{t.maxParticipants}{" "}
                      {t.competitionType === "team" ? `teams · ${t.teamSize}v${t.teamSize}` : "players · Solo"}
                      {" · "}
                      {t.matchFormat}
                    </p>
                    <p className="text-xs font-semibold text-[#FF3038]">
                      {registrationLabel(t)}
                      {t.viewerEntryStatus ? ` · You're ${t.viewerEntryStatus}` : ""}
                    </p>
                    <p className="text-[11px] text-[#6a6a6a]">
                      Organized by @{t.organizer.username}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}

          {leaderboard.length > 0 ? (
            <section className="rounded-2xl border border-[#2a2a2a] bg-[#121212] p-4">
              <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                Top competitors
              </h2>
              <ol className="mt-3 space-y-2">
                {leaderboard.slice(0, 10).map((row, i) => (
                  <li key={row.profileId} className="flex items-center gap-3 text-sm">
                    <span className="w-6 font-bold text-[#FF3038]">{i + 1}</span>
                    <Link href={`/u/${row.username}`} className="min-w-0 flex-1 truncate text-white hover:underline">
                      {row.displayName} <span className="text-[#8a8a8a]">@{row.username}</span>
                    </Link>
                    <span className="text-xs text-[#8a8a8a]">
                      {row.wins}W–{row.losses}L · {row.titles} title{row.titles === 1 ? "" : "s"}
                    </span>
                    <span className="font-bold text-white">{row.points} pts</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {signedIn && initialHistory.length > 0 ? (
            <section className="rounded-2xl border border-[#2a2a2a] bg-[#121212] p-4">
              <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                Your tournament history
              </h2>
              <ul className="mt-3 space-y-2">
                {initialHistory.map((h) => (
                  <li key={h.tournamentId}>
                    <Link
                      href={`/tournaments/${h.tournamentId}`}
                      className="flex items-center justify-between gap-3 text-sm text-[#e8e8e8] hover:text-white"
                    >
                      <span className="min-w-0 truncate">
                        {h.title}{" "}
                        <span className="text-[#8a8a8a]">
                          · {h.gameCategory} ·{" "}
                          {h.isOrganizer && h.isParticipant
                            ? "Organizer + participant"
                            : h.isOrganizer
                              ? "Organizer"
                              : "Participant"}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-[#FF3038]">
                        {h.placement === "champion"
                          ? "🏆 Champion"
                          : h.placement === "runner_up"
                            ? "Runner-up"
                            : h.status}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
