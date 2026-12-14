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

export async function AppShell({ children }: { children: React.ReactNode }) {
  let profileUsername: string | null = null;

  try {
    const { data: session } = await auth.getSession();
    if (session?.user?.id) {
      await ensureGamerProfile({
        authUserId: session.user.id,
        email: session.user.email,
        name: session.user.name,
      });
      const profile = await getProfileByAuthUserId(session.user.id);
      profileUsername = profile?.username ?? null;
    }
  } catch {
    profileUsername = null;
  }

  return (
    <div className="flex min-h-dvh bg-[#090909] text-white">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <SampleBanner />
        <TopBar authSlot={<AuthButtonsServer />} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 sm:px-4">
          {children}
        </main>
        <Footer />
        <MobileNav profileUsername={profileUsername} />
      </div>
    </div>
  );
}
