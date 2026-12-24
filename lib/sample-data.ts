/** Phase 1 placeholder content — not live platform data. */

export const SAMPLE_NOTICE =
  "Sample content for design preview. Streams, users, and events are not live.";

export const POPULAR_GAMES = [
  { id: "ff", name: "Free Fire", category: "Battle Royale", players: "Sample" },
  { id: "pubg", name: "PUBG Mobile", category: "Battle Royale", players: "Sample" },
  { id: "codm", name: "Call of Duty Mobile", category: "FPS", players: "Sample" },
  { id: "fortnite", name: "Fortnite", category: "Battle Royale", players: "Sample" },
  { id: "minecraft", name: "Minecraft", category: "Sandbox", players: "Sample" },
  { id: "valorant", name: "Valorant", category: "Tactical FPS", players: "Sample" },
  { id: "gtav", name: "GTA V", category: "Open World", players: "Sample" },
] as const;

export const SAMPLE_STREAMS = [
  {
    id: "s1",
    title: "Rank push — ranked squads",
    game: "Free Fire",
    host: "NovaPulse",
    viewersLabel: "Preview card",
  },
  {
    id: "s2",
    title: "Scrim practice night",
    game: "PUBG Mobile",
    host: "ApexLane",
    viewersLabel: "Preview card",
  },
  {
    id: "s3",
    title: "Aim training + commentary",
    game: "Valorant",
    host: "DriftShot",
    viewersLabel: "Preview card",
  },
  {
    id: "s4",
    title: "Creative build session",
    game: "Minecraft",
    host: "BlockOrbit",
    viewersLabel: "Preview card",
  },
] as const;

export const SAMPLE_FEED = [
  {
    id: "f1",
    author: "KaiStorm",
    title: "Looking for weekend ranked duo",
    game: "COD Mobile",
    tag: "LFG",
  },
  {
    id: "f2",
    author: "MiraByte",
    title: "Highlight reel drop later tonight",
    game: "Fortnite",
    tag: "Content",
  },
  {
    id: "f3",
    author: "RookNation",
    title: "Community scrim sign-ups open",
    game: "Free Fire",
    tag: "Community",
  },
] as const;

export const SAMPLE_COMMUNITIES = [
  { id: "c1", name: "West Africa Ranked", game: "Free Fire", members: "Sample" },
  { id: "c2", name: "Mobile Ops Hub", game: "COD Mobile", members: "Sample" },
  { id: "c3", name: "Builder's Guild", game: "Minecraft", members: "Sample" },
  { id: "c4", name: "Tactical Queue", game: "Valorant", members: "Sample" },
] as const;

export const SAMPLE_CREATORS = [
  { id: "u1", name: "NovaPulse", focus: "Mobile BR" },
  { id: "u2", name: "DriftShot", focus: "FPS guides" },
  { id: "u3", name: "BlockOrbit", focus: "Creative" },
  { id: "u4", name: "ApexLane", focus: "Scrims" },
] as const;

export const SAMPLE_EVENTS = [
  {
    id: "e1",
    title: "Community Cup — Round of 16",
    game: "Free Fire",
    when: "Coming soon",
    status: "Sample event",
  },
  {
    id: "e2",
    title: "Weekend Warzone Warm-up",
    game: "COD Mobile",
    when: "Coming soon",
    status: "Sample event",
  },
  {
    id: "e3",
    title: "Creator Showcase Night",
    game: "Multi-game",
    when: "Coming soon",
    status: "Sample event",
  },
] as const;

export const NAV_ITEMS = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/discover", label: "Discover", icon: "compass" },
  { href: "/live", label: "Live Streams", icon: "radio" },
  { href: "/communities", label: "Communities", icon: "users" },
  { href: "/messages", label: "Messages", icon: "message" },
  { href: "/tournaments", label: "Tournaments", icon: "trophy" },
  { href: "/marketplace", label: "Marketplace", icon: "store" },
] as const;
