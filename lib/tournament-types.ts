/** Phase 9: shared tournament types (safe to import from client code). */

export const TOURNAMENT_GAMES = [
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

export const MATCH_FORMATS = [
  "Single elimination",
  "Best of 1",
  "Best of 3",
  "Best of 5",
] as const;

export type TournamentStatus = "upcoming" | "ongoing" | "completed" | "cancelled";
export type CompetitionType = "solo" | "team";
export type TournamentVisibility = "public" | "community";
export type EntryStatus = "pending" | "approved" | "rejected" | "withdrawn";
export type MatchStatus =
  | "pending"
  | "ready"
  | "awaiting_confirmation"
  | "disputed"
  | "completed"
  | "bye";

export type TournamentSummary = {
  id: string;
  title: string;
  description: string;
  gameCategory: string;
  competitionType: CompetitionType;
  teamSize: number;
  maxParticipants: number;
  registrationOpensAt: string;
  registrationClosesAt: string;
  startsAt: string;
  coverUrl: string | null;
  visibility: TournamentVisibility;
  communityId: string | null;
  communityName: string | null;
  rules: string;
  matchFormat: string;
  requiresApproval: boolean;
  status: TournamentStatus;
  organizer: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
  participantCount: number;
  pendingCount: number;
  registrationState: "not_open" | "open" | "closed" | "full" | "started" | "completed";
  viewerEntryStatus: EntryStatus | null;
  isOrganizer: boolean;
  championName: string | null;
  runnerUpName: string | null;
  createdAt: string;
};

export type TournamentEntryView = {
  id: string;
  captainId: string;
  captainUsername: string;
  displayName: string;
  teamName: string | null;
  status: EntryStatus;
  seed: number | null;
  members: {
    profileId: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    role: "captain" | "member";
  }[];
  createdAt: string;
};

export type TournamentMatchView = {
  id: string;
  round: number;
  roundName: string;
  position: number;
  entryOneId: string | null;
  entryTwoId: string | null;
  entryOneName: string | null;
  entryTwoName: string | null;
  winnerEntryId: string | null;
  status: MatchStatus;
  scoreOne: number | null;
  scoreTwo: number | null;
  submittedByEntryId: string | null;
  disputeReason: string | null;
  scheduledAt: string | null;
};

export type LeaderboardRow = {
  entryId: string;
  displayName: string;
  captainUsername: string;
  wins: number;
  losses: number;
  points: number;
  placement: "champion" | "runner_up" | null;
};

export type TournamentDetail = {
  tournament: TournamentSummary;
  entries: TournamentEntryView[];
  matches: TournamentMatchView[];
  leaderboard: LeaderboardRow[];
  viewerEntryId: string | null;
};

export type GlobalLeaderboardRow = {
  profileId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  tournamentsPlayed: number;
  wins: number;
  losses: number;
  titles: number;
  points: number;
};

export type TournamentHistoryRow = {
  tournamentId: string;
  title: string;
  gameCategory: string;
  status: TournamentStatus;
  startsAt: string;
  entryStatus: EntryStatus | null;
  displayName: string;
  placement: "champion" | "runner_up" | null;
  isOrganizer: boolean;
  isParticipant: boolean;
};
