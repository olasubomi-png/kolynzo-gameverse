"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Trophy } from "lucide-react";
import { MATCH_FORMATS, TOURNAMENT_GAMES } from "@/lib/tournament-types";

type CommunityOption = { id: string; name: string; slug: string };

function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const inputClass =
  "w-full rounded-xl border border-[#2a2a2a] bg-[#121212] px-3 py-2.5 text-sm text-white outline-none placeholder:text-[#6a6a6a] focus:border-[#FF3038]/60";
const labelClass = "block text-xs font-semibold uppercase tracking-wide text-[#8a8a8a]";

export function CreateTournamentForm() {
  const router = useRouter();
  const now = new Date();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [gameCategory, setGameCategory] = useState<string>(TOURNAMENT_GAMES[0]);
  const [competitionType, setCompetitionType] = useState<"solo" | "team">("solo");
  const [teamSize, setTeamSize] = useState(4);
  const [maxParticipants, setMaxParticipants] = useState(16);
  const [opensAt, setOpensAt] = useState(toLocalInput(now));
  const [closesAt, setClosesAt] = useState(
    toLocalInput(new Date(now.getTime() + 3 * 24 * 3600 * 1000))
  );
  const [startsAt, setStartsAt] = useState(
    toLocalInput(new Date(now.getTime() + 4 * 24 * 3600 * 1000))
  );
  const [coverUrl, setCoverUrl] = useState("");
  const [visibility, setVisibility] = useState<"public" | "community">("public");
  const [communityId, setCommunityId] = useState("");
  const [communities, setCommunities] = useState<CommunityOption[]>([]);
  const [rules, setRules] = useState("");
  const [matchFormat, setMatchFormat] = useState<string>(MATCH_FORMATS[0]);
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    fetch("/api/communities", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setCommunities(data?.items ?? []))
      .catch(() => setCommunities([]));
  }, []);

  async function uploadCover(file: File) {
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("kind", "cover");
      const res = await fetch("/api/upload", {
        method: "POST",
        credentials: "same-origin",
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Cover upload failed");
      setCoverUrl(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cover upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          title,
          description,
          gameCategory,
          competitionType,
          teamSize,
          maxParticipants,
          registrationOpensAt: new Date(opensAt).toISOString(),
          registrationClosesAt: new Date(closesAt).toISOString(),
          startsAt: new Date(startsAt).toISOString(),
          coverUrl: coverUrl || null,
          visibility,
          communityId: visibility === "community" ? communityId : null,
          rules,
          matchFormat,
          requiresApproval,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not create tournament");
      router.push(`/tournaments/${data.tournament.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create tournament");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-5 pb-24">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
          <Trophy className="h-6 w-6 text-[#FF3038]" aria-hidden /> Create tournament
        </h1>
        <p className="mt-1 text-sm text-[#8a8a8a]">
          Free entry, single elimination. You organize it; KOLYNZO runs the bracket.
        </p>
      </header>

      {error ? (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      <div className="space-y-4 rounded-2xl border border-[#2a2a2a] bg-[#0e0e0e] p-4">
        <div>
          <label className={labelClass} htmlFor="t-title">Title</label>
          <input id="t-title" className={`${inputClass} mt-1`} value={title}
            onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={120}
            placeholder="e.g. Friday Night Free Fire Cup" />
        </div>
        <div>
          <label className={labelClass} htmlFor="t-desc">Description</label>
          <textarea id="t-desc" className={`${inputClass} mt-1`} rows={3} value={description}
            onChange={(e) => setDescription(e.target.value)} maxLength={2000}
            placeholder="What is this tournament about?" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="t-game">Game</label>
            <select id="t-game" className={`${inputClass} mt-1`} value={gameCategory}
              onChange={(e) => setGameCategory(e.target.value)}>
              {TOURNAMENT_GAMES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="t-format">Match format</label>
            <select id="t-format" className={`${inputClass} mt-1`} value={matchFormat}
              onChange={(e) => setMatchFormat(e.target.value)}>
              {MATCH_FORMATS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="t-type">Competition</label>
            <select id="t-type" className={`${inputClass} mt-1`} value={competitionType}
              onChange={(e) => setCompetitionType(e.target.value as "solo" | "team")}>
              <option value="solo">Solo</option>
              <option value="team">Team</option>
            </select>
          </div>
          {competitionType === "team" ? (
            <div>
              <label className={labelClass} htmlFor="t-teamsize">Team size (players)</label>
              <input id="t-teamsize" type="number" min={2} max={5} className={`${inputClass} mt-1`}
                value={teamSize} onChange={(e) => setTeamSize(Number(e.target.value))} />
            </div>
          ) : null}
          <div>
            <label className={labelClass} htmlFor="t-max">
              Max {competitionType === "team" ? "teams" : "participants"}
            </label>
            <input id="t-max" type="number" min={2} max={256} className={`${inputClass} mt-1`}
              value={maxParticipants} onChange={(e) => setMaxParticipants(Number(e.target.value))} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 rounded-2xl border border-[#2a2a2a] bg-[#0e0e0e] p-4 sm:grid-cols-3">
        <div>
          <label className={labelClass} htmlFor="t-opens">Registration opens</label>
          <input id="t-opens" type="datetime-local" className={`${inputClass} mt-1`}
            value={opensAt} onChange={(e) => setOpensAt(e.target.value)} required />
        </div>
        <div>
          <label className={labelClass} htmlFor="t-closes">Registration closes</label>
          <input id="t-closes" type="datetime-local" className={`${inputClass} mt-1`}
            value={closesAt} onChange={(e) => setClosesAt(e.target.value)} required />
        </div>
        <div>
          <label className={labelClass} htmlFor="t-starts">Tournament starts</label>
          <input id="t-starts" type="datetime-local" className={`${inputClass} mt-1`}
            value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-[#2a2a2a] bg-[#0e0e0e] p-4">
        <div>
          <span className={labelClass}>Cover image (optional)</span>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#2a2a2a] bg-[#121212] px-4 py-2 text-sm font-semibold text-white hover:border-[#FF3038]/50">
              <ImagePlus className="h-4 w-4 text-[#FF3038]" aria-hidden />
              {uploading ? "Uploading…" : "Upload cover"}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadCover(file);
                }} />
            </label>
            {coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={coverUrl} alt="" className="h-12 w-20 rounded-lg object-cover" />
            ) : (
              <span className="text-xs text-[#8a8a8a]">Or paste an HTTPS image URL below. No cover? We use branded artwork.</span>
            )}
          </div>
          <input className={`${inputClass} mt-2`} value={coverUrl}
            onChange={(e) => setCoverUrl(e.target.value)} placeholder="https://…" inputMode="url" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="t-vis">Visibility</label>
            <select id="t-vis" className={`${inputClass} mt-1`} value={visibility}
              onChange={(e) => setVisibility(e.target.value as "public" | "community")}>
              <option value="public">Public — everyone</option>
              <option value="community">Community-only</option>
            </select>
          </div>
          {visibility === "community" ? (
            <div>
              <label className={labelClass} htmlFor="t-community">Community</label>
              <select id="t-community" className={`${inputClass} mt-1`} value={communityId}
                onChange={(e) => setCommunityId(e.target.value)} required>
                <option value="">Select a community you belong to…</option>
                {communities.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        <div>
          <label className={labelClass} htmlFor="t-rules">Registration rules</label>
          <textarea id="t-rules" className={`${inputClass} mt-1`} rows={4} value={rules}
            onChange={(e) => setRules(e.target.value)} maxLength={4000}
            placeholder="Eligibility, check-in, fair-play rules…" />
        </div>

        <label className="flex items-start gap-3 text-sm text-[#e8e8e8]">
          <input type="checkbox" checked={requiresApproval}
            onChange={(e) => setRequiresApproval(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#FF3038]" />
          <span>
            Require my approval for registrations
            <span className="block text-xs text-[#8a8a8a]">
              Entries stay pending until you approve or reject them.
            </span>
          </span>
        </label>
      </div>

      <button type="submit" disabled={busy || uploading}
        className="w-full rounded-full bg-[#FF3038] px-4 py-3 text-sm font-bold text-white shadow-[0_0_16px_rgba(255,48,56,0.4)] transition hover:bg-[#c41e26] disabled:opacity-50">
        {busy ? "Creating…" : "Create tournament"}
      </button>
    </form>
  );
}
