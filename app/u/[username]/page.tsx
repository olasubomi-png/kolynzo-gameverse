import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { FollowButton } from "@/components/FollowButton";
import {
  ensureGamerProfile,
  getFollowCounts,
  getPendingRequest,
  getProfileByAuthUserId,
  getProfileByUsername,
  isFollowing,
  toPublicView,
} from "@/lib/profiles";

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props) {
  const { username } = await params;
  const profile = await getProfileByUsername(username);
  if (!profile) return { title: "Gamer not found" };
  return {
    title: `${profile.displayName} (@${profile.username})`,
    description: profile.isPrivate
      ? `${profile.displayName} on KOLYNZO GAMEVERSE`
      : profile.bio || `${profile.displayName} on KOLYNZO GAMEVERSE`,
  };
}

export default async function PublicProfilePage({ params }: Props) {
  const { username } = await params;
  const profile = await getProfileByUsername(username);
  if (!profile) notFound();

  const { data: session } = await auth.getSession();
  let viewerProfile = null as Awaited<ReturnType<typeof getProfileByAuthUserId>>;
  if (session?.user?.id) {
    await ensureGamerProfile({
      authUserId: session.user.id,
      email: session.user.email,
      name: session.user.name,
    });
    viewerProfile = await getProfileByAuthUserId(session.user.id);
  }

  const isOwner = viewerProfile?.id === profile.id;
  const approvedFollower =
    viewerProfile && !isOwner
      ? await isFollowing(viewerProfile.id, profile.id)
      : false;
  const pending =
    viewerProfile && !isOwner
      ? await getPendingRequest(viewerProfile.id, profile.id)
      : null;

  const view = toPublicView(profile, {
    isOwner: Boolean(isOwner),
    isApprovedFollower: Boolean(approvedFollower),
  });

  const counts = await getFollowCounts(profile.id);
  const canSeeLists = isOwner || !profile.isPrivate || approvedFollower;

  let followState: "none" | "following" | "requested" = "none";
  if (approvedFollower) followState = "following";
  else if (pending) followState = "requested";

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-8">
      <div className="overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#121212]">
        <div className="relative h-36 bg-[#1a1a1a] sm:h-48">
          {view.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={view.coverUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-gradient-to-br from-[#1a1a1a] to-[#090909]">
              <span className="text-xs uppercase tracking-[0.2em] text-[#FF3038]/70">
                KOLYNZO
              </span>
            </div>
          )}
        </div>

        <div className="relative px-4 pb-6 sm:px-6">
          <div className="-mt-12 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-end gap-4">
              <div className="h-24 w-24 overflow-hidden rounded-full border-4 border-[#121212] bg-[#1a1a1a]">
                {view.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={view.avatarUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-[#FF3038]">
                    {view.displayName.slice(0, 1).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="pb-1">
                <h1 className="text-xl font-bold text-white sm:text-2xl">
                  {view.displayName}
                </h1>
                <p className="text-sm text-[#8a8a8a]">@{view.username}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {isOwner ? (
                <Link
                  href="/account"
                  className="rounded-full border border-[#2a2a2a] px-4 py-2 text-sm font-semibold text-white hover:border-[#FF3038]/50"
                >
                  Edit profile
                </Link>
              ) : session?.user ? (
                <FollowButton
                  username={profile.username}
                  initialState={followState}
                />
              ) : (
                <Link
                  href="/auth/sign-in"
                  className="rounded-full bg-[#FF3038] px-4 py-2 text-sm font-semibold text-white"
                >
                  Sign in to follow
                </Link>
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-4 text-sm">
            {canSeeLists ? (
              <>
                <Link
                  href={`/u/${profile.username}/followers`}
                  className="text-[#c8c8c8] hover:text-white"
                >
                  <strong className="text-white">{counts.followers}</strong>{" "}
                  Followers
                </Link>
                <Link
                  href={`/u/${profile.username}/following`}
                  className="text-[#c8c8c8] hover:text-white"
                >
                  <strong className="text-white">{counts.following}</strong>{" "}
                  Following
                </Link>
              </>
            ) : (
              <span className="text-[#8a8a8a]">Follow lists are private</span>
            )}
            <span className="text-[#8a8a8a]">
              Joined {new Date(view.createdAt).toLocaleDateString()}
            </span>
            {view.isPrivate ? (
              <span className="rounded-full border border-[#2a2a2a] px-2 py-0.5 text-xs text-[#FF3038]">
                Private
              </span>
            ) : null}
          </div>

          {view.restricted ? (
            <p className="mt-6 rounded-xl border border-[#2a2a2a] bg-[#1a1a1a] p-4 text-sm text-[#c8c8c8]">
              This profile is private. Send a follow request to see more when the
              owner approves.
            </p>
          ) : (
            <>
              {view.bio ? (
                <p className="mt-4 whitespace-pre-wrap text-sm text-[#c8c8c8]">
                  {view.bio}
                </p>
              ) : (
                <p className="mt-4 text-sm text-[#8a8a8a]">No bio yet.</p>
              )}

              <section className="mt-6">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-[#8a8a8a]">
                  Favourite games
                </h2>
                {view.favoriteGames.length === 0 ? (
                  <p className="mt-2 text-sm text-[#8a8a8a]">None selected.</p>
                ) : (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {view.favoriteGames.map((g) => (
                      <li
                        key={g}
                        className="rounded-full border border-[#2a2a2a] px-3 py-1 text-xs text-white"
                      >
                        {g}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="mt-6 rounded-xl border border-[#2a2a2a] bg-[#1a1a1a] p-4">
                <h2 className="text-sm font-semibold text-white">
                  Gaming activity
                </h2>
                <p className="mt-2 text-sm text-[#8a8a8a]">
                  Activity stats will connect later. Follower counts reflect
                  approved follows only.
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
