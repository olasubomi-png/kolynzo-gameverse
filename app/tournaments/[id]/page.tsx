import Link from "next/link";
import { notFound } from "next/navigation";
import { TournamentDetailClient } from "@/components/TournamentDetailClient";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  TournamentError,
  defaultDb,
  getTournamentDetail,
} from "@/lib/tournaments";

export const metadata = { title: "Tournament" };
export const dynamic = "force-dynamic";

export default async function TournamentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const me = await requireCurrentProfile().catch(() => null);
  let detail;
  try {
    detail = await getTournamentDetail(defaultDb, id, me?.id ?? null);
  } catch (err) {
    if (err instanceof TournamentError && err.code === "migration_required") {
      return (
        <div className="mx-auto max-w-lg rounded-2xl border border-[#FF3038]/40 bg-[#121212] p-6 text-center">
          <h1 className="text-xl font-bold text-white">Tournaments are almost here</h1>
          <p className="mt-2 text-sm text-[#8a8a8a]">
            The tournament system is waiting on a database update (migration 011).
          </p>
          <Link href="/tournaments" className="mt-4 inline-block text-sm font-semibold text-[#FF3038]">
            Back to tournaments
          </Link>
        </div>
      );
    }
    throw err;
  }
  if (!detail) notFound();
  return (
    <TournamentDetailClient
      detail={detail}
      signedIn={Boolean(me)}
      viewerId={me?.id ?? null}
    />
  );
}
