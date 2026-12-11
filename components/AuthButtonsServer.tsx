import { auth } from "@/lib/auth/server";
import { AuthButtons } from "@/components/AuthButtons";

/**
 * Server wrapper: reads Neon Auth session and hydrates the client nav.
 */
export async function AuthButtonsServer() {
  let initialUser: {
    id?: string;
    name?: string | null;
    email?: string | null;
    image?: string | null;
  } | null = null;

  try {
    const { data: session } = await auth.getSession();
    if (session?.user) {
      initialUser = {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image ?? null,
      };
    }
  } catch {
    initialUser = null;
  }

  return <AuthButtons initialUser={initialUser} />;
}
