import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import {
  canViewCommunity,
  getCommunityBySlug,
  getMembership,
  getPendingJoinRequest,
  listJoinRequests,
  listMembers,
} from "@/lib/communities";
import { CommunityJoinButton } from "@/components/CommunityJoinButton";
import { CommunityJoinRequests } from "@/components/CommunityJoinRequests";
import { query } from "@/lib/db";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const community = await getCommunityBySlug(slug);
  if (!community) return { title: "Community not found" };
  return {
    title: community.name,
    description: community.description || `${community.name} on KOLYNZO`,
  };
}

export default async function CommunityPage({ params }: Props) {
  const { slug } = await params;
  const community = await getCommunityBySlug(slug);
  if (!community) notFound();

  const { data: session } = await auth.getSession();
  let meId: string | null = null;
  if (session?.user?.id) {
    await ensureGamerProfile({
      authUserId: session.user.id,
      email: session.user.email,
      name: session.user.name,
    });
    const me = await getProfileByAuthUserId(session.user.id);
    meId = me?.id ?? null;
  }

  const allowed = await canViewCommunity(community, meId);
  if (!allowed) {
    return (
      <div className="mx-auto max-w-lg space-y-4 pb-24 text-center">
        <h1 className="text-2xl font-bold text-white">{community.name}</h1>
        <p className="text-sm text-[#8a8a8a]">
          This community is private. Request to join to see members and details.
        </p>
        <div className="flex justify-center">
          <CommunityJoinButton
            slug={community.slug}
            initialState={
              meId
                ? (await getPendingJoinRequest(community.id, meId))
                  ? "requested"
                  : "none"
                : "none"
            }
            signedIn={Boolean(session?.user)}
          />
        </div>
      </div>
    );
  }

  const membership = meId
    ? await getMembership(community.id, meId)
    : null;
  const pending =
    meId && !membership
      ? await getPendingJoinRequest(community.id, meId)
      : null;

  let joinState: "none" | "member" | "owner" | "requested" = "none";
  if (membership?.role === "owner") joinState = "owner";
  else if (membership) joinState = "member";
  else if (pending) joinState = "requested";

  const members = await listMembers(community.id);
  const owner = members.find((m) => m.role === "owner") || null;
  // Fallback owner lookup if memberships incomplete
  let ownerLabel = owner;
  if (!ownerLabel) {
    try {
      const res = await query(
        `SELECT username, display_name, avatar_url FROM gamer_profiles WHERE id = $1`,
        [community.ownerId]
      );
      const r = res.rows[0];
      if (r) {
        ownerLabel = {
          gamerId: community.ownerId,
          role: "owner",
          joinedAt: community.createdAt,
          username: String(r.username),
          displayName: String(r.display_name),
          avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
        };
      }
    } catch {
      /* ignore */
    }
  }

  const requests =
    membership?.role === "owner" || membership?.role === "admin"
      ? await listJoinRequests(community.id)
      : [];

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-24">
      <div className="overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#121212]">
        <div className="relative h-28 bg-gradient-to-br from-[#1a1a1a] to-[#090909] sm:h-36">
          {community.bannerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={community.bannerUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : null}
        </div>
        <div className="relative px-4 pb-4 pt-0">
          <div className="-mt-8 flex items-end justify-between gap-3">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#121212] bg-[#1a1a1a] text-xl font-bold text-[#FF3038]">
              {community.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={community.logoUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                community.name.slice(0, 1).toUpperCase()
              )}
            </div>
            <CommunityJoinButton
              slug={community.slug}
              initialState={joinState}
              signedIn={Boolean(session?.user)}
            />
          </div>
          <h1 className="mt-3 text-2xl font-bold text-white">{community.name}</h1>
          <p className="text-sm text-[#FF3038]">{community.gameCategory}</p>
          <p className="mt-2 text-sm leading-relaxed text-[#c8c8c8]">
            {community.description || "No description yet."}
          </p>
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-[#8a8a8a]">
            <span>
              {community.memberCount} member
              {community.memberCount === 1 ? "" : "s"}
            </span>
            <span>
              {community.visibility === "private" ? "Private" : "Public"}
            </span>
            <span>
              Created {new Date(community.createdAt).toLocaleDateString()}
            </span>
          </div>
          {ownerLabel ? (
            <p className="mt-2 text-xs text-[#8a8a8a]">
              Owner{" "}
              <Link
                href={`/u/${ownerLabel.username}`}
                className="font-medium text-white hover:text-[#FF3038]"
              >
                @{ownerLabel.username}
              </Link>
            </p>
          ) : null}
        </div>
      </div>

      {membership ? (
        <Link
          href={`/communities/${community.slug}/chat`}
          className="flex w-full items-center justify-center rounded-full bg-[#FF3038] px-4 py-3 text-sm font-semibold text-white"
        >
          Open channels & chat
        </Link>
      ) : null}

      {(membership?.role === "owner" || membership?.role === "admin") &&
      requests.length > 0 ? (
        <CommunityJoinRequests
          slug={community.slug}
          initialItems={requests}
        />
      ) : null}

      <section className="rounded-2xl border border-[#2a2a2a] bg-[#121212] p-4">
        <h2 className="text-sm font-semibold text-white">Members</h2>
        <ul className="mt-3 space-y-2">
          {members.map((m) => (
            <li key={m.gamerId}>
              <Link
                href={`/u/${m.username}`}
                className="flex items-center gap-3 rounded-lg px-1 py-1.5 hover:bg-[#1a1a1a]"
              >
                <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-[#1a1a1a] text-xs font-bold text-[#FF3038]">
                  {m.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={m.avatarUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    m.displayName.slice(0, 1).toUpperCase()
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-white">
                    {m.displayName}
                  </span>
                  <span className="text-xs text-[#8a8a8a]">@{m.username}</span>
                </span>
                <span className="text-[10px] uppercase tracking-wide text-[#6a6a6a]">
                  {m.role}
                </span>
              </Link>
            </li>
          ))}
          {members.length === 0 ? (
            <li className="text-sm text-[#8a8a8a]">No members listed yet.</li>
          ) : null}
        </ul>
      </section>

      <p className="text-center text-xs text-[#6a6a6a]">
        Community chat arrives in Phase 6B.{" "}
        <Link href="/communities" className="text-[#FF3038]">
          Discover more
        </Link>
      </p>
    </div>
  );
}
