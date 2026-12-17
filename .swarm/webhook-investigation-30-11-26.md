# Linear webhook health check — run 30-11-26

Handler: `src/app/api/webhooks/linear/route.ts` (App Router, `runtime = "nodejs"`,
`dynamic = "force-dynamic"`). Audited inline (no subagent spent).

## Step 0C checklist — all pass

| Check | Result |
|---|---|
| Secret from `process.env.LINEAR_WEBHOOK_SIGNING_SECRET` | ✅ line 34 (legacy `LINEAR_WEBHOOK_SECRET` fallback on 35 — VGC-236 tracks removal) |
| No literal secret in source | ✅ nothing hardcoded anywhere in repo (grep clean) |
| Raw body read before JSON parse | ✅ `await request.text()` line 26; `JSON.parse` only at line 62, after verification |
| `linear-signature` header, HMAC-SHA256 hex | ✅ lines 40–52 |
| Constant-time compare | ✅ `timingSafeEqual` with an explicit length guard (lines 53–58) |
| 200 valid / 401 invalid / 400 missing header | ✅ lines 92 / 59 / 44 |
| 401 when signing secret unset (fails closed) | ✅ lines 36–38 |
| 200 for unknown event types | ✅ falls through to line 92 |
| Setup-time verification ping tolerated | ✅ empty body short-circuits at 29–31; `url_verification` challenge echoed at 88–90 |
| No secret / signature / PII logging | ✅ catch block logs `e.name` only (line 95) |
| Exports POST | ✅ (plus a 405 GET with `Allow: POST`) |

Replay protection is present (±60 s `webhookTimestamp` window, lines 81–86) and
deliberately answers a stale payload with 200 rather than 401 — the comment
records why: 401 on retries is what drove the original auto-disable, since a
Linear retry carries the ORIGINAL timestamp and can never become fresh.

## Verdict

**No code fix required — the handler is healthy.** This is the third
consecutive clean audit (10-08-26, 16-11-26, 30-11-26). No `VGC-WEBHOOK` commit
this run, because there is nothing in the code left to fix.

## What remains is NOT code, and NOT the swarm's to do

1. **Vercel env var could not be verified.** This container has no
   `VERCEL_TOKEN` and this session has no Vercel MCP server attached (only
   Linear, GitHub, claude-code-remote). So whether
   `LINEAR_WEBHOOK_SIGNING_SECRET` exists in Production, and whether its value
   matches Linear's webhook config, is unknown from here. Per CLAUDE.md and the
   run guardrails, env-var changes are never attempted from the swarm.
2. **Linear dashboard re-enable** is a human UI action.

No new P0 ticket filed: **VGC-213**, **VGC-222** (re-enable after handler fix)
and **VGC-236** (drop the legacy env-var name) already cover the entire
remainder. Filing a fourth would duplicate them — the same conclusion last
run reached.

## Invocation logs

Not retrievable: no Vercel credentials, and no PostHog credentials either
(see `posthog-insights-30-11-26.md`), so neither the route's status-code
history nor exception events could be pulled this run. Unchanged from 16-11-26.
