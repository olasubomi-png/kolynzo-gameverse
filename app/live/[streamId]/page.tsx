import Link from "next/link";
import { LiveStreamClient } from "@/components/LiveStreamClient";
import { requireCurrentProfile } from "@/lib/direct-messages";
import { LiveError, getStreamDetail } from "@/lib/live-streams";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ streamId: string }>;
}) {
  const { streamId } = await params;
  const me = await requireCurrentProfile().catch(() => null);
  const stream = await getStreamDetail(streamId, me).catch(() => null);
  return {
    title: stream ? `${stream.title} — Live` : "Live Stream",
  };
}

export default async function LiveStreamPage({
  params,
}: {
  params: Promise<{ streamId: string }>;
}) {
  const { streamId } = await params;
  const me = await requireCurrentProfile().catch(() => null);

  let stream = null;
  let setupRequired = false;
  try {
    stream = await getStreamDetail(streamId, me);
  } catch (err) {
    if (err instanceof LiveError && err.code === "migration_required") {
      setupRequired = true;
    } else {
      throw err;
    }
  }

  if (setupRequired || !stream) {
    return (
      <div className="mx-auto max-w-md space-y-3 px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-white">
          {setupRequired ? "Live streaming setup is almost ready" : "Stream unavailable"}
        </h1>
        <p className="text-sm leading-relaxed text-[#8a8a8a]">
          {setupRequired
            ? "Database migration 010 still needs to be applied before streams can be watched."
            : "This stream doesn't exist, has been removed, or isn't available to your account."}
        </p>
        <Link
          href="/live"
          className="inline-block text-sm font-semibold text-[#FF3038] hover:text-white"
        >
          Browse live streams
        </Link>
      </div>
    );
  }

  return <LiveStreamClient initialStream={stream} signedIn={Boolean(me)} />;
}
