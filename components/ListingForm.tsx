"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ImagePlus, X } from "lucide-react";
import {
  CONTACT_PREFERENCES,
  LISTING_CONDITIONS,
  MARKETPLACE_CATEGORIES,
  type ListingSummary,
} from "@/lib/marketplace-types";

const inputClass =
  "w-full rounded-lg border border-[#2a2a2a] bg-[#0d0d0d] px-3 py-2.5 text-sm text-white placeholder:text-[#6a6a6a] focus:border-[#FF3038]/60 focus:outline-none";
const labelClass =
  "block text-xs font-semibold uppercase tracking-wide text-[#8a8a8a]";

const MAX_IMAGES = 6;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/**
 * Create/edit listing form. Images upload one by one through the
 * existing /api/upload Blob route (kind=marketplace, 2MB each);
 * the first image is the cover.
 */
export function ListingForm({
  existing,
}: {
  /** Present when editing an existing listing. */
  existing?: ListingSummary;
}) {
  const router = useRouter();
  const editing = Boolean(existing);
  const [title, setTitle] = useState(existing?.title ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [category, setCategory] = useState<string>(
    existing?.category ?? "consoles"
  );
  const [priceNgn, setPriceNgn] = useState(
    existing ? String(existing.priceKobo / 100) : ""
  );
  const [condition, setCondition] = useState<string>(
    existing?.condition ?? "used-good"
  );
  const [location, setLocation] = useState(existing?.location ?? "");
  const [contactPreference, setContactPreference] = useState<string>(
    existing?.contactPreference ?? "dm-only"
  );
  const [images, setImages] = useState<string[]>(existing?.images ?? []);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function uploadImages(files: FileList | null) {
    if (!files || files.length === 0) return;
    const selected = Array.from(files).slice(0, MAX_IMAGES - images.length);
    if (selected.length === 0) {
      setError(`You can add up to ${MAX_IMAGES} images per listing.`);
      return;
    }
    setUploading(true);
    setError(null);
    try {
      for (const file of selected) {
        if (!file.type.startsWith("image/")) {
          throw new Error("Only image files are allowed.");
        }
        if (file.size > MAX_IMAGE_BYTES) {
          throw new Error(`"${file.name}" is over 2MB. Compress it and retry.`);
        }
        const form = new FormData();
        form.append("file", file);
        form.append("kind", "marketplace");
        const res = await fetch("/api/upload", {
          method: "POST",
          credentials: "same-origin",
          body: form,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) {
          throw new Error(data.error || "Image upload failed");
        }
        setImages((prev) => [...prev, data.url as string].slice(0, MAX_IMAGES));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const price = Number(priceNgn.replace(/,/g, ""));
    if (!Number.isFinite(price) || price < 1) {
      setError("Enter a valid price in naira (₦1 or more).");
      return;
    }
    if (images.length === 0) {
      setError("Add at least one product image.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        editing ? `/api/marketplace/${existing?.id}` : "/api/marketplace",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            title,
            description,
            category,
            priceKobo: Math.round(price * 100),
            condition,
            location,
            contactPreference,
            images,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not save listing.");
        return;
      }
      setSuccess(editing ? "Listing updated." : "Listing published.");
      router.push(
        `/marketplace/${data.listing.id}?${editing ? "updated" : "created"}=1`
      );
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-4 pb-24">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          {editing ? "Edit listing" : "Sell on KOLYNZO"}
        </h1>
        <p className="mt-1 text-sm text-[#8a8a8a]">
          Buyers contact you through KOLYNZO DMs. There is no checkout —
          agree payment and delivery safely in chat, and never share
          account passwords or one-time codes.
        </p>
      </header>

      <form
        onSubmit={(e) => void onSubmit(e)}
        className="space-y-4 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-4 sm:p-5"
      >
        {error ? (
          <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {error}
          </p>
        ) : null}
        {success ? (
          <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
            {success}
          </p>
        ) : null}

        <div>
          <span className={labelClass}>
            Photos ({images.length}/{MAX_IMAGES}) — first is the cover
          </span>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {images.map((url, i) => (
              <div
                key={url}
                className="relative aspect-square overflow-hidden rounded-lg border border-[#2a2a2a] bg-[#0d0d0d]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" className="h-full w-full object-cover" />
                {i === 0 ? (
                  <span className="absolute left-1 top-1 rounded bg-[#FF3038] px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                    Cover
                  </span>
                ) : null}
                <button
                  type="button"
                  aria-label="Remove photo"
                  onClick={() =>
                    setImages((prev) => prev.filter((u) => u !== url))
                  }
                  className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
            ))}
            {images.length < MAX_IMAGES ? (
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#2a2a2a] bg-[#0d0d0d] text-[#8a8a8a] hover:border-[#FF3038]/50">
                <ImagePlus className="h-6 w-6 text-[#FF3038]" aria-hidden />
                <span className="px-1 text-center text-[11px] font-medium">
                  {uploading ? "Uploading…" : "Add photos"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => {
                    void uploadImages(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            ) : null}
          </div>
          <p className="mt-1 text-[11px] text-[#6a6a6a]">
            JPEG, PNG, WebP or GIF, up to 2MB each.
          </p>
        </div>

        <div>
          <label className={labelClass} htmlFor="l-title">
            Title
          </label>
          <input
            id="l-title"
            className={`${inputClass} mt-1.5`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. PS5 DualSense controller — white"
            maxLength={120}
            required
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="l-desc">
            Description
          </label>
          <textarea
            id="l-desc"
            className={`${inputClass} mt-1.5 min-h-24`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Condition details, what's included, reason for selling…"
            maxLength={4000}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass} htmlFor="l-category">
              Category
            </label>
            <select
              id="l-category"
              className={`${inputClass} mt-1.5`}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {MARKETPLACE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="l-condition">
              Condition
            </label>
            <select
              id="l-condition"
              className={`${inputClass} mt-1.5`}
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
            >
              {LISTING_CONDITIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass} htmlFor="l-price">
              Price (₦)
            </label>
            <input
              id="l-price"
              className={`${inputClass} mt-1.5`}
              value={priceNgn}
              onChange={(e) => setPriceNgn(e.target.value)}
              placeholder="e.g. 45000"
              inputMode="decimal"
              required
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="l-location">
              Location
            </label>
            <input
              id="l-location"
              className={`${inputClass} mt-1.5`}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Ikeja, Lagos"
              maxLength={120}
            />
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="l-contact">
            Contact preference
          </label>
          <select
            id="l-contact"
            className={`${inputClass} mt-1.5`}
            value={contactPreference}
            onChange={(e) => setContactPreference(e.target.value)}
          >
            {CONTACT_PREFERENCES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-[#6a6a6a]">
            Buyers reach you by KOLYNZO DM either way — your phone number
            is never shown.
          </p>
        </div>

        <button
          type="submit"
          disabled={busy || uploading}
          className="w-full rounded-full bg-[#FF3038] py-3 text-sm font-bold text-white hover:bg-[#c41e26] disabled:opacity-60"
        >
          {busy
            ? "Saving…"
            : editing
              ? "Save changes"
              : "Publish listing"}
        </button>
      </form>
    </div>
  );
}
