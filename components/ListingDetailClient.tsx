"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ChevronLeft,
  Flag,
  MapPin,
  MessageSquare,
  Pencil,
  Store,
  Trash2,
} from "lucide-react";
import {
  CONTACT_PREFERENCES,
  REPORT_REASONS,
  categoryLabel,
  conditionLabel,
  formatNgn,
  type ListingDetail,
} from "@/lib/marketplace-types";

type Props = {
  initialListing: ListingDetail;
  signedIn: boolean;
  banner: string | null;
};

export function ListingDetailClient({
  initialListing,
  signedIn,
  banner,
}: Props) {
  const router = useRouter();
  const [listing, setListing] = useState(initialListing);
  const [photo, setPhoto] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(banner);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("scam");
  const [reportDetails, setReportDetails] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const sold = listing.status === "sold";
  const contactLabel =
    CONTACT_PREFERENCES.find((c) => c.id === listing.contactPreference)
      ?.label ?? "KOLYNZO DM only";

  async function contactSeller() {
    if (!signedIn) {
      router.push("/auth/sign-in");
      return;
    }
    setBusy("contact");
    setError(null);
    try {
      const res = await fetch(`/api/marketplace/${listing.id}/contact`, {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not contact seller.");
        return;
      }
      router.push(`/messages/${data.conversationId}`);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function setStatus(status: "available" | "sold") {
    setBusy("status");
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/marketplace/${listing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not update listing.");
        return;
      }
      setListing((prev) => ({ ...prev, ...data.listing }));
      setSuccess(
        status === "sold"
          ? "Marked as sold. It no longer shows in default browse."
          : "Listing is available again."
      );
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function deleteListing() {
    setBusy("delete");
    setError(null);
    try {
      const res = await fetch(`/api/marketplace/${listing.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not delete listing.");
        return;
      }
      router.push("/marketplace");
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(null);
      setConfirmDelete(false);
    }
  }

  async function submitReport() {
    if (!signedIn) {
      router.push("/auth/sign-in");
      return;
    }
    setBusy("report");
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/marketplace/${listing.id}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ reason: reportReason, details: reportDetails }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not report listing.");
        return;
      }
      setListing((prev) => ({ ...prev, viewerReported: true }));
      setReportOpen(false);
      setSuccess(
        data.alreadyReported
          ? "You already reported this listing. Thanks — it's in the review queue."
          : "Report sent. Thanks for keeping the marketplace safe."
      );
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-24">
      <Link
        href="/marketplace"
        className="inline-flex items-center gap-1 text-sm font-medium text-[#c8c8c8] hover:text-white"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
        Marketplace
      </Link>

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

      <div className="grid gap-5 md:grid-cols-2">
        {/* Gallery */}
        <div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#1a1a1a]">
            {listing.images[photo] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={listing.images[photo]}
                alt={listing.title}
                className={`h-full w-full object-cover ${
                  sold ? "opacity-60 grayscale" : ""
                }`}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1a1a1a] to-[#090909]">
                <Store className="h-14 w-14 text-[#FF3038]/60" aria-hidden />
              </div>
            )}
            <span
              className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${
                sold ? "bg-[#2a2a2a] text-[#c0c0c0]" : "bg-[#FF3038] text-white"
              }`}
            >
              {sold ? "Sold" : "Available"}
            </span>
          </div>
          {listing.images.length > 1 ? (
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {listing.images.map((url, i) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setPhoto(i)}
                  aria-label={`Photo ${i + 1}`}
                  aria-pressed={photo === i}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${
                    photo === i ? "border-[#FF3038]" : "border-[#2a2a2a]"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Details */}
        <div className="space-y-4">
          <div>
            <p className="text-3xl font-bold text-white">
              {formatNgn(listing.priceKobo)}
            </p>
            <h1 className="mt-1 text-xl font-bold leading-snug text-white">
              {listing.title}
            </h1>
            <p className="mt-1 text-xs text-[#8a8a8a]">
              Listed {new Date(listing.createdAt).toLocaleDateString()}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <Chip>{categoryLabel(listing.category)}</Chip>
            <Chip>{conditionLabel(listing.condition)}</Chip>
            <Chip>{contactLabel}</Chip>
            {listing.location ? (
              <Chip>
                <MapPin className="mr-1 inline h-3 w-3 text-[#FF3038]" aria-hidden />
                {listing.location}
              </Chip>
            ) : null}
          </div>

          {listing.description ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#e8e8e8]">
              {listing.description}
            </p>
          ) : (
            <p className="text-sm text-[#8a8a8a]">No description provided.</p>
          )}

          {/* Seller */}
          <Link
            href={`/u/${listing.seller.username}`}
            className="flex items-center gap-3 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-3 hover:border-[#FF3038]/50"
          >
            <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-[#1a1a1a] text-sm font-bold text-[#FF3038]">
              {listing.seller.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={listing.seller.avatarUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                listing.seller.displayName.slice(0, 1).toUpperCase()
              )}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-white">
                {listing.seller.displayName}
              </span>
              <span className="block truncate text-xs text-[#8a8a8a]">
                @{listing.seller.username} · View profile & listings
              </span>
            </span>
          </Link>

          {listing.isOwner ? (
            <div className="space-y-2">
              {listing.reportCount != null && listing.reportCount > 0 ? (
                <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  {listing.reportCount} open report
                  {listing.reportCount === 1 ? "" : "s"} on this listing.
                  Make sure the title, photos and price are accurate.
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/marketplace/${listing.id}/edit`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#2a2a2a] bg-[#121212] px-4 py-2 text-sm font-semibold text-white hover:border-[#FF3038]/50"
                >
                  <Pencil className="h-4 w-4" aria-hidden />
                  Edit
                </Link>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void setStatus(sold ? "available" : "sold")}
                  className="rounded-full bg-[#FF3038] px-4 py-2 text-sm font-bold text-white hover:bg-[#c41e26] disabled:opacity-60"
                >
                  {busy === "status"
                    ? "Saving…"
                    : sold
                      ? "Mark available"
                      : "Mark as sold"}
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-red-500/40 px-4 py-2 text-sm font-semibold text-red-300 hover:bg-red-500/10 disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  Delete
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                disabled={busy !== null || sold}
                onClick={() => void contactSeller()}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FF3038] py-3 text-sm font-bold text-white hover:bg-[#c41e26] disabled:opacity-60"
              >
                <MessageSquare className="h-4 w-4" aria-hidden />
                {sold
                  ? "This item is sold"
                  : busy === "contact"
                    ? "Opening chat…"
                    : "Contact seller"}
              </button>
              <button
                type="button"
                disabled={listing.viewerReported}
                onClick={() => setReportOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8a8a8a] hover:text-white disabled:opacity-60"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden />
                {listing.viewerReported ? "Reported" : "Report listing"}
              </button>
              <p className="text-[11px] leading-relaxed text-[#6a6a6a]">
                Stay safe: meet in a public place where possible, inspect
                the item before paying, and never share passwords or
                one-time codes for gaming accounts.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Report modal */}
      {reportOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Report listing"
          onClick={() => setReportOpen(false)}
        >
          <div
            className="w-full max-w-md space-y-3 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold text-white">Report listing</h2>
            <p className="text-xs text-[#8a8a8a]">
              The seller is notified that their listing was reported, but
              never who reported it.
            </p>
            <label className="block text-xs font-semibold uppercase tracking-wide text-[#8a8a8a]">
              Reason
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#2a2a2a] bg-[#0d0d0d] px-3 py-2.5 text-sm normal-case tracking-normal text-white focus:border-[#FF3038]/60 focus:outline-none"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wide text-[#8a8a8a]">
              Details (optional)
              <textarea
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                maxLength={1000}
                className="mt-1.5 min-h-20 w-full rounded-lg border border-[#2a2a2a] bg-[#0d0d0d] px-3 py-2.5 text-sm normal-case tracking-normal text-white focus:border-[#FF3038]/60 focus:outline-none"
                placeholder="What looks wrong with this listing?"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="flex-1 rounded-full border border-[#2a2a2a] py-2.5 text-sm font-semibold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy === "report"}
                onClick={() => void submitReport()}
                className="flex-1 rounded-full bg-[#FF3038] py-2.5 text-sm font-bold text-white disabled:opacity-60"
              >
                {busy === "report" ? "Sending…" : "Send report"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Delete confirm modal */}
      {confirmDelete ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Delete listing"
          onClick={() => setConfirmDelete(false)}
        >
          <div
            className="w-full max-w-md space-y-3 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold text-white">
              Delete this listing?
            </h2>
            <p className="text-sm text-[#8a8a8a]">
              This permanently removes the listing and its photos from the
              marketplace. This cannot be undone.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 rounded-full border border-[#2a2a2a] py-2.5 text-sm font-semibold text-white"
              >
                Keep listing
              </button>
              <button
                type="button"
                disabled={busy === "delete"}
                onClick={() => void deleteListing()}
                className="flex-1 rounded-full bg-[#FF3038] py-2.5 text-sm font-bold text-white disabled:opacity-60"
              >
                {busy === "delete" ? "Deleting…" : "Yes, delete it"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-[#2a2a2a] bg-[#121212] px-2.5 py-1 text-[11px] font-medium text-[#c0c0c0]">
      {children}
    </span>
  );
}
