import Link from "next/link";
import { auth } from "@/lib/auth/server";
import { AuthButtons } from "@/components/AuthButtons";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";

export async function AuthButtonsServer() {
  let initialUser: {
    id?: string;
    name?: string | null;
    email?: string | null;
    image?: string | null;
    username?: string | null;
  } | null = null;

  try {
    const { data: session } = await auth.getSession();
    if (session?.user) {
      await ensureGamerProfile({
        authUserId: session.user.id,
        email: session.user.email,
        name: session.user.name,
      });
      const profile = await getProfileByAuthUserId(session.user.id);
      initialUser = {
        id: session.user.id,
        name: profile?.displayName || session.user.name,
        email: session.user.email,
        image: profile?.avatarUrl || session.user.image || null,
        username: profile?.username || null,
      };
    }
  } catch {
    initialUser = null;
  }

  return <AuthButtons initialUser={initialUser} />;
}
