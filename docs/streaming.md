# KOLYNZO GAMEVERSE — Live Streaming Architecture (Phase 8)

## What exists now

Phase 8 delivers the streaming **foundation**: stream sessions, Go Live
flow, discovery, viewing page with a real HLS player, live chat, viewer
counts, follower notifications, and hashed per-stream keys.

**Real broadcasting does not work until a media server is configured.**
Until the environment variables below are set, sessions can be created
and chat works, but the UI honestly shows "Not broadcasting" — there is
no placeholder/fake video anywhere.

A mobile website **cannot** capture arbitrary Android gameplay in the
background. Broadcasting phone gameplay requires either OBS/another
RTMP encoder, or the future native Android companion app described
below. Browser webcam streaming is not a substitute and is not offered.

## Architecture (provider-independent)

```
OBS / Android app ──RTMP(S)/SRT/WHIP──▶ Media server (separate process)
                                              │ auth callback
                                              ▼
Viewers ◀──HLS (hls.js/native)────────── Next.js API ──▶ Neon (metadata)
```

- The Next.js app owns users, stream records, lifecycle, hashed stream
  keys, chat, presence and notifications. Neon stores metadata only,
  never video.
- The media server only moves media and is replaceable via environment
  variables. It cannot run inside the Next.js/serverless app: it needs
  a long-lived process with a public IP and open UDP ports.
- Stream path convention: `live/<publicId>`. The public id is not a
  secret; the per-stream key is. Only a SHA-256 hash of the key is
  stored. The plain key is shown to the owning creator exactly once
  (creation or rotation) and never appears in public APIs, pages,
  notifications or logs.
- The media server verifies publish attempts by calling
  `POST /api/live/provider-auth` (MediaMTX HTTP auth format:
  `{action, path, user, pass, query}`). Publish requires a live stream
  plus a key matching the stored hash; read is allowed while live.
  Rotating a key in the Go Live dashboard revokes the old key
  immediately.

## Provider research (December 2026)

| Option | Ingest → Playback | Free tier | Verdict |
| --- | --- | --- | --- |
| **MediaMTX** (self-hosted, MIT) | RTMP/SRT/WHIP → HLS/LL-HLS, WHEP | Software $0; needs a VPS (~€5–6/mo, approval required) or runs free locally for dev | **Recommended.** Multi-streamer paths, HTTP auth callback, tiny footprint, no transcoding (passthrough) |
| SRS (self-hosted, MIT) | RTMP/SRT/WHIP → HLS, WHEP | Software $0 + VPS | Viable alternative; more config, HLS latency tuning |
| Owncast (self-hosted, MIT) | RTMP → HLS | Software $0 + VPS | Rejected: one channel per instance — wrong for a community |
| OvenMediaEngine (AGPL) | RTMP/SRT/WHIP → WebRTC/LL-HLS | Software $0 + bigger VPS | Rejected for now: AGPL obligations + transcoding complexity |
| Mux | RTMP/SRT → HLS | Free plan is on-demand only; live needs pay-as-you-go ($20/mo credit) | Possible later adapter; no WHIP |
| Cloudflare Stream | RTMPS/SRT/WHIP → HLS/WHEP | No free tier ($5/mo minimum) | Possible later adapter; WHIP/WHEP siloed from RTMP/HLS |
| Livepeer Studio | RTMP/WHIP → HLS/WebRTC | Sandbox: 1,000 transcode min, 30 concurrent viewers | Zero-cost demo path only; $100/mo minimum after |
| api.video / Amazon IVS / Dolby OptiView | Various | Sandbox/time-limited/quote-only | Not a free production foundation |

Key gotchas:

- MediaMTX's default config lets anyone publish/read — it **must** be
  locked down with the HTTP auth callback below.
- RTMP (H.264/AAC) → HLS plays everywhere. WebRTC/WHEP playback of an
  RTMP ingest may be silent (AAC vs Opus), so HLS is the baseline
  player; WHEP is a later low-latency upgrade paired with WHIP ingest.
- Safari plays HLS natively; Firefox needs hls.js. The player uses
  hls.js (Apache-2.0) where MSE is available and native HLS otherwise.
- Bandwidth math: 720p at ~3 Mbps ≈ 1.35 GB per viewer-hour. A small
  VPS with ~20 TB traffic covers roughly 14,000 viewer-hours/month.
- Start with a single rendition (720p30, ~3 Mbps, 2s keyframes,
  H.264/AAC). ABR transcoding is a later phase.

