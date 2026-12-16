import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import {
  countUnreadNotifications,
  listNotifications,
} from "@/lib/notifications";
import { NotificationsClient } from "@/components/NotificationsClient";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const { data: session } = await auth.getSession();
  if (!session?.user?.id) {
    redirect("/auth/sign-in");
  }

  await ensureGamerProfile({
    authUserId: session.user.id,
    email: session.user.email,
    name: session.user.name,
  });
  const me = await getProfileByAuthUserId(session.user.id);
  if (!me) {
    return (
      <div className="py-16 text-center text-sm text-[#8a8a8a]">
        Profile unavailable. Try signing in again.
      </div>
    );
  }

  let items: Awaited<ReturnType<typeof listNotifications>> = [];
  let unread = 0;
  let loadError: string | null = null;
  try {
    [items, unread] = await Promise.all([
      listNotifications(me.id),
      countUnreadNotifications(me.id),
    ]);
  } catch {
    loadError = "Could not load notifications. Apply migration 006 if tables are missing.";
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-8 text-center text-sm text-red-200">
        {loadError}
      </div>
    );
  }

  return (
    <NotificationsClient initialItems={items} initialUnread={unread} />
  );
}
