import { NextRequest, NextResponse } from "next/server";
import { verifyProviderAccess } from "@/lib/live-streams";

/**
 * Media-server auth callback (e.g. MediaMTX `authMethod: http`).
 *
 * The media server POSTs { action, path, user, password, query } where
 * path is "live/<publicId>" (or just "<publicId>"). MediaMTX sends an
 * empty `password` field and carries the real credentials in `query`
 * ("user=<publicId>&pass=<secret>", verified against MediaMTX v1.23
 * locally), so the stream key is read from the first non-empty of
 * pass/password/streamKey/query. Publish is allowed only for a live
 * stream with a matching key hash; read is allowed while live.
 *
 * If STREAM_AUTH_WEBHOOK_SECRET is set, the callback must present it
 * as `?secret=` in the configured auth URL or an
 * `x-stream-auth-secret` header. See docs/streaming.md.
 */
export async function POST(req: NextRequest) {
  const expectedSecret = process.env.STREAM_AUTH_WEBHOOK_SECRET?.trim();
  if (expectedSecret) {
    const presented =
      req.headers.get("x-stream-auth-secret") ||
      req.nextUrl.searchParams.get("secret") ||
      "";
    if (presented !== expectedSecret) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const body = await req.json().catch(() => ({}));
  const rawAction = typeof body.action === "string" ? body.action : "";
  const action = rawAction === "publish" ? "publish" : "read";

  // MediaMTX sends path like "live/<publicId>"; generic callers may
  // send publicId/streamId directly.
  let publicId = "";
  if (typeof body.publicId === "string") publicId = body.publicId;
  else if (typeof body.streamId === "string") publicId = body.streamId;
  else if (typeof body.path === "string") {
    publicId = body.path.split("/").filter(Boolean).pop() || "";
  } else if (typeof body.user === "string") publicId = body.user;

  const queryPass =
    typeof body.query === "string"
      ? new URLSearchParams(body.query).get("pass")
      : null;
  const streamKey =
    [body.pass, body.password, body.streamKey, queryPass].find(
      (value): value is string =>
        typeof value === "string" && value.length > 0,
    ) ?? null;

  const allowed = await verifyProviderAccess({ publicId, streamKey, action });
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return NextResponse.json({ ok: true });
}
