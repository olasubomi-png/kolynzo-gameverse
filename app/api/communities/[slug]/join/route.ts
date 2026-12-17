import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import {
  CommunityError,
  getCommunityBySlug,
  joinCommunity,
} from "@/lib/communities";

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(_req: NextRequest, ctx: Ctx) {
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
      return NextResponse.json({ error: "Community not found" }, { status: 404 });
    }
    const state = await joinCommunity({ community, gamerId: me.id });
    return NextResponse.json({ ok: true, state });
  } catch (err) {
    if (err instanceof CommunityError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[join]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Join failed" }, { status: 500 });
  }
}
