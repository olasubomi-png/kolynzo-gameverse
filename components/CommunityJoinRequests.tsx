"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Item = {
  id: string;
  requester: {
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
};

export function CommunityJoinRequests({
  slug,
  initialItems,
}: {
  slug: string;
  initialItems: Item[];
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [error, setError] = useState<string | null>(null);

  async function respond(requestId: string, approve: boolean) {
    setError(null);
    const res = await fetch(
      `/api/communities/${encodeURIComponent(slug)}/requests`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ requestId, approve }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Action failed");
      return;
    }
    setItems((prev) => prev.filter((i) => i.id !== requestId));
    router.refresh();
  }

  if (items.length === 0) return null;

  return (
    <section className="rounded-2xl border border-[#2a2a2a] bg-[#121212] p-4">
      <h2 className="text-sm font-semibold text-white">Pending join requests</h2>
      {error ? <p className="mt-2 text-xs text-red-300">{error}</p> : null}
      <ul className="mt-3 space-y-3">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">
                {item.requester.displayName}
              </p>
              <p className="text-xs text-[#8a8a8a]">
                @{item.requester.username}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void respond(item.id, true)}
                className="rounded-full bg-[#FF3038] px-3 py-1 text-xs font-semibold text-white"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => void respond(item.id, false)}
                className="rounded-full border border-[#2a2a2a] px-3 py-1 text-xs font-semibold text-[#c8c8c8]"
              >
                Reject
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
