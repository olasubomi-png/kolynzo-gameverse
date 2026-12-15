import { auth } from "@/lib/auth/server";

/**
 * Next.js 16 proxy — page protection only.
 * API routes authenticate themselves; Blob client uploads must reach
 * /api/videos/blob without middleware redirects (those surface as "Failed to fetch").
 */
export default auth.middleware({
  loginUrl: "/auth/sign-in",
  publicRoutes: [
    "/",
    "/discover",
    "/create",
    "/feed",
    "/live",
    "/communities",
    "/events",
    "/marketplace",
    "/messages",
    "/auth/sign-in",
    "/auth/sign-up",
    "/u",
    "/api/auth",
  ],
});

export const config = {
  matcher: [
    /*
     * Match pages only — skip static assets and all /api/* handlers.
     * Video Blob token + publish routes perform their own session checks.
     */
    "/((?!_next/static|_next/image|favicon.ico|brand/|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4|webm|mov)$).*)",
  ],
};
