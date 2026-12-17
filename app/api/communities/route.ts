import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  getProfileByAuthUserId,
} from "@/lib/profiles";
import {
  CommunityError,
  createCommunity,
  listCommunities,
} from "@/lib/communities";

export async function GET(req: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    let viewerId: string | null = null;
    if (session?.user?.id) {
      await ensureGamerProfile({
        authUserId: session.user.id,
        email: session.user.email,
        name: session.user.name,
      });
      const me = await getProfileByAuthUserId(session.user.id);
      viewerId = me?.id ?? null;
    }
    const q = req.nextUrl.searchParams.get("q") || undefined;
    const game = req.nextUrl.searchParams.get("game") || undefined;
    const sort =
      req.nextUrl.searchParams.get("sort") === "recent" ? "recent" : "popular";
    const items = await listCommunities({ q, game, sort, viewerId });
    return NextResponse.json({ items });
  } catch (err) {
    console.error("[communities GET]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Failed to load communities" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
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
    const community = await createCommunity({
      ownerId: me.id,
      name: String(body.name || ""),
      slug: String(body.slug || ""),
      description: String(body.description || ""),
      gameCategory: String(body.gameCategory || "General"),
      logoUrl: body.logoUrl ? String(body.logoUrl) : null,
      bannerUrl: body.bannerUrl ? String(body.bannerUrl) : null,
      visibility: body.visibility === "private" ? "private" : "public",
    });
    return NextResponse.json({ community }, { status: 201 });
  } catch (err) {
    if (err instanceof CommunityError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[communities POST]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Create failed" }, { status: 500 });
  }
}
