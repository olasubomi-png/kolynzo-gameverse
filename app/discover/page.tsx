import Link from "next/link";
import { auth } from "@/lib/auth/server";
import { Users, Film, Radio, Trophy } from "lucide-react";

export const metadata = { title: "Discover" };

export default async function DiscoverPage() {
  const { data: session } = await auth.getSession();
  const signedIn = Boolean(session?.user);

  return (
    <div className="mx-auto max-w-lg space-y-6 pb-24">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-white">Discover</h1>
        <p className="mt-1 text-sm text-[#8a8a8a]">
          Find clips, creators, communities, and tournaments.
        </p>
      </header>

      <Link
        href="/communities"
        className="flex items-center gap-4 rounded-2xl border border-[#FF3038]/35 bg-[#121212] p-4 transition hover:border-[#FF3038]/70"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FF3038]/15 text-[#FF3038]">
          <Users className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-white">Communities</span>
          <span className="text-xs text-[#8a8a8a]">
            Browse groups, join squads, or create your own
          </span>
        </span>
        <span className="text-sm font-semibold text-[#FF3038]">Open</span>
      </Link>

      <Link
        href="/tournaments"
        className="flex items-center gap-4 rounded-2xl border border-[#FF3038]/35 bg-[#121212] p-4 transition hover:border-[#FF3038]/70"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FF3038]/15 text-[#FF3038]">
          <Trophy className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-white">Tournaments</span>
          <span className="text-xs text-[#8a8a8a]">
            Free-entry events, brackets, and leaderboards
          </span>
        </span>
        <span className="text-sm font-semibold text-[#FF3038]">Open</span>
      </Link>

      {signedIn ? (
        <Link
          href="/communities/new"
          className="flex w-full items-center justify-center rounded-full bg-[#FF3038] px-4 py-3 text-sm font-semibold text-white"
        >
          Create a community
        </Link>
      ) : (
        <Link
          href="/auth/sign-in"
          className="flex w-full items-center justify-center rounded-full border border-[#2a2a2a] px-4 py-3 text-sm font-semibold text-white"
        >
          Sign in to create a community
        </Link>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/feed"
          className="flex items-center gap-3 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-4 hover:border-[#FF3038]/40"
        >
          <Film className="h-5 w-5 text-[#FF3038]" />
          <span>
            <span className="block text-sm font-semibold text-white">Feed</span>
            <span className="text-xs text-[#8a8a8a]">Gaming clips</span>
          </span>
        </Link>
        <Link
          href="/live"
          className="flex items-center gap-3 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-4 hover:border-[#FF3038]/40"
        >
          <Radio className="h-5 w-5 text-[#FF3038]" />
          <span>
            <span className="block text-sm font-semibold text-white">Live</span>
            <span className="text-xs text-[#8a8a8a]">Streams soon</span>
          </span>
        </Link>
      </div>
    </div>
  );
}
