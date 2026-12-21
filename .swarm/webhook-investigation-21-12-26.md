# Linear webhook health check — 21 Dec 2026 (Step 0C)

## Verdict: ✅ handler code is CORRECT. No code fix required this run.

Handler: `src/app/api/webhooks/linear/route.ts` (106 lines) + 156 lines of tests.

### Step 0C checklist audit — all pass
| Check | Result |
|---|---|
| Secret from `process.env.LINEAR_WEBHOOK_SIGNING_SECRET` | ✅ (legacy `LINEAR_WEBHOOK_SECRET` accepted as fallback) |
| No hardcoded secret in source | ✅ none found |
| Raw body via `await request.text()` before JSON.parse | ✅ line 26 |
| HMAC-SHA256 hex over raw bytes | ✅ line 50-52 |
| Constant-time compare via `timingSafeEqual` | ✅ line 57, with length pre-check (timingSafeEqual throws on length mismatch) |
| 200 valid / 401 invalid / 400 missing header | ✅ |
| 200 for unknown event types | ✅ line 92 falls through to `{ok:true}` |
| Setup-time verification ping / empty body | ✅ line 29-31, plus `url_verification` challenge echo line 88 |
| No secret/signature/PII logging | ✅ catch logs `e.name` only, with a comment explaining why |
| App Router: exports POST + `force-dynamic` | ✅ lines 4, 24; also pins `runtime = "nodejs"` (required for `crypto`) |

### Root cause of the historical auto-disable — already fixed
Commit `13dcffc` *"VGC-WEBHOOK: acknowledge stale Linear payloads with 200 so retries stop failing"*.
The handler used to answer 401 to a signed-but-stale payload. Linear retries with backoff and a
retry carries the ORIGINAL `webhookTimestamp`, so every retry was outside the 60s replay window and
failed permanently — one transient blip escalated into auto-disable. Now acknowledged with 200 and
the event is dropped, which is what actually enforces replay protection.

CLAUDE.md also states this P0 is stale and merged on main since May; not re-verified per that instruction.

### What could NOT be verified from the swarm container (not a code defect)
1. **Vercel env var** — `LINEAR_WEBHOOK_SIGNING_SECRET` presence/value in the Production environment.
   No Vercel MCP and no `VERCEL_TOKEN` in this container. Env-var changes are human-only anyway.
2. **Live delivery** — `https://pokemonvgcteamreport.com/api/webhooks/linear` is unreachable from here:
   the agent proxy rejects the host (`connect_rejected, HTTP 403 — this session's network settings
   don't allow this host`). Both GET and an unsigned POST returned HTTP 000. This is a session
   network-policy restriction, NOT evidence of an outage.

### Human action required (if Linear still reports the webhook disabled)
- Re-enable the webhook in Linear settings, then confirm a delivery succeeds end-to-end.
- Confirm Vercel Production `LINEAR_WEBHOOK_SIGNING_SECRET` matches the secret in Linear's webhook config.
No secret material was read, echoed, or written anywhere during this investigation.
