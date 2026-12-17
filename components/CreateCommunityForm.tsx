"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { COMMUNITY_GAMES, slugifyCommunityName } from "@/lib/communities-client";

export function CreateCommunityForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [gameCategory, setGameCategory] = useState("General");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const previewSlug = useMemo(() => {
    if (slugTouched) return slug;
    return slugifyCommunityName(name);
  }, [name, slug, slugTouched]);

  async function onLogo(file: File | null) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("kind", "avatar");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Logo upload failed");
        return;
      }
      setLogoUrl(data.url);
    } catch {
      setError("Logo upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/communities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          name,
          slug: previewSlug,
          description,
          gameCategory,
          visibility,
          logoUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create community");
        return;
      }
      router.push(`/communities/${data.community.slug}`);
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      className="space-y-4 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-5"
    >
      {error ? (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-[#c8c8c8]">Name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={64}
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-white outline-none focus:border-[#FF3038]/50"
        />
      </label>

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-[#c8c8c8]">URL slug</span>
        <input
          value={previewSlug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value.toLowerCase());
          }}
          required
          maxLength={48}
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-white outline-none focus:border-[#FF3038]/50"
        />
        <span className="mt-1 block text-xs text-[#8a8a8a]">
          /communities/{previewSlug || "your-slug"}
        </span>
      </label>

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-[#c8c8c8]">Description</span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={1000}
          rows={4}
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-white outline-none focus:border-[#FF3038]/50"
        />
      </label>

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-[#c8c8c8]">Game / category</span>
        <select
          value={gameCategory}
          onChange={(e) => setGameCategory(e.target.value)}
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-white outline-none"
        >
          {COMMUNITY_GAMES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="text-sm">
        <legend className="mb-1 font-medium text-[#c8c8c8]">Visibility</legend>
        <div className="flex gap-4">
          <label className="flex items-center gap-2 text-[#c8c8c8]">
            <input
              type="radio"
              checked={visibility === "public"}
              onChange={() => setVisibility("public")}
            />
            Public
          </label>
          <label className="flex items-center gap-2 text-[#c8c8c8]">
            <input
              type="radio"
              checked={visibility === "private"}
              onChange={() => setVisibility("private")}
            />
            Private (join requests)
          </label>
        </div>
      </fieldset>

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-[#c8c8c8]">Logo (optional)</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          disabled={uploading || busy}
          onChange={(e) => void onLogo(e.target.files?.[0] || null)}
          className="block w-full text-sm text-[#8a8a8a]"
        />
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt=""
            className="mt-2 h-16 w-16 rounded-xl object-cover"
          />
        ) : null}
      </label>

      <button
        type="submit"
        disabled={busy || uploading}
        className="w-full rounded-full bg-[#FF3038] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {busy ? "Creating…" : "Create community"}
      </button>
    </form>
  );
}
