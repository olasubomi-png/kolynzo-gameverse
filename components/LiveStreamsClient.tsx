"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Eye, Radio } from "lucide-react";
import { DmAvatar } from "@/components/DmAvatar";
import type { LiveStreamSummary } from "@/lib/live-types";

type Props = {
  initialStreams: LiveStreamSummary[];
  initialProviderConfigured: boolean;
  setupRequired: boolean;
  signedIn: boolean;
};

export function LiveStreamsClient({
  initialStreams,
  initialProviderConfigured,
  setupRequired: initialSetupRequired,
  signedIn,
}: Props) {
  const [streams, setStreams] = useState(initialStreams);
  const [providerConfigured, setProviderConfigured] = useState(
    initialProviderConfigured
  );
  const [setupRequired, setSetupRequired] = useState(initialSetupRequired);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const res = await fetch("/api/live", { credentials: "same-origin" });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok) {
          setStreams(data.streams ?? []);
          setProviderConfigured(Boolean(data.providerConfigured));
          setSetupRequired(false);
          setError(null);
        } else if (data.code === "migration_required") {
          setSetupRequired(true);
        } else {
          setError(data.error || "Could not refresh live streams.");
        }
      } catch {
        if (!cancelled) setError("Network error while refreshing streams.");
      }
    }
    const id = setInterval(() => void poll(), 10_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="space-y-5 pb-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white">
            <Radio className="h-6 w-6 text-[#FF3038]" aria-hidden />
            Live Streams
          </h1>
          <p className="mt-1 text-sm text-[#8a8a8a]">
            Watch gamers live, or start your own broadcast.
          </p>
        </div>
        <Link
          href={signedIn ? "/live/go" : "/auth/sign-in"}
          className="rounded-full bg-[#FF3038] px-5 py-2.5 text-sm font-bold text-white shadow-[0_0_16px_rgba(255,48,56,0.45)] transition hover:bg-[#c41e26]"
        >
          ● Go Live
        </Link>
      </header>

      {setupRequired ? (
        <div className="rounded-2xl border border-[#2a2a2a] bg-[#121212] p-6 text-center">
          <Radio className="mx-auto h-8 w-8 text-[#FF3038]/70" aria-hidden />
          <p className="mt-3 text-sm font-semibold text-white">
            Live streaming setup is almost ready
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#8a8a8a]">
            The streaming foundation is built, but the database migration
            (010) still needs to be applied before streams can be created.
            Nothing is broadcasting yet.
          </p>
        </div>
      ) : streams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#2a2a2a] bg-[#121212] px-4 py-16 text-center">
          <Radio className="mx-auto h-8 w-8 text-[#FF3038]/70" aria-hidden />
          <p className="mt-3 text-sm font-semibold text-white">
            No one is live right now
          </p>
          <p className="mt-1 text-xs text-[#8a8a8a]">
            Be the first — tap Go Live and start streaming your gameplay.
          </p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {streams.map((stream) => (
            <li key={stream.id}>
              <Link
                href={`/live/${encodeURIComponent(stream.publicId)}`}
                className="block rounded-2xl border border-[#2a2a2a] bg-[#121212] p-4 transition hover:border-[#FF3038]/50"
              >
                <div className="flex items-start gap-3">
                  <DmAvatar
                    displayName={stream.creator.displayName}
                    avatarUrl={stream.creator.avatarUrl}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">
                      {stream.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#8a8a8a]">
                      @{stream.creator.username} · {stream.gameCategory}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      {providerConfigured ? (
                        <span className="rounded bg-[#FF3038] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          Live
                        </span>
                      ) : (
                        <span className="rounded bg-[#2a2a2a] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#c8c8c8]">
                          Not broadcasting
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-xs text-[#8a8a8a]">
                        <Eye className="h-3.5 w-3.5" aria-hidden />
                        {stream.viewerCount}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      {!setupRequired && !providerConfigured ? (
        <p className="text-xs leading-relaxed text-[#6a6a6a]">
          Note: the streaming provider is not configured yet, so sessions can
          be created but no video is broadcasting. See the streaming setup
          guide in the repository docs.
        </p>
      ) : null}
    </div>
  );
}
