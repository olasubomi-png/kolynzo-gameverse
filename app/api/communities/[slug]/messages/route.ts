import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import { CommunityError, getCommunityBySlug } from "@/lib/communities";
import {
  requireChatAccess,
  softDeleteMessage,
} from "@/lib/community-chat";

type Ctx = { params: Promise<{ slug: string }> };

/** DELETE body: { messageId } — author or staff soft-delete */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  try {
    const { slug } = await ctx.params;
    const { data: session } = await auth.getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    }
    await ensureGamerProfile({
      authUserId: session.user.id,
      email: session.user.email,
      name: session.user.name,
    });
    const me = await getProfileByAuthUserId(session.user.id);
    if (!me) {
      return NextResponse.json({ error: "Profile unavailable" }, { status: 503 });
    }
    const community = await getCommunityBySlug(slug);
    if (!community) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const access = await requireChatAccess(community, me.id);
    if (!access) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = await req.json().catch(() => ({}));
    const messageId = String(body.messageId || "");
    if (!messageId) {
      return NextResponse.json({ error: "messageId required" }, { status: 400 });
    }
    const ok = await softDeleteMessage({
      messageId,
      actorId: me.id,
      actorRole: access.role,
    });
    if (!ok) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof CommunityError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }
}
