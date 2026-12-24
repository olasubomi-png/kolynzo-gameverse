"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Copy, Eye, Radio, RefreshCw, Square } from "lucide-react";
import {
  LIVE_GAME_CATEGORIES,
  type LiveStreamSummary,
  type StreamIngestDetails,
} from "@/lib/live-types";

type Props = {
  initialActiveStream: LiveStreamSummary | null;
  providerConfigured: boolean;
  setupRequired: boolean;
};

export function GoLiveClient({
  initialActiveStream,
  providerConfigured,
  setupRequired,
}: Props) {
  const router = useRouter();
  const [activeStream, setActiveStream] = useState(initialActiveStream);
  const [ingest, setIngest] = useState<StreamIngestDetails | null>(null);
  const [title, setTitle] = useState("");
  const [gameCategory, setGameCategory] = useState<string>(
    LIVE_GAME_CATEGORIES[0]
  );
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setError("Could not copy — select and copy the text manually.");
    }
  }

  async function startStream(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ title, gameCategory, description }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not start stream.");
        return;
      }
      setActiveStream(data.stream);
      setIngest(data.ingest);
      router.refresh();
    } catch {
      setError("Network error while starting stream.");
    } finally {
      setBusy(false);
    }
  }

  async function endStream() {
    if (!activeStream) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/live/${encodeURIComponent(activeStream.publicId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ action: "end" }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not end stream.");
        return;
      }
      setActiveStream(null);
      setIngest(null);
      router.refresh();
    } catch {
      setError("Network error while ending stream.");
    } finally {
      setBusy(false);
    }
  }

  async function rotateKey() {
    if (!activeStream) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/live/${encodeURIComponent(activeStream.publicId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ action: "rotate_key" }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not regenerate stream key.");
        return;
      }
      setIngest(data.ingest);
    } catch {
      setError("Network error while regenerating key.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-5 pb-4">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white">
          <Radio className="h-6 w-6 text-[#FF3038]" aria-hidden />
          Go Live
        </h1>
        <p className="mt-1 text-sm text-[#8a8a8a]">
          Create a livestream session for your gameplay.
        </p>
      </header>

      {setupRequired ? (
        <div className="rounded-2xl border border-[#2a2a2a] bg-[#121212] p-6 text-center">
          <p className="text-sm font-semibold text-white">
            Live streaming setup is almost ready
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#8a8a8a]">
            Database migration 010 still needs to be applied in Neon before
            streams can be created. Nothing is broadcasting yet.
          </p>
        </div>
      ) : activeStream ? (
        <section className="space-y-4 rounded-2xl border border-[#FF3038]/40 bg-[#121212] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-white">
                {activeStream.title}
              </p>
              <p className="mt-0.5 text-xs text-[#8a8a8a]">
                {activeStream.gameCategory} · started{" "}
                {new Date(activeStream.startedAt).toLocaleTimeString()}
              </p>
            </div>
            {providerConfigured ? (
              <span className="shrink-0 rounded bg-[#FF3038] px-2 py-0.5 text-[11px] font-bold uppercase text-white">
                Live
              </span>
            ) : (
              <span className="shrink-0 rounded bg-[#2a2a2a] px-2 py-0.5 text-[11px] font-bold uppercase text-[#c8c8c8]">
                Not broadcasting
              </span>
            )}
          </div>

          {!providerConfigured ? (
            <p className="rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-xs leading-relaxed text-[#c8c8c8]">
              Your session is created, but the streaming provider is not
              configured yet, so no video is broadcasting. Your followers
              have been notified and live chat is open. Configure the
              provider (see docs/streaming.md in the repository), then point
              OBS or the future Android companion app at your ingest details
              below.
            </p>
          ) : (
            <p className="text-xs leading-relaxed text-[#8a8a8a]">
              Point OBS or your encoder at the ingest details below to start
              sending video. Keep your stream key private — anyone with it
              can broadcast to your stream.
            </p>
          )}

          {ingest ? (
            <div className="space-y-3">
              {ingest.ingestServerUrl ? (
                <IngestField
                  label="Ingest server (OBS: Server)"
                  value={ingest.ingestServerUrl}
                  copied={copied === "server"}
                  onCopy={() => void copy("server", ingest.ingestServerUrl!)}
                />
              ) : null}
              <IngestField
                label="Stream key (OBS: Stream Key) — shown once, keep private"
                value={ingest.streamKey}
                copied={copied === "key"}
                onCopy={() => void copy("key", ingest.streamKey)}
              />
            </div>
          ) : (
            <p className="text-xs text-[#8a8a8a]">
              Your stream key is only shown once for security. Regenerate it
              below if you need a new one — the old key stops working
              immediately.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Link
              href={`/live/${encodeURIComponent(activeStream.publicId)}`}
              className="flex items-center gap-1.5 rounded-full border border-[#2a2a2a] px-4 py-2 text-sm font-semibold text-white transition hover:border-[#FF3038]/50"
            >
              <Eye className="h-4 w-4" aria-hidden /> View stream
            </Link>
            <button
              type="button"
              disabled={busy}
              onClick={() => void rotateKey()}
              className="flex items-center gap-1.5 rounded-full border border-[#2a2a2a] px-4 py-2 text-sm font-semibold text-white transition hover:border-[#FF3038]/50 disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" aria-hidden /> Regenerate key
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void endStream()}
              className="flex items-center gap-1.5 rounded-full bg-[#FF3038] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#c41e26] disabled:opacity-50"
            >
              <Square className="h-4 w-4" aria-hidden /> End stream
            </button>
          </div>
        </section>
      ) : (
        <form
          onSubmit={startStream}
          className="space-y-4 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-5"
        >
          <div>
            <label htmlFor="stream-title" className="text-xs font-semibold uppercase tracking-wide text-[#8a8a8a]">
              Stream title
            </label>
            <input
              id="stream-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              required
              placeholder="Ranked grind — road to Diamond"
              className="mt-1.5 w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2.5 text-sm text-white outline-none placeholder:text-[#6a6a6a] focus:border-[#FF3038]/60"
            />
          </div>
          <div>
            <label htmlFor="stream-game" className="text-xs font-semibold uppercase tracking-wide text-[#8a8a8a]">
              Game category
            </label>
            <select
              id="stream-game"
              value={gameCategory}
              onChange={(e) => setGameCategory(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2.5 text-sm text-white outline-none focus:border-[#FF3038]/60"
            >
              {LIVE_GAME_CATEGORIES.map((game) => (
                <option key={game} value={game}>
                  {game}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="stream-description" className="text-xs font-semibold uppercase tracking-wide text-[#8a8a8a]">
              Description (optional)
            </label>
            <textarea
              id="stream-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="What are you playing today?"
              className="mt-1.5 w-full resize-none rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2.5 text-sm text-white outline-none placeholder:text-[#6a6a6a] focus:border-[#FF3038]/60"
            />
          </div>
          {!providerConfigured ? (
            <p className="rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-xs leading-relaxed text-[#c8c8c8]">
              Heads up: the streaming provider is not configured yet. You can
              create the session and open live chat, but no video will
              broadcast until the provider is set up.
            </p>
          ) : null}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-[#FF3038] py-3 text-sm font-bold text-white shadow-[0_0_16px_rgba(255,48,56,0.45)] transition hover:bg-[#c41e26] disabled:opacity-50"
          >
            {busy ? "Starting…" : "● Go Live"}
          </button>
          <p className="text-xs leading-relaxed text-[#6a6a6a]">
            Broadcasting phone gameplay needs OBS/an encoder or the future
            Android companion app — a mobile browser cannot capture other
            apps&apos; gameplay in the background.
          </p>
        </form>
      )}

      {error ? (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function IngestField({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a8a8a]">
        {label}
      </p>
      <div className="mt-1 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-xs text-[#e8e8e8]">
          {value}
        </code>
        <button
          type="button"
          onClick={onCopy}
          className="flex shrink-0 items-center gap-1 rounded-lg border border-[#2a2a2a] px-3 py-2 text-xs font-semibold text-white transition hover:border-[#FF3038]/50"
        >
          <Copy className="h-3.5 w-3.5" aria-hidden />
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
