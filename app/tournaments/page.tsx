import { TournamentsClient } from "@/components/TournamentsClient";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  TournamentError,
  defaultDb,
  listTournaments,
  myTournamentHistory,
} from "@/lib/tournaments";
import type { TournamentHistoryRow, TournamentSummary } from "@/lib/tournament-types";

export const metadata = { title: "Tournaments" };
export const dynamic = "force-dynamic";

export default async function TournamentsPage() {
  const me = await requireCurrentProfile().catch(() => null);
  let tournaments: TournamentSummary[] = [];
  let history: TournamentHistoryRow[] = [];
  let setupRequired = false;
  try {
    tournaments = await listTournaments(defaultDb, {
      viewerId: me?.id ?? null,
      status: "upcoming",
    });
    if (me) history = await myTournamentHistory(defaultDb, me.id);
  } catch (err) {
    if (err instanceof TournamentError && err.code === "migration_required") {
      setupRequired = true;
    } else {
      throw err;
    }
  }
  return (
    <TournamentsClient
      initialTournaments={tournaments}
      initialHistory={history}
      signedIn={Boolean(me)}
      setupRequired={setupRequired}
    />
  );
}
