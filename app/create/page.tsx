"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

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

export default function CreatePage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [gameTitle, setGameTitle] = useState("Free Fire");
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Choose a video file first.");
      return;
    }
    setBusy(true);
    setError(null);
    setProgress("Uploading…");
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("caption", caption);
      fd.set("gameTitle", gameTitle);

      const res = await fetch("/api/videos/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Upload failed");
        setProgress(null);
        return;
      }
      setProgress("Published");
      router.push("/feed");
      router.refresh();
    } catch {
      setError("Network error during upload");
      setProgress(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5 pb-24 pt-2">
      <header>
        <h1 className="text-2xl font-bold text-white">Create clip</h1>
        <p className="mt-1 text-sm text-[#8a8a8a]">
          Upload a short gaming clip (MP4 / WebM / MOV, max 40MB on current
          storage). You must be signed in.
        </p>
      </header>

      <form
        onSubmit={onSubmit}
        className="space-y-4 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-5"
      >
        {error ? (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {error}
          </div>
        ) : null}
        {progress ? (
          <p className="text-sm text-[#c8c8c8]">{progress}</p>
        ) : null}

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#c8c8c8]">Video</span>
          <input
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="block w-full text-sm text-[#8a8a8a]"
          />
          {file ? (
            <p className="mt-1 text-xs text-[#8a8a8a]">
              {file.name} ({Math.round(file.size / 1024)} KB)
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
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-white outline-none focus:border-[#FF3038]/60"
          />
        </label>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#c8c8c8]">Game</span>
          <select
            value={gameTitle}
            onChange={(e) => setGameTitle(e.target.value)}
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-white outline-none focus:border-[#FF3038]/60"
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
          disabled={busy}
          className="w-full rounded-full bg-[#FF3038] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#c41e26] disabled:opacity-60"
        >
          {busy ? "Publishing…" : "Publish to feed"}
        </button>
      </form>

      <p className="text-center text-sm text-[#8a8a8a]">
        <Link href="/feed" className="text-[#FF3038]">
          Open gaming feed
        </Link>
      </p>
    </div>
  );
}
