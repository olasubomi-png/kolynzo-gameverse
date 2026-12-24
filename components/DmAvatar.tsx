"use client";

export function DmAvatar({
  displayName,
  avatarUrl,
  online,
  size = "md",
}: {
  displayName: string;
  avatarUrl: string | null;
  online?: boolean;
  size?: "md" | "sm";
}) {
  const dim = size === "sm" ? "h-9 w-9 text-xs" : "h-12 w-12 text-base";
  return (
    <span className="relative shrink-0">
      <span
        className={`flex ${dim} items-center justify-center overflow-hidden rounded-full bg-[#1a1a1a] font-bold text-[#FF3038]`}
      >
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          displayName.slice(0, 1).toUpperCase()
        )}
      </span>
      {online ? (
        <span
          className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#090909] bg-emerald-400"
          aria-label="Online"
        />
      ) : null}
    </span>
  );
}

export function formatRelativeTime(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString();
}

export function formatLastActive(
  online: boolean,
  lastActiveAt: string | null
): string {
  if (online) return "Online now";
  if (!lastActiveAt) return "Offline";
  return `Active ${formatRelativeTime(lastActiveAt)} ago`;
}
