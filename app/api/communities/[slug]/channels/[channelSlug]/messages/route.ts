import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import { CommunityError, getCommunityBySlug } from "@/lib/communities";
import {
  getChannelBySlug,
  listMessages,
  requireChatAccess,
  sendMessage,
} from "@/lib/community-chat";

type Ctx = { params: Promise<{ slug: string; channelSlug: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  try {
    const { slug, channelSlug } = await ctx.params;
    const community = await getCommunityBySlug(slug);
    if (!community) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const { data: session } = await auth.getSession();
    let meId: string | null = null;
    if (session?.user?.id) {
      await ensureGamerProfile({
        authUserId: session.user.id,
        email: session.user.email,
        name: session.user.name,
      });
      const me = await getProfileByAuthUserId(session.user.id);
      meId = me?.id ?? null;
    }

    const access = await requireChatAccess(community, meId);
    if (!access) {
      return NextResponse.json(
        { error: "Join this community to read messages." },
        { status: 403 }
      );
    }

    const channel = await getChannelBySlug(community.id, channelSlug);
    if (!channel) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }

    const before = req.nextUrl.searchParams.get("before");
    const after = req.nextUrl.searchParams.get("after");
    const messages = await listMessages({
      channelId: channel.id,
      before,
      after,
      limit: 40,
    });
    return NextResponse.json({ messages, channel });
  } catch (err) {
    console.error("[messages GET]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Failed to load messages" }, { status: 500 });
  }
}

export async function POST(req: NextRequest, ctx: Ctx) {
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
    const message = await sendMessage({
      channelId: channel.id,
      authorId: me.id,
      body: String(body.body || ""),
      actorRole: access.role,
      channelType: channel.channelType,
    });
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    if (err instanceof CommunityError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[messages POST]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Send failed" }, { status: 500 });
  }
}
