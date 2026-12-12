import Link from "next/link";
import { notFound } from "next/navigation";
import { getProfileByUsername, listFollowing } from "@/lib/profiles";

type Props = { params: Promise<{ username: string }> };

export default async function FollowingPage({ params }: Props) {
  const { username } = await params;
  const profile = await getProfileByUsername(username);
  if (!profile) notFound();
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
