import { redirect } from "next/navigation";
import {
  DmError,
  countUnreadMessages,
  listConversations,
  requireCurrentProfile,
} from "@/lib/direct-messages";
import { MessagesInbox } from "@/components/MessagesInbox";

export const metadata = { title: "Messages" };

export default async function MessagesPage() {
  const me = await requireCurrentProfile();
  if (!me) {
    redirect("/auth/sign-in");
  }

  let conversations;
  let unread;
  try {
    [conversations, unread] = await Promise.all([
      listConversations(me.id),
      countUnreadMessages(me.id),
    ]);
  } catch (err) {
    const message =
      err instanceof DmError
        ? err.message
        : "Could not load messages. Try again.";
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-8 text-center text-sm text-red-200">
        {message}
      </div>
    );
  }

  return (
    <MessagesInbox
      initialConversations={conversations}
      initialUnread={unread}
    />
  );
}
