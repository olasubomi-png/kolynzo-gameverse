import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import {
  cancelFollowRequest,
  ensureGamerProfile,
  followOrRequest,
  getProfileByUsername,
  ProfileError,
  unfollowUser,
} from "@/lib/profiles";

export async function POST(req: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const me = await ensureGamerProfile({
      authUserId: session.user.id,
      email: session.user.email,
      name: session.user.name,
    });
    if (!me) {
      return NextResponse.json({ error: "Profile unavailable" }, { status: 503 });
    }

    const body = await req.json().catch(() => ({}));
    const username = String(body.username || "").trim();
    const action = String(body.action || "follow");

    const target = await getProfileByUsername(username);
    if (!target) {
      return NextResponse.json({ error: "Gamer not found" }, { status: 404 });
    }

    if (action === "unfollow" || action === "cancel") {
      await unfollowUser(me.id, target.id);
      await cancelFollowRequest(me.id, target.id);
      return NextResponse.json({ ok: true, state: "none" });
    }

    const state = await followOrRequest(me, target);
    return NextResponse.json({ ok: true, state });
  } catch (err) {
    if (err instanceof ProfileError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[follow]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Follow action failed" }, { status: 500 });
  }
}
