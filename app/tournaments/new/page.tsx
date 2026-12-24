import Link from "next/link";
import { CreateTournamentForm } from "@/components/CreateTournamentForm";
import { requireCurrentProfile } from "@/lib/direct-messages";

export const metadata = { title: "Create tournament" };
export const dynamic = "force-dynamic";

export default async function NewTournamentPage() {
  const me = await requireCurrentProfile().catch(() => null);
  if (!me) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#2a2a2a] bg-[#121212] p-6 text-center">
        <h1 className="text-xl font-bold text-white">Create a tournament</h1>
        <p className="mt-2 text-sm text-[#8a8a8a]">
          Sign in to organize a free-entry tournament for the community.
        </p>
        <Link
          href="/auth/sign-in"
          className="mt-4 inline-block rounded-full bg-[#FF3038] px-5 py-2.5 text-sm font-bold text-white"
        >
          Sign in
        </Link>
      </div>
    );
  }
  return <CreateTournamentForm />;
}
