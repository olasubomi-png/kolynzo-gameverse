import { Sidebar } from "@/components/Sidebar";
import { TopBar } from "@/components/TopBar";
import { MobileNav } from "@/components/MobileNav";
import { SampleBanner } from "@/components/SampleBanner";
import { Footer } from "@/components/Footer";
import { AuthButtonsServer } from "@/components/AuthButtonsServer";

export function AppShell({ children }: { children: React.ReactNode }) {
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
        <MobileNav />
      </div>
    </div>
  );
}