Sources: MediaMTX authentication docs
(https://github.com/f2liu/mediamtx/blob/HEAD/docs/2-usage/05-authentication.md),
Mux pricing (https://www.mux.com/pricing), Cloudflare Stream WebRTC
(https://developers.cloudflare.com/stream/webrtc), hls.js
(https://github.com/video-dev/hls.js/), Android foreground service
types (https://developer.android.google.cn/develop/background-work/services/fgs/service-types).
Re-verify pricing at signup/purchase time.

## Configuration required (exact steps for Ola)

1. Apply `migrations/010_live_streaming.sql` manually in Neon
   (additive; also apply `009_direct_messages.sql` if not done yet).
2. Run MediaMTX somewhere with a public address:
   - Free/dev: Docker on a local machine (`docker run --rm -it
     -p 1935:1935 -p 8888:8888 -p 8189:8189/udp bluenviron/mediamtx`)
     for LAN testing with OBS.
   - Production: a small VPS (~€5–6/mo — **needs approval, not yet
     purchased**) with a `live.` subdomain, HTTPS via Caddy/Let's
     Encrypt, firewall opening 1935/tcp (RTMP), 443/tcp (HLS via
     proxy), 8189/udp (WebRTC), optionally 8890/udp (SRT).
3. Configure MediaMTX auth (key lines):

   ```yaml
   authMethod: http
   authHTTPAddress: https://<your-site>/api/live/provider-auth?secret=<STREAM_AUTH_WEBHOOK_SECRET>
   authHTTPExclude:
     - action: api
     - action: metrics
     - action: pprof
   paths:
     "~^live/.+$": {}
   ```

   Also disable unused protocols and set `webrtcAdditionalHosts` to the
   server's public IP/hostname if WHEP is enabled later.
4. Set these environment variables on the website (Vercel), names only
   shown here — never commit values:

   ```bash
   STREAM_PROVIDER=mediamtx
   STREAM_RTMP_INGEST_BASE=rtmp://live.<domain>:1935/live
   STREAM_HLS_PLAYBACK_TEMPLATE=https://live.<domain>/hls/{streamId}/index.m3u8
   STREAM_AUTH_WEBHOOK_SECRET=<long random string>
   STREAM_KEY_PEPPER=<long random string>
   # Optional, for later WHIP/WHEP:
   # STREAM_WHIP_INGEST_TEMPLATE=https://live.<domain>/{streamId}/whip
   # STREAM_WHEP_PLAYBACK_TEMPLATE=https://live.<domain>/{streamId}/whep
   ```

   Note: set `STREAM_KEY_PEPPER` before the first stream is created and
   do not change it afterwards, or existing keys will stop verifying
   (creators can regenerate keys if it ever must change).
5. Redeploy, then test end to end (below) before claiming broadcasting
   works.

Creator flow once configured: Go Live → copy Ingest Server + Stream
Key into OBS (Settings → Stream → Custom) → Start Streaming. The key
format is `<publicId>?user=<publicId>&pass=<secret>`, which the auth
callback verifies against the stored hash.

## Android companion app (future phase)

- Native Kotlin app using **MediaProjection** screen capture +
  MediaCodec hardware H.264/AAC encoding, publishing **RTMP first**
  (mature libraries, e.g. RootEncoder; matches OBS ingest), WHIP as a
  later low-latency option.
- Auth flow: user signs in with their website account → app calls the
  website API to create a stream session → API returns ingest server +
  one-time stream key to the authenticated owner only → app publishes
  to `live/<publicId>` → app calls the end-stream endpoint on stop.
  The app must never embed provider secrets; the per-stream key is the
  only credential and is revocable from the website.
- Android requirements: `FOREGROUND_SERVICE` +
  `FOREGROUND_SERVICE_MEDIA_PROJECTION` permissions, service type
  `mediaProjection` (plus `microphone`/`RECORD_AUDIO` for mic),
  consent dialog every session via `createScreenCaptureIntent()`,
  single-use projection token on Android 14+, `POST_NOTIFICATIONS` on
  Android 13+, handle `MediaProjection.Callback.onStop()` (screen lock
  stops capture on newer Android), Play Console foreground-service
  declaration. Internal game audio via `AudioPlaybackCapture`
  (Android 10+; games may opt out, so mic fallback matters).

## End-to-end broadcast test checklist

1. Migration 010 applied; env vars set; site redeployed.
2. Account A: Go Live, copy ingest server + key into OBS, start
   streaming a test scene.
3. Account B (and a logged-out browser): open `/live`, see the stream
   with LIVE badge and viewer count; open it and confirm real video
   plays with audio, chat messages flow both ways, follow works.
4. Confirm a wrong/rotated stream key is rejected by the media server,
   and a non-owner cannot end the stream or see ingest details.
5. End the stream; confirm discovery removes it, the page shows
   "ended", chat becomes read-only, and followers got exactly one
   notification.
6. Repeat with the Android companion app once it exists (gameplay
   capture, mic/game audio, screen-lock behaviour, network switch).

## Local MediaMTX test (verified 2026-12-24)

MediaMTX v1.23.0 was run locally with the HTTP auth config above
(pointing at a mock callback with the same rules as
`/api/live/provider-auth`) and tested with an ffmpeg test-pattern
publisher, which stands in for OBS:

- Publish with a wrong key: rejected (`authentication failed`).
- Publish with the correct key
  (`rtmp://127.0.0.1:1935/live/<id>?user=<id>&pass=<secret>`):
  accepted; MediaMTX reported the stream online with H264 + AAC.
- HLS playback at
  `http://127.0.0.1:8888/live/<id>/index.m3u8` served a 1280x720@30
  playlist, and a frame extracted from the HLS stream confirmed real
  video end to end through the media server.
- Important payload detail: MediaMTX sends an empty `password`
  field in the auth callback and carries credentials in `query`
  (`user=...&pass=...`). `/api/live/provider-auth` reads the key
  from the query when the password field is empty.
- For local website testing, the env values are e.g.
  `STREAM_RTMP_INGEST_BASE=rtmp://127.0.0.1:1935/live` and
  `STREAM_HLS_PLAYBACK_TEMPLATE=http://127.0.0.1:8888/live/{streamId}/index.m3u8`.
  Note HLS uses a cookie check redirect; browsers and hls.js handle
  it, plain `curl` needs `-L` with a cookie jar.

This verifies the media-server pipeline only. Real broadcasting on
the website still requires migration 010 applied, a reachable
MediaMTX (local Docker for LAN/OBS testing or a VPS for production),
the `STREAM_*` env vars set, and the checklist above with OBS and
two real accounts.
