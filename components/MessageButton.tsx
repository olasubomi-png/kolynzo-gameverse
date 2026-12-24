"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MessageSquare } from "lucide-react";

export function MessageButton({ username }: { username: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openChat() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ username }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not start conversation.");
        return;
      }
      router.push(`/messages/${data.conversation.id}`);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={() => void openChat()}
        className="inline-flex items-center gap-1.5 rounded-md border border-[#2a2a2a] bg-[#121212] px-4 py-1.5 text-sm font-semibold text-white hover:border-[#FF3038]/50 disabled:opacity-60"
      >
        <MessageSquare className="h-4 w-4 text-[#FF3038]" aria-hidden />
        {busy ? "Opening…" : "Message"}
      </button>
      {error ? <span className="text-xs text-red-300">{error}</span> : null}
    </span>
  );
}
