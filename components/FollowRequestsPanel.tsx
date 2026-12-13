"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type RequestItem = {
  id: string;
  requester: {
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
};

export function FollowRequestsPanel({
  initial,
}: {
  initial: RequestItem[];
}) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function decide(requestId: string, decision: "approve" | "reject") {
    setBusyId(requestId);
    setError(null);
    try {
      const res = await fetch("/api/follow/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, decision }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed");
        return;
      }
      setItems((prev) => prev.filter((i) => i.id !== requestId));
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setBusyId(null);
    }
  }

  if (items.length === 0) {
    return (
      <p className="text-sm text-[#8a8a8a]">No pending follow requests.</p>
    );
  }

  return (
    <div className="space-y-3">
      {error ? (
        <p className="text-sm text-red-300">{error}</p>
      ) : null}
      <ul className="divide-y divide-[#2a2a2a] rounded-xl border border-[#2a2a2a] bg-[#121212]">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <Link
              href={`/u/${item.requester.username}`}
              className="min-w-0 flex-1"
            >
              <span className="block text-sm font-semibold text-white">
                {item.requester.displayName}
              </span>
              <span className="text-xs text-[#8a8a8a]">
                @{item.requester.username}
              </span>
            </Link>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => void decide(item.id, "approve")}
                className="rounded-full bg-[#FF3038] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                Approve
              </button>
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => void decide(item.id, "reject")}
                className="rounded-full border border-[#2a2a2a] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                Reject
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
