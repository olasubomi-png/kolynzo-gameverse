import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { ensureGamerProfile, getProfileByAuthUserId } from "@/lib/profiles";
import { CreateVideoForm } from "@/components/CreateVideoForm";

export const metadata = { title: "Create" };

export default async function CreatePage() {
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
  if (!profile) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center text-sm text-[#8a8a8a]">
        Profile unavailable. Ensure Neon migrations are applied and try again.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link
        href="/live/go"
        className="flex items-center justify-between gap-3 rounded-2xl border border-[#FF3038]/50 bg-[#121212] px-5 py-4 transition hover:border-[#FF3038]"
      >
        <span>
          <span className="block text-sm font-bold text-white">
            ● Go Live
          </span>
          <span className="mt-0.5 block text-xs text-[#8a8a8a]">
            Start a livestream session for your gameplay.
          </span>
        </span>
        <span className="rounded-full bg-[#FF3038] px-4 py-2 text-sm font-bold text-white">
          Start
        </span>
      </Link>
      <CreateVideoForm
        creatorId={profile.id}
        creatorUsername={profile.username}
      />
    </div>
  );
}
