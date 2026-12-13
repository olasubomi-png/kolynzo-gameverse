"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ALLOWED_GAMES } from "@/lib/profiles-client";

type Props = {
  initial: {
    displayName: string;
    username: string;
    bio: string;
    avatarUrl: string;
    coverUrl: string;
    isPrivate: boolean;
    favoriteGames: string[];
  };
};

export function ProfileEditor({ initial }: Props) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [username, setUsername] = useState(initial.username);
  const [bio, setBio] = useState(initial.bio);
  const [avatarUrl, setAvatarUrl] = useState(initial.avatarUrl);
  const [coverUrl, setCoverUrl] = useState(initial.coverUrl);
  const [isPrivate, setIsPrivate] = useState(initial.isPrivate);
  const [games, setGames] = useState<string[]>(initial.favoriteGames);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<"avatar" | "cover" | null>(null);

  function toggleGame(g: string) {
    setGames((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g].slice(0, 7)
    );
  }

  async function onFile(file: File | null, kind: "avatar" | "cover") {
    if (!file) return;
    setUploading(kind);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("kind", kind);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Upload failed");
        return;
      }
      if (kind === "avatar") setAvatarUrl(data.url);
      else setCoverUrl(data.url);
    } catch {
      setError("Upload failed");
    } finally {
      setUploading(null);
    }
  }

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          username,
          bio,
          avatarUrl: avatarUrl || null,
          coverUrl: coverUrl || null,
          isPrivate,
          favoriteGames: games,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Save failed");
        return;
      }
      setMessage("Profile saved.");
      setUsername(data.profile.username);
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={onSave}
      className="space-y-5 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-5"
    >
      {(error || message) && (
        <div
          className={`rounded-lg px-3 py-2 text-sm ${
            error
              ? "border border-red-500/40 bg-red-500/10 text-red-200"
              : "border border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
          }`}
        >
          {error ?? message}
        </div>
      )}

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-[#c8c8c8]">Display name</span>
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          required
          maxLength={48}
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-white outline-none focus:border-[#FF3038]/60"
        />
      </label>

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-[#c8c8c8]">Username</span>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
          pattern="[a-zA-Z0-9_]{3,20}"
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-white outline-none focus:border-[#FF3038]/60"
        />
      </label>

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-[#c8c8c8]">Bio</span>
        <textarea
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          maxLength={500}
          rows={4}
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-white outline-none focus:border-[#FF3038]/60"
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#c8c8c8]">
            Avatar (upload or HTTPS URL)
          </span>
          <input
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            placeholder="https://…"
            className="mb-2 w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-sm text-white outline-none focus:border-[#FF3038]/60"
          />
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => void onFile(e.target.files?.[0] || null, "avatar")}
            className="block w-full text-xs text-[#8a8a8a]"
          />
          {uploading === "avatar" ? (
            <p className="mt-1 text-xs text-[#8a8a8a]">Uploading…</p>
          ) : null}
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[#c8c8c8]">
            Cover (upload or HTTPS URL)
          </span>
          <input
            value={coverUrl}
            onChange={(e) => setCoverUrl(e.target.value)}
            placeholder="https://…"
            className="mb-2 w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-sm text-white outline-none focus:border-[#FF3038]/60"
          />
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => void onFile(e.target.files?.[0] || null, "cover")}
            className="block w-full text-xs text-[#8a8a8a]"
          />
          {uploading === "cover" ? (
            <p className="mt-1 text-xs text-[#8a8a8a]">Uploading…</p>
          ) : null}
        </label>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-[#c8c8c8]">
          Favourite games
        </legend>
        <div className="flex flex-wrap gap-2">
          {ALLOWED_GAMES.map((g) => {
            const on = games.includes(g);
            return (
              <button
                key={g}
                type="button"
                onClick={() => toggleGame(g)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  on
                    ? "bg-[#FF3038] text-white"
                    : "border border-[#2a2a2a] text-[#c8c8c8]"
                }`}
              >
                {g}
              </button>
            );
          })}
        </div>
      </fieldset>

      <label className="flex items-center gap-2 text-sm text-[#c8c8c8]">
        <input
          type="checkbox"
          checked={isPrivate}
          onChange={(e) => setIsPrivate(e.target.checked)}
          className="accent-[#FF3038]"
        />
        Private profile (others must request to follow)
      </label>

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-full bg-[#FF3038] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#c41e26] disabled:opacity-60"
      >
        {busy ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}
