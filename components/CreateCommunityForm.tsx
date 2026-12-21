"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { COMMUNITY_GAMES, slugifyCommunityName } from "@/lib/communities-client";

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export function CreateCommunityForm() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [gameCategory, setGameCategory] = useState("General");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);

  const previewSlug = useMemo(() => {
    if (slugTouched) return slug;
    return slugifyCommunityName(name);
  }, [name, slug, slugTouched]);

  const canSubmit =
    !busy &&
    !uploading &&
    Boolean(logoUrl) &&
    name.trim().length >= 2 &&
    previewSlug.length >= 3;

  const clearLogo = useCallback(() => {
    if (localPreview) URL.revokeObjectURL(localPreview);
    setLocalPreview(null);
    setLogoUrl(null);
    setProgress(0);
    setLogoError(null);
    if (fileRef.current) fileRef.current.value = "";
  }, [localPreview]);

  const uploadLogo = useCallback(async (file: File) => {
    setLogoError(null);
    setError(null);

    if (!ALLOWED_TYPES.has(file.type)) {
      setLogoError("Use JPG, PNG, or WebP only.");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError("Logo must be 2MB or smaller.");
      return;
    }

    if (localPreview) URL.revokeObjectURL(localPreview);
    const preview = URL.createObjectURL(file);
    setLocalPreview(preview);
    setLogoUrl(null);
    setUploading(true);
    setProgress(12);

    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("kind", "community-logo");

      // XMLHttpRequest for upload progress feedback
      const url = await new Promise<string>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/upload");
        xhr.withCredentials = true;
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            setProgress(Math.max(12, Math.round((ev.loaded / ev.total) * 92)));
          }
        };
        xhr.onload = () => {
          try {
            const data = JSON.parse(xhr.responseText || "{}");
            if (xhr.status >= 200 && xhr.status < 300 && data.url) {
              resolve(String(data.url));
            } else {
              reject(new Error(data.error || "Logo upload failed"));
            }
          } catch {
            reject(new Error("Logo upload failed"));
          }
        };
        xhr.onerror = () => reject(new Error("Network error during logo upload"));
        xhr.send(fd);
      });

      setProgress(100);
      setLogoUrl(url);
    } catch (err) {
      setLogoUrl(null);
      setLogoError(err instanceof Error ? err.message : "Logo upload failed");
      setProgress(0);
    } finally {
      setUploading(false);
    }
  }, [localPreview]);

  function onFilePicked(file: File | null | undefined) {
    if (!file) return;
    void uploadLogo(file);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLogoError(null);

    if (!logoUrl) {
      setLogoError("Upload a community logo before creating.");
      return;
    }
    if (uploading) {
      setLogoError("Wait for the logo upload to finish.");
      return;
    }

    setBusy(true);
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

  const showPreview = localPreview || logoUrl;

  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      className="space-y-5 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-5"
    >
      {error ? (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}

      {/* Required logo upload */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <label className="text-sm font-medium text-white">
            Community logo <span className="text-[#FF3038]">*</span>
          </label>
          <span className="text-[11px] text-[#8a8a8a]">Required</span>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          className="sr-only"
          onChange={(e) => onFilePicked(e.target.files?.[0])}
        />

        {!showPreview ? (
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            onDragEnter={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setDragOver(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              onFilePicked(e.dataTransfer.files?.[0]);
            }}
            className={`flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-10 transition ${
              dragOver
                ? "border-[#FF3038] bg-[#FF3038]/10"
                : "border-[#2a2a2a] bg-[#0d0d0d] hover:border-[#FF3038]/50 hover:bg-[#151515]"
            }`}
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1a1a1a] text-[#FF3038] shadow-[0_0_20px_rgba(255,48,56,0.15)]">
              <ImagePlus className="h-7 w-7" aria-hidden />
            </span>
            <span className="mt-4 text-sm font-semibold text-white">
              Upload community logo
            </span>
            <span className="mt-1 max-w-xs text-center text-xs leading-relaxed text-[#8a8a8a]">
              Drag and drop on desktop, or tap to choose on mobile.
              <br />
              JPG, PNG or WebP · max 2MB
            </span>
            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#2a2a2a] bg-[#121212] px-3 py-1.5 text-xs font-medium text-[#c8c8c8]">
              <Upload className="h-3.5 w-3.5 text-[#FF3038]" />
              Select image
            </span>
          </button>
        ) : (
          <div className="rounded-2xl border border-[#2a2a2a] bg-[#0d0d0d] p-4">
            <div className="flex items-center gap-4">
              <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#1a1a1a]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={localPreview || logoUrl || ""}
                  alt="Community logo preview"
                  className="h-full w-full object-cover"
                />
                {uploading ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                    <Loader2 className="h-6 w-6 animate-spin text-[#FF3038]" />
                  </div>
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">
                  {logoUrl && !uploading ? "Logo ready" : "Uploading logo…"}
                </p>
                <p className="mt-0.5 text-xs text-[#8a8a8a]">
                  JPG, PNG or WebP · max 2MB
                </p>
                {uploading ? (
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#1a1a1a]">
                    <div
                      className="h-full rounded-full bg-[#FF3038] transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                    className="rounded-full border border-[#2a2a2a] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#FF3038]/50 disabled:opacity-50"
                  >
                    Change image
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={clearLogo}
                    className="inline-flex items-center gap-1 rounded-full border border-[#2a2a2a] px-3 py-1.5 text-xs font-semibold text-red-300 hover:border-red-400/40 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {logoError ? (
          <p className="mt-2 text-xs text-red-300">{logoError}</p>
        ) : !logoUrl && !uploading ? (
          <p className="mt-2 text-xs text-[#8a8a8a]">
            A logo is required to create your community.
          </p>
        ) : null}
      </div>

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
        <span className="mb-1 block font-medium text-[#c8c8c8]">
          Game / category
        </span>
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

      <button
        type="submit"
        disabled={!canSubmit}
        className="w-full rounded-full bg-[#FF3038] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy
          ? "Creating…"
          : uploading
            ? "Uploading logo…"
            : "Create community"}
      </button>
      {!logoUrl ? (
        <p className="text-center text-[11px] text-[#8a8a8a]">
          Upload a logo to enable create.
        </p>
      ) : null}
    </form>
  );
}
