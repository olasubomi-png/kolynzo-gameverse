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
    <CreateVideoForm
      creatorId={profile.id}
      creatorUsername={profile.username}
    />
  );
}
