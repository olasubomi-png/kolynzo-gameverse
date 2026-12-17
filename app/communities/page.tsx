import Link from "next/link";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import { COMMUNITY_GAMES, listCommunities } from "@/lib/communities";

export const metadata = { title: "Communities" };

type Props = {
  searchParams: Promise<{ q?: string; game?: string; sort?: string }>;
};

export default async function CommunitiesPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = sp.q?.trim() || "";
  const game = sp.game?.trim() || "";
  const sort = sp.sort === "recent" ? "recent" : "popular";

  const { data: session } = await auth.getSession();
  let viewerId: string | null = null;
  if (session?.user?.id) {
    await ensureGamerProfile({
      authUserId: session.user.id,
      email: session.user.email,
      name: session.user.name,
    });
    const me = await getProfileByAuthUserId(session.user.id);
    viewerId = me?.id ?? null;
  }

  const items = await listCommunities({
    q: q || undefined,
    game: game || undefined,
    sort,
    viewerId,
  });

  return (
    <div className="space-y-5 pb-24">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Communities
          </h1>
          <p className="mt-1 text-sm text-[#8a8a8a]">
            Find your game. Find your people.
          </p>
        </div>
        {session?.user ? (
          <Link
            href="/communities/new"
            className="rounded-full bg-[#FF3038] px-4 py-2 text-sm font-semibold text-white"
          >
            Create community
          </Link>
        ) : (
          <Link
            href="/auth/sign-in"
            className="rounded-full border border-[#2a2a2a] px-4 py-2 text-sm font-semibold text-white"
          >
            Sign in to create
          </Link>
        )}
      </header>

      <form className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search communities…"
          className="flex-1 rounded-full border border-[#2a2a2a] bg-[#121212] px-4 py-2 text-sm text-white outline-none focus:border-[#FF3038]/50"
        />
        <select
          name="game"
          defaultValue={game}
          className="rounded-full border border-[#2a2a2a] bg-[#121212] px-3 py-2 text-sm text-white"
        >
          <option value="">All games</option>
          {COMMUNITY_GAMES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        <select
          name="sort"
          defaultValue={sort}
          className="rounded-full border border-[#2a2a2a] bg-[#121212] px-3 py-2 text-sm text-white"
        >
          <option value="popular">Popular</option>
          <option value="recent">Recently created</option>
        </select>
        <button
          type="submit"
          className="rounded-full border border-[#2a2a2a] px-4 py-2 text-sm font-semibold text-white"
        >
          Filter
        </button>
      </form>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#2a2a2a] bg-[#121212] px-4 py-14 text-center">
          <p className="text-sm font-semibold text-white">No communities yet</p>
          <p className="mt-1 text-xs text-[#8a8a8a]">
            Be the first to create one for your game. No sample communities are
            shown.
          </p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {items.map((c) => (
            <li key={c.id}>
              <Link
                href={`/communities/${c.slug}`}
                className="flex gap-3 rounded-2xl border border-[#2a2a2a] bg-[#121212] p-3 transition hover:border-[#FF3038]/40"
              >
                <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#1a1a1a] text-lg font-bold text-[#FF3038]">
                  {c.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={c.logoUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    c.name.slice(0, 1).toUpperCase()
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-semibold text-white">
                      {c.name}
                    </span>
                    {c.visibility === "private" ? (
                      <span className="rounded border border-[#2a2a2a] px-1 text-[10px] uppercase text-[#8a8a8a]">
                        Private
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-xs text-[#FF3038]">
                    {c.gameCategory}
                  </span>
                  <span className="mt-1 line-clamp-2 text-xs text-[#8a8a8a]">
                    {c.description || "No description yet."}
                  </span>
                  <span className="mt-1 block text-[11px] text-[#6a6a6a]">
                    {c.memberCount} member{c.memberCount === 1 ? "" : "s"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    
      {session?.user ? (
        <div className="fixed inset-x-0 bottom-16 z-30 px-3 lg:hidden">
          <Link
            href="/communities/new"
            className="flex w-full items-center justify-center rounded-full bg-[#FF3038] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-[#FF3038]/25"
          >
            Create community
          </Link>
        </div>
      ) : (
        <div className="fixed inset-x-0 bottom-16 z-30 px-3 lg:hidden">
          <Link
            href="/auth/sign-in"
            className="flex w-full items-center justify-center rounded-full border border-[#2a2a2a] bg-[#121212]/95 px-4 py-3 text-sm font-semibold text-white backdrop-blur"
          >
            Sign in to create a community
          </Link>
        </div>
      )}
</div>
  );
}
