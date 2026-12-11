import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { ensureGamerProfile, getProfileByAuthUserId } from "@/lib/profiles";
import { signOutAction } from "@/app/auth/sign-up/actions";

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

  return (
    <div className="mx-auto max-w-lg space-y-6 pb-8">
      <header>
        <h1 className="text-2xl font-bold text-white">Your account</h1>
        <p className="mt-1 text-sm text-[#8a8a8a]">
          Signed in with Neon Auth. Passwords are managed by Neon Auth, not stored
          in gamer profiles.
        </p>
      </header>

      <div className="rounded-2xl border border-[#2a2a2a] bg-[#121212] p-6 space-y-3 text-sm">
        <p>
          <span className="text-[#8a8a8a]">Email</span>
          <br />
          <span className="font-medium text-white">{session.user.email}</span>
        </p>
        <p>
          <span className="text-[#8a8a8a]">Display name</span>
          <br />
          <span className="font-medium text-white">
            {profile?.displayName || session.user.name || "—"}
          </span>
        </p>
        <p>
          <span className="text-[#8a8a8a]">Username</span>
          <br />
          <span className="font-medium text-white">
            {profile?.username || "Profile pending (run SQL migration)"}
          </span>
        </p>
        {profile?.bio ? (
          <p>
            <span className="text-[#8a8a8a]">Bio</span>
            <br />
            <span className="text-white">{profile.bio}</span>
          </p>
        ) : null}
      </div>

      <form action={signOutAction}>
        <button
          type="submit"
          className="w-full rounded-full border border-[#2a2a2a] bg-[#1a1a1a] px-4 py-2.5 text-sm font-semibold text-white hover:border-[#FF3038]/50"
        >
          Sign out
        </button>
      </form>

      <Link href="/" className="block text-center text-sm text-[#FF3038] hover:text-white">
        Back to home
      </Link>
    </div>
  );
}
