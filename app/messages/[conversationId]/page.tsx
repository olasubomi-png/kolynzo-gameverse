import { notFound, redirect } from "next/navigation";
import {
  DmError,
  getConversationDetail,
  requireCurrentProfile,
} from "@/lib/direct-messages";
import { DirectChat } from "@/components/DirectChat";

export const metadata = { title: "Chat" };

type Props = { params: Promise<{ conversationId: string }> };

export default async function ConversationPage({ params }: Props) {
  const me = await requireCurrentProfile();
  if (!me) {
    redirect("/auth/sign-in");
  }

  const { conversationId } = await params;
  let detail;
  try {
    detail = await getConversationDetail({
      conversationId,
      meId: me.id,
    });
  } catch (err) {
    if (err instanceof DmError && err.status === 404) {
      // Missing conversation or not a participant — same response either way.
      notFound();
    }
    const message =
      err instanceof DmError
        ? err.message
        : "Could not load this conversation. Try again.";
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-8 text-center text-sm text-red-200">
        {message}
      </div>
    );
  }

  return <DirectChat initialDetail={detail} />;
}
