import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { CreateCommunityForm } from "@/components/CreateCommunityForm";

export const metadata = { title: "Create community" };

export default async function NewCommunityPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    redirect("/auth/sign-in");
  }

  return (
    <div className="mx-auto max-w-md space-y-4 pb-24">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FF3038]">
          Communities
        </p>
        <h1 className="mt-1 text-2xl font-bold text-white">Create community</h1>
        <p className="mt-1 text-sm text-[#8a8a8a]">
          You become the owner. Chat comes in a later phase.
        </p>
      </header>
      <CreateCommunityForm />
      <p className="text-center text-sm text-[#8a8a8a]">
        <Link href="/communities" className="text-[#FF3038]">
          Back to discovery
        </Link>
      </p>
    </div>
  );
}
