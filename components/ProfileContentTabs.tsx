"use client";

import { useState } from "react";
import { Film, Heart, Bookmark, Radio, Repeat2 } from "lucide-react";

const TABS = [
  { id: "clips", label: "Clips", icon: Film },
  { id: "live", label: "Live", icon: Radio },
  { id: "reposts", label: "Reposts", icon: Repeat2 },
  { id: "saved", label: "Saved", icon: Bookmark },
  { id: "liked", label: "Liked", icon: Heart },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function ProfileContentTabs({ restricted }: { restricted: boolean }) {
  const [tab, setTab] = useState<TabId>("clips");

  if (restricted) {
    return (
      <div className="mt-4 rounded-xl border border-[#2a2a2a] bg-[#121212] px-4 py-10 text-center text-sm text-[#8a8a8a]">
        Content is hidden on private profiles until a follow request is approved.
      </div>
    );
  }

  return (
    <div className="mt-2">
      <div className="flex border-b border-[#2a2a2a]">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex flex-1 flex-col items-center gap-1 py-3 text-[10px] font-medium sm:text-xs ${
                active
                  ? "border-b-2 border-[#FF3038] text-white"
                  : "text-[#8a8a8a]"
              }`}
              aria-selected={active}
            >
              <Icon className="h-4 w-4" aria-hidden />
              <span className="hidden xs:inline sm:inline">{t.label}</span>
            </button>
          );
        })}
      </div>

      <div className="pt-4">
        {tab === "clips" ? (
          <EmptyGrid
            title="No clips yet"
            body="When this gamer uploads short clips, they will appear in a portrait grid here. No placeholder videos are shown."
          />
        ) : tab === "live" ? (
          <EmptyState
            title="No livestreams"
            body="Livestream history will appear here once live tools are connected."
          />
        ) : tab === "reposts" ? (
          <EmptyState
            title="No reposts"
            body="Reposted clips will show up in this tab."
          />
        ) : tab === "saved" ? (
          <EmptyState
            title="Saved is private"
            body="Saved items stay with the owner and are not published as public content."
          />
        ) : (
          <EmptyState
            title="No likes recorded"
            body="Liked content will list here when the likes system is available. Count stays at real database values only."
          />
        )}
      </div>
    </div>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-dashed border-[#2a2a2a] bg-[#0d0d0d] px-4 py-12 text-center">
      <p className="text-sm font-semibold text-white">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-[#8a8a8a]">
        {body}
      </p>
    </div>
  );
}

function EmptyGrid({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <div
        className="grid grid-cols-3 gap-0.5"
        aria-hidden
      >
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="aspect-[9/16] bg-[#151515]"
          />
        ))}
      </div>
      <div className="-mt-[min(70vw,28rem)] relative z-10 flex flex-col items-center justify-center px-4 py-16 text-center">
        <p className="text-sm font-semibold text-white drop-shadow">{title}</p>
        <p className="mt-2 max-w-xs text-xs text-[#b7b7b7] drop-shadow">
          {body}
        </p>
      </div>
    </div>
  );
}
