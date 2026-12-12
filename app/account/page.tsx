import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getFollowCounts,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import { signOutAction } from "@/app/auth/sign-up/actions";
import { ProfileEditor } from "@/components/ProfileEditor";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    redirect("/auth/sign-in");
  }

  await ensureGamerProfile({
    authUserId: session.user.id,
    email: session.user.email,
    name: session.user.name,
  });
  const profile = await getProfileByAuthUserId(session.user.id);
  const counts = profile
    ? await getFollowCounts(profile.id)
    : { followers: 0, following: 0 };

  return (
    <div className="mx-auto max-w-lg space-y-6 pb-8">
      <header>
        <h1 className="text-2xl font-bold text-white">Your account</h1>
        <p className="mt-1 text-sm text-[#8a8a8a]">
          Edit your public gamer profile. Passwords stay with Neon Auth.
        </p>
      </header>

      <div className="rounded-2xl border border-[#2a2a2a] bg-[#121212] p-5 text-sm">
        <p className="text-[#8a8a8a]">Signed in as</p>
        <p className="font-medium text-white">{session.user.email}</p>
        {profile ? (
          <div className="mt-3 flex flex-wrap gap-3 text-[#c8c8c8]">
            <Link
              href={`/u/${profile.username}`}
              className="font-medium text-[#FF3038] hover:text-white"
            >
              View public profile @{profile.username}
            </Link>
            <span>
              {counts.followers} followers · {counts.following} following
            </span>
          </div>
        ) : (
          <p className="mt-3 text-amber-200">
            Profile table unavailable. Apply migrations in Neon if needed.
          </p>
        )}
      </div>

      {profile ? (
        <ProfileEditor
          initial={{
            displayName: profile.displayName,
            username: profile.username,
            bio: profile.bio || "",
            avatarUrl: profile.avatarUrl || "",
            coverUrl: profile.coverUrl || "",
            isPrivate: profile.isPrivate,
            favoriteGames: profile.favoriteGames,
          }}
        />
      ) : null}

      <form action={signOutAction}>
        <button
          type="submit"
          className="w-full rounded-full border border-[#2a2a2a] bg-[#1a1a1a] px-4 py-2.5 text-sm font-semibold text-white hover:border-[#FF3038]/50"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
