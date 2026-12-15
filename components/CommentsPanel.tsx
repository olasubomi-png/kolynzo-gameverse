"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type Comment = {
  id: string;
  body: string;
  author: { username: string; displayName: string };
};

type Props = {
  signedIn: boolean;
  /** Controlled mode (feed client). */
  videoId?: string | null;
  onClose?: () => void;
};

export function CommentsPanel({ signedIn, videoId: videoIdProp, onClose }: Props) {
  const search = useSearchParams();
  const router = useRouter();
  const videoId = videoIdProp ?? search.get("comments");
  const [comments, setComments] = useState<Comment[]>([]);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!videoId) return;
    void fetch(`/api/videos/comments?videoId=${encodeURIComponent(videoId)}`, {
      credentials: "same-origin",
    })
      .then((r) => r.json())
      .then((d) => setComments(d.comments || []))
      .catch(() => setComments([]));
  }, [videoId]);

  if (!videoId) return null;

  function close() {
    if (onClose) onClose();
    else router.replace("/feed");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!signedIn) {
      router.push("/auth/sign-in");
      return;
    }
    setError(null);
    const res = await fetch("/api/videos/comments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ videoId, body }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed");
      return;
    }
    setBody("");
    const refreshed = await fetch(
      `/api/videos/comments?videoId=${encodeURIComponent(videoId!)}`,
      { credentials: "same-origin" }
    ).then((r) => r.json());
    setComments(refreshed.comments || []);
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md rounded-t-2xl border border-[#2a2a2a] bg-[#121212] p-4 pb-24 shadow-2xl">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">Comments</h2>
        <button type="button" className="text-xs text-[#8a8a8a]" onClick={close}>
          Close
        </button>
      </div>
      <ul className="mb-3 max-h-48 space-y-2 overflow-y-auto text-sm">
        {comments.map((c) => (
          <li key={c.id} className="text-[#c8c8c8]">
            <span className="font-semibold text-white">
              @{c.author.username}
            </span>{" "}
            {c.body}
          </li>
        ))}
        {comments.length === 0 ? (
          <li className="text-[#8a8a8a]">No comments yet.</li>
        ) : null}
      </ul>
      {error ? <p className="mb-2 text-xs text-red-300">{error}</p> : null}
      <form onSubmit={(e) => void submit(e)} className="flex gap-2">
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={500}
          placeholder={signedIn ? "Add a comment" : "Sign in to comment"}
          className="flex-1 rounded-lg border border-[#2a2a2a] bg-[#090909] px-3 py-2 text-sm text-white outline-none"
        />
        <button
          type="submit"
          className="rounded-lg bg-[#FF3038] px-3 py-2 text-sm font-semibold text-white"
        >
          Post
        </button>
      </form>
    </div>
  );
}
