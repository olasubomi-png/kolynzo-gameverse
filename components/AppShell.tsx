import { Sidebar } from "@/components/Sidebar";
import { TopBar } from "@/components/TopBar";
import { MobileNav } from "@/components/MobileNav";
import { SampleBanner } from "@/components/SampleBanner";
import { Footer } from "@/components/Footer";
import { AuthButtonsServer } from "@/components/AuthButtonsServer";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import { countUnreadNotifications } from "@/lib/notifications";
import { countUnreadMessages } from "@/lib/direct-messages";

export async function AppShell({ children }: { children: React.ReactNode }) {
  let profileUsername: string | null = null;
  let signedIn = false;
  let unreadNotifications = 0;
  let unreadMessages = 0;

  try {
    const { data: session } = await auth.getSession();
    if (session?.user?.id) {
      signedIn = true;
      await ensureGamerProfile({
        authUserId: session.user.id,
        email: session.user.email,
        name: session.user.name,
      });
      const profile = await getProfileByAuthUserId(session.user.id);
      profileUsername = profile?.username ?? null;
      if (profile?.id) {
        [unreadNotifications, unreadMessages] = await Promise.all([
          countUnreadNotifications(profile.id),
          countUnreadMessages(profile.id),
        ]);
      }
    }
  } catch {
    profileUsername = null;
    signedIn = false;
    unreadNotifications = 0;
    unreadMessages = 0;
  }

  return (
    <div className="flex min-h-dvh bg-[#090909] text-white">
      <Sidebar unreadNotifications={unreadNotifications} unreadMessages={unreadMessages} />
      <div className="flex min-w-0 flex-1 flex-col">
        <SampleBanner />
        <TopBar
          authSlot={<AuthButtonsServer />}
          unreadNotifications={unreadNotifications}
        />
        <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 sm:px-4">
          {children}
        </main>
        <Footer signedIn={signedIn} profileUsername={profileUsername} />
        <MobileNav profileUsername={profileUsername} signedIn={signedIn} unreadMessages={unreadMessages} />
      </div>
    </div>
  );
}
