import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  listIncomingFollowRequests,
  ProfileError,
  respondToFollowRequest,
} from "@/lib/profiles";

export async function GET() {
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
      return NextResponse.json({ requests: [] });
    }
    const requests = await listIncomingFollowRequests(me.id);
    return NextResponse.json({ requests });
  } catch (err) {
    console.error("[follow requests GET]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Failed to load requests" }, { status: 500 });
  }
}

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
    const requestId = String(body.requestId || "");
    const decision = String(body.decision || "");
    if (!requestId || !["approve", "reject"].includes(decision)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    await respondToFollowRequest({
      ownerProfileId: me.id,
      requestId,
      approve: decision === "approve",
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof ProfileError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[follow requests POST]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not update request" }, { status: 500 });
  }
}
