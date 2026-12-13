"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = {
  username: string;
  initialState: "none" | "following" | "requested";
};

export function FollowButton({ username, initialState }: Props) {
  const router = useRouter();
  const [state, setState] = useState(initialState);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(action: "follow" | "unfollow" | "cancel") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Action failed");
        return;
      }
      if (data.state === "following") setState("following");
      else if (data.state === "requested") setState("requested");
      else setState("none");
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  const label =
    state === "following"
      ? "Unfollow"
      : state === "requested"
        ? "Cancel request"
        : "Follow";

  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          void act(
            state === "following"
              ? "unfollow"
              : state === "requested"
                ? "cancel"
                : "follow"
          )
        }
        className={`rounded-full px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${
          state === "none"
            ? "bg-[#FF3038] text-white glow-red-sm hover:bg-[#c41e26]"
            : "border border-[#2a2a2a] bg-[#1a1a1a] text-white hover:border-[#FF3038]/50"
        }`}
      >
        {busy ? "…" : label}
      </button>
      {error ? <p className="mt-2 text-xs text-red-300">{error}</p> : null}
    </div>
  );
}
