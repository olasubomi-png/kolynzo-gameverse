export const COMMUNITY_GAMES = [
  "Free Fire",
  "PUBG Mobile",
  "Call of Duty Mobile",
  "Fortnite",
  "Minecraft",
  "Valorant",
  "GTA V",
  "General",
  "Other",
] as const;

export function slugifyCommunityName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
