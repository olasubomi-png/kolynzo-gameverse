import Link from "next/link";

export const metadata = { title: "Live Streams" };

export default function Page() {
  return (
    <div className="space-y-4 pb-4">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-white">Live Streams</h1>
        <p className="mt-1 text-sm text-[#8a8a8a]">
          Phase 1 placeholder route. Full features will connect to Neon Auth
          and live data in a later phase.
        </p>
      </header>
      <div className="rounded-xl border border-[#2a2a2a] bg-[#121212] p-6">
        <p className="text-sm text-[#c8c8c8]">
          This section is ready for real data. Sample content only — nothing here
          is live activity.
        </p>
        <Link
          href="/"
          className="mt-4 inline-block text-sm font-medium text-[#FF3038] hover:text-white"
        >
          Back to Home
        </Link>
      </div>
    </div>
  );
}
