import { auth } from "@/lib/auth/server";

/**
 * Next.js 16 proxy — protects account routes; homepage and auth pages stay public.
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
    "/((?!_next/static|_next/image|favicon.ico|brand/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
