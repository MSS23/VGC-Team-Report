# Step 0C — Linear webhook health check (07-12-26)

## Handler located
`src/app/api/webhooks/linear/route.ts` (+ tests at `src/app/api/webhooks/linear/__tests__/route.test.ts`).

## Code audit — ALL CHECKS PASS

| Check | Result |
|---|---|
| Secret from `process.env.LINEAR_WEBHOOK_SIGNING_SECRET` | ✅ (legacy `LINEAR_WEBHOOK_SECRET` accepted as fallback) |
| No literal secret in source | ✅ — enforced by `src/lib/security/__tests__/no-hardcoded-secrets.test.ts` |
| Raw body read before JSON parse (`await request.text()`) | ✅ |
| HMAC-SHA256 over raw bytes, hex | ✅ |
| Constant-time compare (`timingSafeEqual`) | ✅ with a length pre-check (timingSafeEqual throws on length mismatch) |
| 200 valid / 401 invalid signature / 400 missing header | ✅ |
| 200 for unknown event types | ✅ (falls through to `{ ok: true }`) |
| Setup-time verification ping / empty body | ✅ returns 200 early; `url_verification` echoes the challenge |
| No secret / signature / PII logging | ✅ catch block logs `e.name` only, deliberately |
| App Router: exports `POST`, `dynamic = 'force-dynamic'` | ✅ also pins `runtime = "nodejs"` |

Extras already in place from an earlier run: replay protection on `webhookTimestamp`
(±60s window) that **acknowledges with 200 rather than 401**, with an in-code comment
explaining that answering 401 to Linear's retries (which carry the original timestamp)
was itself the cause of the auto-disable spiral.

## Conclusion
The handler is healthy in code. `CLAUDE.md` independently records this P0 as stale and
merged on `main` since May, with an explicit instruction not to re-verify it. No code
fix is warranted and **no commit was made for this step**.

## What this run could NOT verify
No Vercel MCP server is attached to this session (MCP servers available: Linear,
claude-code-remote). So neither of these could be checked from the swarm:

- whether `LINEAR_WEBHOOK_SIGNING_SECRET` is present and non-placeholder in the
  Vercel **Production** environment;
- the last 50 invocations of the route and their status codes.

Per the guardrails, env-var changes are never attempted from the swarm. Because the
code audit is clean and `CLAUDE.md` marks the incident closed, this run does **not**
file a P0 env-var ticket — filing one would re-open a ticket the project has already
declared stale. If Linear reports fresh delivery failures, the human should check the
Vercel Production env var against Linear's webhook settings as the first step.

## PostHog cross-reference
Not possible — no PostHog credentials in the container env. See `.swarm/posthog-insights.md`.
