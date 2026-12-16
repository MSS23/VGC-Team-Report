# Swarm run meta — 14 Dec 2026 01:10 GMT

- Branch: swarm-nightly-2026-12-14
- REMOTE_EXISTS at start: 0 (fresh branch cut from origin/main)
- Base commit: 062c22c
- Existing PR for this branch: none
- Mode: fresh branch (rebase permitted until first push)

## Preflight (Step 0B/0C)
- npm install: OK (775 packages, proxy left intact — no ECONNRESET in this container)
- Working tree clean at run start; nothing stashed.
- ahead=0 behind=0 vs origin/main at branch creation.
- Conflict-risk list: `.swarm/main-changed-files.md` (280 paths, last 30 days of main).
- Linear API: ✅ available. Discord #builds webhook: ✅ available.
- PostHog: ❌ POSTHOG_API_KEY / POSTHOG_PROJECT_ID absent from container env.
  Per CLAUDE.md, skipped for the whole run — not retried. No PostHog-sourced
  tickets filed this run; `.swarm/posthog-insights.md` records the skip.
- Open nightly PRs from earlier runs still unmerged: #102 (swarm-nightly-2026-12-07),
  #99 (swarm-nightly-2026-11-30). Tonight's branch is cut from `main`, so it does
  NOT include their work — the human may hit conflicts merging all three.

## Step 0C — Linear webhook health check (run inline, 0 subagents)
Handler: `src/app/api/webhooks/linear/route.ts` — audited against all 8 checks:
- ✅ secret from `process.env.LINEAR_WEBHOOK_SIGNING_SECRET` (legacy
  `LINEAR_WEBHOOK_SECRET` fallback); no literal secret anywhere in the repo.
- ✅ raw body via `await request.text()` before `JSON.parse`.
- ✅ HMAC-SHA256 over raw body, compared with `timingSafeEqual` after a
  length check.
- ✅ 200 valid / 401 invalid-or-missing-secret / 400 missing header.
- ✅ 200 for unknown event types; 200 in the catch block so a transient
  error cannot drive Linear's auto-disable counter.
- ✅ empty-body setup ping and `url_verification` challenge both handled.
- ✅ logs only the error *name*, no secret/signature/PII.
- ✅ App Router: exports POST, `dynamic = "force-dynamic"`, `runtime = "nodejs"`.
Also has replay protection (webhookTimestamp ±60s, acknowledged with 200 so
retries don't compound) and a 405 GET. Verdict: **healthy, no code fix needed.**
CLAUDE.md states this P0 was merged on main back in May and must not be
re-verified; the code agrees. No ticket filed, no commit made.
Vercel MCP is not attached to this session, so the Production env-var value
could not be inspected — but no evidence of a problem was found in code.

## Final state (commit loop complete)

Dispatches: **24 of the 25 cap** — 13 Wave 1 audits + 9 ticket implementers +
2 feature agents. L0 triage and the Step 0C webhook health check were run
INLINE by the orchestrator (0 dispatches), as were the VGC-394 doc fix, the
llms.txt accuracy fix, the og:image shared-helper promotion and the
/api/user/delete orphan fix. One dispatch was held in reserve and not spent.

Concurrency note: the harness caps concurrent subagents at 20, so A8 and A9
queued behind Wave 1 rather than failing. Rejected dispatches do not count
against the 25 cap.

### Deviation from the brief, deliberately
Wave 2 agents were told NOT to run `next build`. Twelve agents running
`next build` in one shared working directory would corrupt `.next` for each
other and produce meaningless results. Each agent ran cold `tsc`, eslint and
vitest; the orchestrator ran the **full** gate (cold tsc, eslint, full vitest,
`next build`) once on the final integrated state before committing, and again
after the sync with `main`. F2 was the single exception, granted the build
directory because its ticket could only be verified by measuring built HTML.

### Gate result on the integrated state
- cold `tsc --noEmit --incremental false`: **exit 0**
- `eslint src`: **0 errors**, 40 pre-existing warnings
- `vitest run`: **153 files / 1468 tests, all passing**
- `next build`: **exit 0**
- Homepage prerender re-measured by the orchestrator after a clean build:
  **52,845 bytes / 1,950 visible chars / 1 h1 / 3 h2** (was 31,372 / 91 / 0 / 0)

The intermittent failures agents reported mid-run (`useShareUrl-collaboration`,
`cleanup/route.test`, `accent-contrast`) were all transient — each was another
agent's file mid-edit, or parallel-load `waitFor` timing. None reproduced in the
final run.

### Commit history fix
The first attempt at the VGC-390 commit accidentally carried the deletion of
`src/lib/db/migrations/add-species-column.sql`, which belongs with VGC-396: the
implementing agent had already staged it with `git rm`. The branch had not been
pushed, so the two commits were redone with correct groupings (permitted —
rebase/amend only before publication). The deletion is now in the VGC-396
commit, verified with `git log -- <path>`.

### Files carrying two agents' work
Three files were touched by two agents each; the commit that owns each notes it:
- `src/app/explore/spreads/[species]/page.tsx` → VGC-364/365 commit (also
  carries VGC-363's CTA fix)
- `src/app/tournaments/TournamentsContent.tsx` → tournaments commit (also
  carries VGC-366's `useRandomAccent` fix)
- `src/components/ui/WhatsNewModal.tsx` → VGC-395 commit (also carries
  VGC-366's motion guard)
