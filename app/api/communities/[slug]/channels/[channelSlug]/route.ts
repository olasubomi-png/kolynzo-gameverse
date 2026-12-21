import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import { CommunityError, getCommunityBySlug } from "@/lib/communities";
import {
  deleteChannel,
  getChannelBySlug,
  renameChannel,
  requireChatAccess,
} from "@/lib/community-chat";

type Ctx = { params: Promise<{ slug: string; channelSlug: string }> };

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    const { slug, channelSlug } = await ctx.params;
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
    const channel = await getChannelBySlug(community.id, channelSlug);
    if (!channel) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }
    const body = await req.json().catch(() => ({}));
    const updated = await renameChannel({
      channelId: channel.id,
      communityId: community.id,
      actorRole: access.role,
      name: String(body.name || channel.name),
      description:
        body.description !== undefined ? String(body.description) : undefined,
    });
    return NextResponse.json({ channel: updated });
  } catch (err) {
    if (err instanceof CommunityError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  try {
    const { slug, channelSlug } = await ctx.params;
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
    const channel = await getChannelBySlug(community.id, channelSlug);
    if (!channel) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }
    await deleteChannel({
      channelId: channel.id,
      communityId: community.id,
      actorRole: access.role,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof CommunityError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }
}
