"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Trash2 } from "lucide-react";

type Comment = {
  id: string;
  body: string;
  createdAt: string;
  parentId: string | null;
  gamerId: string;
  author: {
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
};

type Props = {
  signedIn: boolean;
  videoId?: string | null;
  onClose?: () => void;
  onCountChange?: (count: number) => void;
};

export function CommentsPanel({
  signedIn,
  videoId: videoIdProp,
  onClose,
  onCountChange,
}: Props) {
  const search = useSearchParams();
  const router = useRouter();
  const videoId = videoIdProp ?? search.get("comments");
  const [comments, setComments] = useState<Comment[]>([]);
  const [viewerGamerId, setViewerGamerId] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!videoId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/videos/comments?videoId=${encodeURIComponent(videoId)}`,
        { credentials: "same-origin", cache: "no-store" }
      );
      const data = await res.json();
      setComments(Array.isArray(data.comments) ? data.comments : []);
      setViewerGamerId(data.viewerGamerId ?? null);
      if (typeof data.commentCount === "number") {
        onCountChange?.(data.commentCount);
      }
    } catch {
      setComments([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  const threads = useMemo(() => {
    const roots = comments.filter((c) => !c.parentId);
    const byParent = new Map<string, Comment[]>();
    for (const c of comments) {
      if (!c.parentId) continue;
      const list = byParent.get(c.parentId) || [];
      list.push(c);
      byParent.set(c.parentId, list);
    }
    return roots.map((root) => ({
      root,
      replies: byParent.get(root.id) || [],
    }));
  }, [comments]);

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
    if (!body.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/videos/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          videoId,
          body,
          parentId: replyTo?.id ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to post comment");
        return;
      }
      setBody("");
      setReplyTo(null);
      if (data.comment) {
        setComments((prev) => [...prev, data.comment]);
      } else {
        await load();
      }
      if (typeof data.commentCount === "number") {
        onCountChange?.(data.commentCount);
      }
    } catch {
      setError("Network error posting comment");
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(commentId: string) {
    if (!signedIn) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/videos/comments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ commentId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not delete");
        return;
      }
      setComments((prev) =>
        prev.filter((c) => c.id !== commentId && c.parentId !== commentId)
      );
      if (typeof data.commentCount === "number") {
        onCountChange?.(data.commentCount);
      }
    } catch {
      setError("Network error deleting comment");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center">
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Close comments"
        onClick={close}
      />
      <div className="relative z-10 flex max-h-[78dvh] w-full max-w-md flex-col rounded-t-2xl border border-[#2a2a2a] bg-[#121212] shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#2a2a2a] px-4 py-3">
          <h2 className="text-sm font-semibold text-white">
            Comments
            {!loading ? (
              <span className="ml-2 font-normal text-[#8a8a8a]">
                {comments.length}
              </span>
            ) : null}
          </h2>
          <button
            type="button"
            className="text-xs font-medium text-[#8a8a8a]"
            onClick={close}
          >
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {loading ? (
            <p className="text-sm text-[#8a8a8a]">Loading…</p>
          ) : threads.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#8a8a8a]">
              No comments yet. Be the first.
            </p>
          ) : (
            <ul className="space-y-4">
              {threads.map(({ root, replies }) => (
                <li key={root.id}>
                  <CommentRow
                    comment={root}
                    canDelete={viewerGamerId === root.gamerId}
                    onDelete={() => void onDelete(root.id)}
                    onReply={() => {
                      setReplyTo(root);
                    }}
                  />
                  {replies.length > 0 ? (
                    <ul className="mt-2 space-y-3 border-l border-[#2a2a2a] pl-3 ml-4">
                      {replies.map((r) => (
                        <li key={r.id}>
                          <CommentRow
                            comment={r}
                            canDelete={viewerGamerId === r.gamerId}
                            onDelete={() => void onDelete(r.id)}
                            onReply={() => setReplyTo(root)}
                            compact
                          />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-[#2a2a2a] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {replyTo ? (
            <div className="mb-2 flex items-center justify-between text-xs text-[#8a8a8a]">
              <span>
                Replying to{" "}
                <span className="text-white">@{replyTo.author.username}</span>
              </span>
              <button
                type="button"
                className="text-[#FF3038]"
                onClick={() => setReplyTo(null)}
              >
                Cancel
              </button>
            </div>
          ) : null}
          {error ? (
            <p className="mb-2 text-xs text-red-300">{error}</p>
          ) : null}
          <form onSubmit={(e) => void submit(e)} className="flex gap-2">
            <input
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={500}
              disabled={busy}
              placeholder={
                signedIn
                  ? replyTo
                    ? "Write a reply…"
                    : "Add a comment…"
                  : "Sign in to comment"
              }
              className="flex-1 rounded-full border border-[#2a2a2a] bg-[#090909] px-4 py-2.5 text-sm text-white outline-none focus:border-[#FF3038]/50"
            />
            <button
              type="submit"
              disabled={busy || !body.trim()}
              className="rounded-full bg-[#FF3038] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Post
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function CommentRow({
  comment,
  canDelete,
  onDelete,
  onReply,
  compact,
}: {
  comment: Comment;
  canDelete: boolean;
  onDelete: () => void;
  onReply: () => void;
  compact?: boolean;
}) {
  return (
    <div className={`flex gap-2 ${compact ? "text-[13px]" : "text-sm"}`}>
      <Link
        href={`/u/${comment.author.username}`}
        className="mt-0.5 shrink-0"
      >
        <span
          className={`flex items-center justify-center overflow-hidden rounded-full bg-[#1a1a1a] font-bold text-[#FF3038] ${
            compact ? "h-7 w-7 text-[10px]" : "h-9 w-9 text-xs"
          }`}
        >
          {comment.author.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={comment.author.avatarUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            comment.author.displayName.slice(0, 1).toUpperCase()
          )}
        </span>
      </Link>
      <div className="min-w-0 flex-1">
        <p>
          <Link
            href={`/u/${comment.author.username}`}
            className="font-semibold text-white"
          >
            @{comment.author.username}
          </Link>{" "}
          <span className="text-[#c8c8c8]">{comment.body}</span>
        </p>
        <div className="mt-1 flex items-center gap-3 text-[11px] text-[#8a8a8a]">
          <time dateTime={comment.createdAt}>
            {formatRelative(comment.createdAt)}
          </time>
          <button type="button" className="font-medium" onClick={onReply}>
            Reply
          </button>
          {canDelete ? (
            <button
              type="button"
              className="inline-flex items-center gap-0.5 text-red-300"
              onClick={onDelete}
              aria-label="Delete comment"
            >
              <Trash2 className="h-3 w-3" />
              Delete
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function formatRelative(iso: string): string {
  const t = new Date(iso).getTime();
  const diff = Math.max(0, Date.now() - t);
  const m = Math.floor(diff / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d`;
}
