"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { upload } from "@vercel/blob/client";
import { HEVC_UPLOAD_ERROR, probeVideoCodec } from "@/lib/video-codec";

const GAMES = [
  "Free Fire",
  "PUBG Mobile",
  "Call of Duty Mobile",
  "Fortnite",
  "Minecraft",
  "Valorant",
  "GTA V",
  "Other",
];

const MAX_BYTES = 40 * 1024 * 1024;

function resolveContentType(file: File): string | null {
  if (file.type && file.type.startsWith("video/")) return file.type;
  const name = file.name.toLowerCase();
  if (name.endsWith(".mp4")) return "video/mp4";
  if (name.endsWith(".webm")) return "video/webm";
  if (name.endsWith(".mov") || name.endsWith(".qt")) return "video/quicktime";
  return null;
}

function formatCaughtError(err: unknown, stage: string): string {
  if (err instanceof TypeError && /fetch/i.test(err.message)) {
    return `${stage}: network error (Failed to fetch). Check you are signed in, online, and that the app can reach /api/videos/blob. If this persists, the auth proxy may be blocking the request — try refresh and sign in again.`;
  }
  if (err instanceof Error && err.message) {
    // Surface SDK messages; prefix if no stage already present
    if (/stage:/i.test(err.message)) return err.message;
    return `${stage}: ${err.message}`;
  }
  return `${stage}: unexpected error. Please retry.`;
}

type Props = {
  creatorId: string;
  creatorUsername: string;
};

export function CreateVideoForm({ creatorId, creatorUsername }: Props) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [gameTitle, setGameTitle] = useState("Free Fire");
  const [progress, setProgress] = useState<string | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [codecBlocked, setCodecBlocked] = useState(false);

  async function checkCodec(selected: File | null) {
    setCodecBlocked(false);
    if (!selected) return;
    const probe = await probeVideoCodec(selected);
    if (probe.kind === "hevc") {
      setCodecBlocked(true);
      setError(HEVC_UPLOAD_ERROR);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Choose a video file first.");
      return;
    }

    const contentType = resolveContentType(file);
    if (!contentType) {
      setError("Only MP4, WebM, or MOV videos are allowed.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Video must be 40MB or smaller. Compress the clip and try again.");
      return;
    }
    if (file.size < 1024) {
      setError("File is too small to be a valid video.");
      return;
    }

    // Block HEVC/H.265: it renders black in Chrome/Android browsers.
    // Unknown codecs are allowed through (never false-block).
    const probe = await probeVideoCodec(file);
    if (probe.kind === "hevc") {
      setCodecBlocked(true);
      setError(HEVC_UPLOAD_ERROR);
      return;
    }

    setBusy(true);
    setError(null);
    setPercent(0);
    setProgress("Requesting upload authorization…");

    try {
      const ext =
        contentType === "video/webm"
          ? "webm"
          : contentType === "video/quicktime"
            ? "mov"
            : "mp4";
      const pathname = `kolynzo/videos/${creatorId}/${Date.now()}.${ext}`;

      // Absolute URL is more reliable on mobile WebViews / production.
      const handleUploadUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/api/videos/blob`
          : "/api/videos/blob";

      let blob;
      try {
        blob = await upload(pathname, file, {
          access: "public",
          handleUploadUrl,
          contentType,
          // Multipart helps mid-size mobile uploads
          multipart: file.size > 4 * 1024 * 1024,
          onUploadProgress: ({ percentage }) => {
            const p = Math.round(percentage);
            setPercent(p);
            setProgress(`Blob transfer… ${p}%`);
          },
        });
      } catch (err) {
        setError(formatCaughtError(err, "Blob transfer"));
        setProgress(null);
        setPercent(null);
        return;
      }

      if (!blob?.url) {
        setError("Blob transfer: upload finished without a URL.");
        setProgress(null);
        return;
      }

      setProgress("Publishing to feed…");
      setPercent(null);

      let pub: Response;
      try {
        pub = await fetch("/api/videos/publish", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            videoUrl: blob.url,
            caption,
            gameTitle,
            mimeType: contentType,
            byteSize: file.size,
          }),
        });
      } catch (err) {
        setError(formatCaughtError(err, "Publish"));
        setProgress(null);
        return;
      }

      let data: { error?: string; id?: string } = {};
      try {
        data = await pub.json();
      } catch {
        setError(
          `Publish: server returned ${pub.status} without JSON. You may need to sign in again.`
        );
        setProgress(null);
        return;
      }

      if (!pub.ok) {
        setError(
          data.error
            ? `Publish: ${data.error}`
            : `Publish: failed (${pub.status}).`
        );
        setProgress(null);
        return;
      }

      setProgress("Published");
      router.push("/feed");
      router.refresh();
    } catch (err) {
      setError(formatCaughtError(err, "Upload"));
      setProgress(null);
      setPercent(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5 pb-24">
      <header className="text-center">
        <h1 className="text-2xl font-bold text-white">Create clip</h1>
        <p className="mt-1 text-sm text-[#8a8a8a]">
          Uploads go from your device straight to Vercel Blob (max 40MB). Video
          bytes do not pass through our API. Publishing as @{creatorUsername}.
        </p>
      </header>

      <form
        onSubmit={(e) => void onSubmit(e)}
        className="space-y-4 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-5"
      >
        {error ? (
          <div className="space-y-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            <p>{error}</p>
            <button
              type="button"
              className="text-xs font-semibold underline"
              onClick={() => setError(null)}
            >
              Dismiss and retry
            </button>
          </div>
        ) : null}

        {progress ? (
          <div className="space-y-1">
            <p className="text-sm text-[#c8c8c8]">{progress}</p>
            {percent != null ? (
              <div className="h-1.5 overflow-hidden rounded-full bg-[#1a1a1a]">
                <div
                  className="h-full bg-[#FF3038] transition-all"
                  style={{ width: `${percent}%` }}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#c8c8c8]">Video file</span>
          <input
            type="file"
            accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
            disabled={busy}
            onChange={(e) => {
              const selected = e.target.files?.[0] || null;
              setFile(selected);
              setError(null);
              void checkCodec(selected);
            }}
            className="block w-full text-sm text-[#8a8a8a]"
          />
          {file ? (
            <p className="mt-1 text-xs text-[#8a8a8a]">
              {(file.size / (1024 * 1024)).toFixed(1)} MB ·{" "}
              {resolveContentType(file) || file.type || "video"}
            </p>
          ) : null}
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#c8c8c8]">Caption</span>
          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={300}
            rows={3}
            disabled={busy}
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-white outline-none focus:border-[#FF3038]/60"
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#c8c8c8]">Game</span>
          <select
            value={gameTitle}
            onChange={(e) => setGameTitle(e.target.value)}
            disabled={busy}
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-white outline-none"
          >
            {GAMES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>

        <button
          type="submit"
          disabled={busy || codecBlocked}
          className="w-full rounded-full bg-[#FF3038] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "Working…" : "Upload & publish"}
        </button>
      </form>

      <p className="text-center text-sm text-[#8a8a8a]">
        <Link href="/feed" className="text-[#FF3038]">
          Open feed
        </Link>
      </p>
    </div>
  );
}
