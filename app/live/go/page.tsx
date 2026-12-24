import { redirect } from "next/navigation";
import { GoLiveClient } from "@/components/GoLiveClient";
import { requireCurrentProfile } from "@/lib/direct-messages";
import {
  LiveError,
  getActiveStreamForCreator,
  getStreamingConfig,
} from "@/lib/live-streams";
import type { LiveStreamSummary } from "@/lib/live-types";

export const metadata = { title: "Go Live" };
export const dynamic = "force-dynamic";

export default async function GoLivePage() {
  const me = await requireCurrentProfile().catch(() => null);
  if (!me) {
    redirect("/auth/sign-in");
  }
  let activeStream: LiveStreamSummary | null = null;
  let setupRequired = false;
  try {
    activeStream = await getActiveStreamForCreator(me.id);
  } catch (err) {
    if (err instanceof LiveError && err.code === "migration_required") {
      setupRequired = true;
    } else {
      throw err;
    }
  }
  return (
    <GoLiveClient
      initialActiveStream={activeStream}
      providerConfigured={getStreamingConfig().configured}
      setupRequired={setupRequired}
    />
  );
}
