import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import { CommunityError, getCommunityBySlug } from "@/lib/communities";
import {
  createChannel,
  ensureDefaultChannels,
  listChannels,
  requireChatAccess,
} from "@/lib/community-chat";

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    const { slug } = await ctx.params;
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
        { error: "Join this community to view channels." },
        { status: 403 }
      );
    }

    await ensureDefaultChannels(community.id, meId);
    const channels = await listChannels(community.id);
    return NextResponse.json({ channels });
  } catch (err) {
    if (err instanceof CommunityError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("[channels GET]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Failed to load channels" }, { status: 500 });
  }
}

export async function POST(req: NextRequest, ctx: Ctx) {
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
    const channel = await createChannel({
      communityId: community.id,
      actorId: me.id,
      actorRole: access.role,
      name: String(body.name || ""),
      description: String(body.description || ""),
      channelType:
        body.channelType === "announcements" || body.channelType === "game"
          ? body.channelType
          : "text",
    });
    return NextResponse.json({ channel }, { status: 201 });
  } catch (err) {
    if (err instanceof CommunityError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[channels POST]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Create failed" }, { status: 500 });
  }
}
