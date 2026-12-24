/** Shared live-streaming types (safe to import from client components). */

export type LiveStreamStatus = "live" | "ended";

export type LiveStreamSummary = {
  id: string;
  /** Public identifier used in /live/<publicId> URLs. Not a secret. */
  publicId: string;
  title: string;
  gameCategory: string;
  description: string;
  status: LiveStreamStatus;
  startedAt: string;
  endedAt: string | null;
  viewerCount: number;
  creator: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    isPrivate: boolean;
  };
};

export type LiveStreamDetail = LiveStreamSummary & {
  /** True when ingest+playback env vars are configured server-side. */
  providerConfigured: boolean;
  providerName: string | null;
  /** HLS/WHEP playback URL; only present for a live, configured stream. */
  playbackUrl: string | null;
  isOwner: boolean;
  followState: "none" | "following" | "requested" | "self" | "signed-out";
};

/**
 * Ingest details. Returned ONLY to the owning creator, exactly once at
 * stream creation or key rotation. Never present in public responses.
 */
export type StreamIngestDetails = {
  providerConfigured: boolean;
  providerName: string | null;
  /** e.g. rtmp://host:1935/live — null until a provider is configured. */
  ingestServerUrl: string | null;
  /** Secret stream key (shown once; only its hash is stored). */
  streamKey: string;
  /** Full publish URL combining server + path + key, when configured. */
  ingestUrl: string | null;
};

export type LiveChatMessage = {
  id: string;
  streamId: string;
  body: string;
  createdAt: string;
  author: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
};

export const LIVE_GAME_CATEGORIES = [
  "Free Fire",
  "PUBG Mobile",
  "Call of Duty Mobile",
  "Fortnite",
  "Minecraft",
  "Valorant",
  "GTA V",
  "Other",
] as const;
