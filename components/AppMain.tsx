"use client";

import { usePathname } from "next/navigation";

/**
 * Route-scoped main wrapper. The /feed route is immersive
 * (TikTok-style full-screen video), so it gets no page padding,
 * max-width, or bottom-nav clearance — chrome overlays the video.
 * Every other route keeps the standard padded layout.
 */
export function AppMain({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const immersive = pathname === "/feed";

  if (immersive) {
    return <main className="w-full flex-1 bg-black">{children}</main>;
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-3 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-5 sm:px-4 lg:pb-5">
      {children}
    </main>
  );
}
