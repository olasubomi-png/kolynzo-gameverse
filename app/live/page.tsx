import { LiveStreamsClient } from "@/components/LiveStreamsClient";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  LiveError,
  getStreamingConfig,
  listLiveStreams,
} from "@/lib/live-streams";
import type { LiveStreamSummary } from "@/lib/live-types";

export const metadata = { title: "Live Streams" };
export const dynamic = "force-dynamic";

export default async function LivePage() {
  const me = await requireCurrentProfile().catch(() => null);
  let streams: LiveStreamSummary[] = [];
  let setupRequired = false;
  try {
    streams = await listLiveStreams(me?.id ?? null);
  } catch (err) {
    if (err instanceof LiveError && err.code === "migration_required") {
      setupRequired = true;
    } else {
      throw err;
    }
  }
  return (
    <LiveStreamsClient
      initialStreams={streams}
      initialProviderConfigured={getStreamingConfig().configured}
      setupRequired={setupRequired}
      signedIn={Boolean(me)}
    />
  );
}
