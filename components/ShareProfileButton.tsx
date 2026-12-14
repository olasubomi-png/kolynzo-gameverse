"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";

export function ShareProfileButton({
  username,
  displayName,
}: {
  username: string;
  displayName: string;
}) {
  const [msg, setMsg] = useState<string | null>(null);

  async function share() {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/u/${username}`
        : `/u/${username}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${displayName} on KOLYNZO`,
          text: `Check out @${username} on KOLYNZO GAMEVERSE`,
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
      setMsg("Link copied");
      setTimeout(() => setMsg(null), 2000);
    } catch {
      setMsg(null);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => void share()}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#2a2a2a] text-white hover:border-[#FF3038]/50"
        aria-label="Share profile"
      >
        <Share2 className="h-4 w-4" />
      </button>
      {msg ? (
        <span className="absolute -bottom-6 right-0 whitespace-nowrap text-[10px] text-[#8a8a8a]">
          {msg}
        </span>
      ) : null}
    </div>
  );
}
