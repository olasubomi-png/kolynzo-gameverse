import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import {
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/notifications";

async function requireProfile() {
  const { data: session } = await auth.getSession();
  if (!session?.user?.id) return null;
  await ensureGamerProfile({
    authUserId: session.user.id,
    email: session.user.email,
    name: session.user.name,
  });
  return getProfileByAuthUserId(session.user.id);
}

export async function GET() {
  try {
    const me = await requireProfile();
    if (!me) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const [items, unread] = await Promise.all([
      listNotifications(me.id),
      countUnreadNotifications(me.id),
    ]);
    return NextResponse.json({ items, unread });
  } catch (err) {
    console.error("[notifications GET]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Failed to load notifications" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await requireProfile();
    if (!me) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "read_all") {
      const n = await markAllNotificationsRead(me.id);
      return NextResponse.json({ ok: true, updated: n });
    }

    if (action === "read") {
      const id = String(body.id || "");
      if (!id) {
        return NextResponse.json({ error: "id required" }, { status: 400 });
      }
      const ok = await markNotificationRead({
        recipientId: me.id,
        notificationId: id,
      });
      if (!ok) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    console.error("[notifications POST]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}
