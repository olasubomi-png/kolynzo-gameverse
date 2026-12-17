"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type State = "none" | "member" | "owner" | "requested";

export function CommunityJoinButton({
  slug,
  initialState,
  signedIn,
}: {
  slug: string;
  initialState: State;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState(initialState);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join() {
    if (!signedIn) {
      router.push("/auth/sign-in");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/communities/${encodeURIComponent(slug)}/join`, {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Join failed");
        return;
      }
      if (data.state === "joined" || data.state === "already_member") {
        setState("member");
      } else if (data.state === "requested") {
        setState("requested");
      }
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/communities/${encodeURIComponent(slug)}/leave`, {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Leave failed");
        return;
      }
      setState("none");
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  if (state === "owner") {
    return (
      <span className="rounded-full border border-[#FF3038]/40 bg-[#FF3038]/10 px-4 py-2 text-sm font-semibold text-[#FF3038]">
        Owner
      </span>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {state === "none" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void join()}
          className="rounded-full bg-[#FF3038] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "…" : "Join"}
        </button>
      ) : state === "requested" ? (
        <span className="rounded-full border border-[#2a2a2a] px-4 py-2 text-sm font-semibold text-[#c8c8c8]">
          Requested
        </span>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => void leave()}
          className="rounded-full border border-[#2a2a2a] bg-[#121212] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "…" : "Leave"}
        </button>
      )}
      {error ? <p className="text-xs text-red-300">{error}</p> : null}
    </div>
  );
}
