import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import {
  ensureGamerProfile,
  ProfileError,
  updateOwnProfile,
} from "@/lib/profiles";

export async function PATCH(req: NextRequest) {
  try {
    const { data: session } = await auth.getSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureGamerProfile({
      authUserId: session.user.id,
      email: session.user.email,
      name: session.user.name,
    });

    const body = await req.json().catch(() => ({}));
    const profile = await updateOwnProfile(session.user.id, {
      displayName: String(body.displayName || ""),
      username: String(body.username || ""),
      bio: body.bio != null ? String(body.bio) : null,
      avatarUrl: body.avatarUrl != null ? String(body.avatarUrl) : null,
      coverUrl: body.coverUrl != null ? String(body.coverUrl) : null,
      isPrivate: Boolean(body.isPrivate),
      favoriteGames: Array.isArray(body.favoriteGames)
        ? body.favoriteGames.map(String)
        : [],
    });

    return NextResponse.json({ profile });
  } catch (err) {
    if (err instanceof ProfileError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[profile PATCH]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}
