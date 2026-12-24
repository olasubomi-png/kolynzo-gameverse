import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { FollowButton } from "@/components/FollowButton";
import { MessageButton } from "@/components/MessageButton";
import { ShareProfileButton } from "@/components/ShareProfileButton";
import { ProfileContentTabs } from "@/components/ProfileContentTabs";
import {
  ensureGamerProfile,
  getFollowCounts,
  getPendingRequest,
  getProfileByAuthUserId,
  getProfileByUsername,
  isFollowing,
  toPublicView,
} from "@/lib/profiles";
import {
  getReceivedLikesCount,
  listCreatorVideos,
} from "@/lib/videos";
import { defaultDb, sellerActiveListingCount } from "@/lib/marketplace";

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

  const likesCount = await getReceivedLikesCount(profile.id);
  const creatorVideos =
    view.restricted && !isOwner
      ? []
      : await listCreatorVideos(profile.id);
  const canSeeLists = isOwner || !profile.isPrivate || approvedFollower;
  const marketplaceCount = await sellerActiveListingCount(
    defaultDb,
    profile.id
  ).catch(() => 0);

  let followState: "none" | "following" | "requested" = "none";
  if (approvedFollower) followState = "following";
  else if (pending) followState = "requested";

  return (
    <div className="mx-auto max-w-lg pb-24 sm:max-w-xl">
      {/* Cover */}
      <div className="relative -mx-3 h-28 overflow-hidden sm:-mx-4 sm:h-36">
        {view.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={view.coverUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-[#1a1a1a] via-[#121212] to-[#090909]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090909] via-transparent to-black/20" />
      </div>

      {/* Header block */}
      <div className="relative -mt-10 px-1">
        <div className="flex items-end justify-between gap-3">
          <div className="relative">
            <div className="h-[88px] w-[88px] overflow-hidden rounded-full border-[3px] border-[#090909] bg-[#1a1a1a] shadow-lg">
              {view.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={view.avatarUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-3xl font-bold text-[#FF3038]">
                  {view.displayName.slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>
            {/* Online indicator only when we have real presence data — omitted intentionally */}
          </div>

          <div className="mb-1 flex flex-wrap items-center justify-end gap-2">
            {isOwner ? (
              <Link
                href="/account"
                className="rounded-md border border-[#2a2a2a] bg-[#121212] px-4 py-1.5 text-sm font-semibold text-white hover:border-[#FF3038]/50"
              >
                Edit profile
              </Link>
            ) : session?.user ? (
              <>
                <FollowButton
                  username={profile.username}
                  initialState={followState}
                />
                <MessageButton username={profile.username} />
              </>
            ) : (
              <Link
                href="/auth/sign-in"
                className="rounded-md bg-[#FF3038] px-4 py-1.5 text-sm font-semibold text-white"
              >
                Follow
              </Link>
            )}
            <ShareProfileButton
              username={view.username}
              displayName={view.displayName}
            />
          </div>
        </div>

        <div className="mt-3">
          <h1 className="text-xl font-bold tracking-tight text-white">
            {view.displayName}
          </h1>
          <p className="text-sm text-[#8a8a8a]">@{view.username}</p>
          {view.isPrivate ? (
            <span className="mt-1 inline-block rounded border border-[#2a2a2a] px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-[#FF3038]">
              Private
            </span>
          ) : null}
        </div>

        {/* Stats row — TikTok-style */}
        <div className="mt-4 flex items-center gap-5 text-sm">
          {canSeeLists ? (
            <>
              <Link
                href={`/u/${profile.username}/following`}
                className="hover:opacity-80"
              >
                <span className="font-bold text-white">{counts.following}</span>
                <span className="ml-1 text-[#8a8a8a]">Following</span>
              </Link>
              <Link
                href={`/u/${profile.username}/followers`}
                className="hover:opacity-80"
              >
                <span className="font-bold text-white">{counts.followers}</span>
                <span className="ml-1 text-[#8a8a8a]">Followers</span>
              </Link>
            </>
          ) : (
            <>
              <span>
                <span className="font-bold text-white">—</span>
                <span className="ml-1 text-[#8a8a8a]">Following</span>
              </span>
              <span>
                <span className="font-bold text-white">—</span>
                <span className="ml-1 text-[#8a8a8a]">Followers</span>
              </span>
            </>
          )}
          <span>
            <span className="font-bold text-white">{likesCount}</span>
            <span className="ml-1 text-[#8a8a8a]">Likes</span>
          </span>
        </div>

        {/* Bio / games */}
        <div className="mt-3 space-y-2">
          {view.restricted ? (
            <p className="text-sm text-[#8a8a8a]">
              This account is private. Follow to request access.
            </p>
          ) : (
            <>
              {view.bio ? (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#e8e8e8]">
                  {view.bio}
                </p>
              ) : (
                <p className="text-sm text-[#8a8a8a]">No bio yet.</p>
              )}
              {view.favoriteGames.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {view.favoriteGames.map((g) => (
                    <span
                      key={g}
                      className="rounded-full bg-[#151515] px-2.5 py-0.5 text-[11px] text-[#c8c8c8]"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              ) : null}
              <p className="text-[11px] text-[#6a6a6a]">
                Joined {new Date(view.createdAt).toLocaleDateString()}
              </p>
            </>
          )}
        </div>
      </div>

      <ProfileContentTabs
        restricted={view.restricted}
        isOwner={Boolean(isOwner)}
        username={profile.username}
        videos={creatorVideos}
        marketplaceCount={marketplaceCount}
      />
    </div>
  );
}
