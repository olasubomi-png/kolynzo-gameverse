import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
  getProfileByUsername,
  isFollowing,
  listFollowing,
} from "@/lib/profiles";

type Props = { params: Promise<{ username: string }> };

export default async function Page({ params }: Props) {
  const { username } = await params;
  const profile = await getProfileByUsername(username);
  if (!profile) notFound();

  const { data: session } = await auth.getSession();
  let viewer = null as Awaited<ReturnType<typeof getProfileByAuthUserId>>;
  if (session?.user?.id) {
    await ensureGamerProfile({
      authUserId: session.user.id,
      email: session.user.email,
      name: session.user.name,
    });
    viewer = await getProfileByAuthUserId(session.user.id);
  }

  const isOwner = viewer?.id === profile.id;
  const approved =
    viewer && !isOwner ? await isFollowing(viewer.id, profile.id) : false;
  const canSee = isOwner || !profile.isPrivate || approved;
  if (!canSee) {
    redirect(`/u/${profile.username}`);
  }

  const list = await listFollowing(profile.id);

  return (
    <div className="mx-auto max-w-lg space-y-4 pb-8">
      <header>
        <Link href={`/u/${profile.username}`} className="text-sm text-[#FF3038]">
          ← @{profile.username}
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-white">Following</h1>
      </header>
      <ul className="divide-y divide-[#2a2a2a] rounded-xl border border-[#2a2a2a] bg-[#121212]">
        {list.map((p) => (
          <li key={p.id}>
            <Link
              href={`/u/${p.username}`}
              className="flex items-center gap-3 px-4 py-3 hover:bg-[#1a1a1a]"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1a1a1a] text-sm font-bold text-[#FF3038]">
                {p.displayName.slice(0, 1).toUpperCase()}
              </span>
              <span>
                <span className="block text-sm font-semibold text-white">
                  {p.displayName}
                </span>
                <span className="text-xs text-[#8a8a8a]">@{p.username}</span>
              </span>
            </Link>
          </li>
        ))}
        {list.length === 0 && (
          <li className="px-4 py-8 text-center text-sm text-[#8a8a8a]">
            Not following anyone yet.
          </li>
        )}
      </ul>
    </div>
  );
}
