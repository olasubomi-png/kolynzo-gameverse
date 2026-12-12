"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = {
  username: string;
  initiallyFollowing: boolean;
};

export function FollowButton({ username, initiallyFollowing }: Props) {
  const router = useRouter();
  const [following, setFollowing] = useState(initiallyFollowing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          action: following ? "unfollow" : "follow",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Action failed");
        return;
      }
      setFollowing(Boolean(data.following));
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={() => void toggle()}
        className={`rounded-full px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${
          following
            ? "border border-[#2a2a2a] bg-[#1a1a1a] text-white hover:border-[#FF3038]/50"
            : "bg-[#FF3038] text-white glow-red-sm hover:bg-[#c41e26]"
        }`}
      >
        {busy ? "…" : following ? "Unfollow" : "Follow"}
      </button>
      {error ? (
        <p className="mt-2 text-xs text-red-300">{error}</p>
      ) : null}
    </div>
  );
}
