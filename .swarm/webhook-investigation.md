# Linear webhook health check — run 28-12-26

Handler: `src/app/api/webhooks/linear/route.ts` (App Router, `runtime = "nodejs"`,
`dynamic = "force-dynamic"`). Audited inline — no subagent spent.

## Step 0C checklist — all pass (4th consecutive clean audit)

| Check | Result |
|---|---|
| Secret from `process.env.LINEAR_WEBHOOK_SIGNING_SECRET` | ✅ line 34 (legacy `LINEAR_WEBHOOK_SECRET` fallback on 35 — VGC-236 tracks removal) |
| No literal secret in source | ✅ repo-wide grep clean |
| Raw body read before JSON parse | ✅ `await request.text()` line 26; `JSON.parse` at line 62, after verification |
| `linear-signature` header, HMAC-SHA256 hex | ✅ lines 39–52 |
| Constant-time compare | ✅ `timingSafeEqual` with explicit length guard (54–58) |
| 200 valid / 401 invalid / 400 missing header | ✅ 90 / 59 / 44 |
| 401 when signing secret unset (fails closed) | ✅ 36–38 |
| 200 for unknown event types | ✅ falls through to 90 |
| Setup-time verification ping tolerated | ✅ empty body short-circuits 28–30; `url_verification` challenge echoed 87–89 |
| No secret / signature / PII logging | ✅ catch logs `e.name` only (94) |
| Exports POST, `force-dynamic` | ✅ (plus 405 GET with `Allow: POST`) |

Replay protection present (±60 s `webhookTimestamp` window, 80–86), answering a
stale payload with 200 rather than 401 — the in-code comment records why
(a Linear retry carries the ORIGINAL timestamp and can never become fresh, so
401 on retries is exactly what drove the original auto-disable).

Last code change to this route: `13dcffc VGC-WEBHOOK: acknowledge stale Linear
payloads with 200 so retries stop failing` — already on `main`.

## Verdict: no code fix required. No `VGC-WEBHOOK` commit this run.

## What remains is NOT code and NOT the swarm's to do

1. **Vercel env var unverifiable from here.** No `VERCEL_TOKEN` in this
   container and no Vercel MCP server attached to this session (only Linear,
   GitHub, claude-code-remote, claude-artifacts). Whether
   `LINEAR_WEBHOOK_SIGNING_SECRET` exists in Production and matches Linear's
   webhook config is unknown from here. Per guardrails, env-var changes are
   never attempted from the swarm.
2. **Re-enabling the webhook in Linear settings** is a human UI action.

No new P0 ticket filed: **VGC-213**, **VGC-222** and **VGC-236** already cover
the whole remainder (same conclusion as 16-11, 30-11). A fourth would duplicate.

## Invocation logs

Not retrievable — no Vercel credentials and no PostHog credentials this run.
