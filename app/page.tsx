import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Gamepad2,
  Radio,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { SectionHeader } from "@/components/SectionHeader";
import {
  POPULAR_GAMES,
  SAMPLE_COMMUNITIES,
  SAMPLE_CREATORS,
  SAMPLE_EVENTS,
  SAMPLE_FEED,
  SAMPLE_STREAMS,
} from "@/lib/sample-data";
import { auth } from "@/lib/auth/server";

/**
 * Logged-out visitors see the promotional landing page.
 * Authenticated users are sent straight to the gaming feed (server redirect — no flash).
 */
export default async function HomePage() {
  const { data: session } = await auth.getSession();
  if (session?.user) {
    redirect("/feed");
  }

  return (
    <div className="space-y-10 pb-4">
      {/* Hero — signed-out only */}
      <section className="relative overflow-hidden rounded-2xl border border-[#2a2a2a] bg-gradient-to-br from-[#1a1a1a] via-[#121212] to-[#090909] p-6 sm:p-10">
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#FF3038]/15 blur-3xl"
          aria-hidden
        />
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#FF3038]">
          KOLYNZO GAMEVERSE
        </p>
        <h1 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
          Play with your people. Own your universe.
        </h1>
        <p className="mt-3 max-w-xl text-sm text-[#c8c8c8] sm:text-base">
          A premium gaming social platform for streams, communities, tournaments,
          and creators — built for mobile-first gamers.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/auth/sign-up"
            className="inline-flex items-center gap-2 rounded-full bg-[#FF3038] px-5 py-2.5 text-sm font-semibold text-white glow-red hover:bg-[#c41e26]"
          >
            <Zap className="h-4 w-4" aria-hidden />
            Join Now
          </Link>
          <Link
            href="/communities"
            className="inline-flex items-center gap-2 rounded-full border border-[#2a2a2a] bg-[#121212] px-5 py-2.5 text-sm font-semibold text-white hover:border-[#FF3038]/50"
          >
            <Users className="h-4 w-4" aria-hidden />
            Communities
          </Link>
          <Link
            href="/discover"
            className="inline-flex items-center gap-2 rounded-full border border-[#2a2a2a] bg-[#121212] px-5 py-2.5 text-sm font-semibold text-white hover:border-[#FF3038]/50"
          >
            Explore
          </Link>
        </div>
        <p className="mt-4 text-xs text-[#8a8a8a]">
          Tagline: Different games, One passion, One community.
        </p>
      </section>

      {/* Live Now */}
      <section>
        <SectionHeader
          title="Live Now"
          subtitle="Preview cards — not connected to live streams yet"
          href="/live"
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SAMPLE_STREAMS.map((s) => (
            <article
              key={s.id}
              className="card-hover overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#121212]"
            >
              <div className="relative flex h-28 items-center justify-center bg-[#1a1a1a]">
                <Radio className="h-8 w-8 text-[#FF3038]/80" aria-hidden />
                <span className="absolute left-2 top-2 rounded bg-[#FF3038] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                  Sample
                </span>
              </div>
              <div className="p-3">
                <h3 className="line-clamp-2 text-sm font-semibold text-white">
                  {s.title}
                </h3>
                <p className="mt-1 text-xs text-[#8a8a8a]">
                  {s.host} · {s.game}
                </p>
                <p className="mt-1 text-[11px] text-[#c8c8c8]">
                  {s.viewersLabel}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* For You */}
      <section>
        <SectionHeader
          title="For You"
          subtitle="Sample feed posts for layout preview"
        />
        <div className="space-y-3">
          {SAMPLE_FEED.map((item) => (
            <article
              key={item.id}
              className="card-hover rounded-xl border border-[#2a2a2a] bg-[#121212] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#8a8a8a]">
                    {item.author} · {item.game}
                  </p>
                  <h3 className="mt-1 text-sm font-semibold text-white">
                    {item.title}
                  </h3>
                </div>
                <span className="shrink-0 rounded-full border border-[#2a2a2a] px-2 py-0.5 text-[10px] font-medium text-[#FF3038]">
                  {item.tag}
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Popular Games */}
      <section>
        <SectionHeader title="Popular Games" href="/discover" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {POPULAR_GAMES.map((g) => (
            <article
              key={g.id}
              className="card-hover flex items-center gap-3 rounded-xl border border-[#2a2a2a] bg-[#121212] p-3"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1a1a1a] text-[#FF3038]">
                <Gamepad2 className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-white">
                  {g.name}
                </h3>
                <p className="text-xs text-[#8a8a8a]">{g.category}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Communities */}
      <section>
        <SectionHeader
          title="Trending Communities"
          href="/communities"
          subtitle="Sample communities"
        />
        <div className="grid gap-3 sm:grid-cols-2">
          {SAMPLE_COMMUNITIES.map((c) => (
            <article
              key={c.id}
              className="card-hover flex items-center gap-3 rounded-xl border border-[#2a2a2a] bg-[#121212] p-4"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1a1a1a] text-[#FF3038]">
                <Users className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-white">{c.name}</h3>
                <p className="text-xs text-[#8a8a8a]">
                  {c.game} · {c.members}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Creators */}
      <section>
        <SectionHeader
          title="Recommended Creators"
          subtitle="Sample profiles — not registered users"
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SAMPLE_CREATORS.map((u) => (
            <article
              key={u.id}
              className="card-hover rounded-xl border border-[#2a2a2a] bg-[#121212] p-4 text-center"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#FF3038]/40 bg-[#1a1a1a] text-sm font-bold text-[#FF3038]">
                {u.name.slice(0, 2).toUpperCase()}
              </div>
              <h3 className="mt-2 text-sm font-semibold text-white">{u.name}</h3>
              <p className="text-xs text-[#8a8a8a]">{u.focus}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Events */}
      <section>
        <SectionHeader
          title="Upcoming Tournaments"
          href="/tournaments"
          subtitle="Sample tournament cards"
        />
        <div className="space-y-3">
          {SAMPLE_EVENTS.map((e) => (
            <article
              key={e.id}
              className="card-hover flex items-center gap-3 rounded-xl border border-[#2a2a2a] bg-[#121212] p-4"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1a1a1a] text-[#FF3038]">
                <Trophy className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-white">{e.title}</h3>
                <p className="text-xs text-[#8a8a8a]">
                  {e.game} · {e.when}
                </p>
              </div>
              <span className="text-[10px] font-medium uppercase tracking-wide text-[#FF3038]">
                {e.status}
              </span>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
