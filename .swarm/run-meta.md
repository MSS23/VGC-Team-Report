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

---

# Swarm run meta — 2026-11-30 00:16 GMT

- BRANCH: `swarm-nightly-2026-11-30`
- REMOTE_EXISTS: 0 — branch cut fresh from `main` @ e936efc. **PUSHED at pre-flight, so history is published — MERGE-ONLY from here, never rebase, never force-push.**
- Existing PR for this branch: none (checked `list_pull_requests` — repo has **0 open PRs** at run start).
- Baseline gate on a clean checkout of main: cold tsc ✅ 0 errors · build ✅ · **vitest ❌ 1 failed / 1319 passed (140 files)**

## Pre-flight connectivity (probed, not assumed)

| Target | Result |
|---|---|
| `LINEAR_API_KEY` | ✅ present; GraphQL verified (viewer + team states resolve) |
| `DISCORD_BUILDS_WEBHOOK` | ✅ present; webhook GET → 200, `channel_id = 1487202217298493493` ("VGC Team Report Build") — matches the mandated #builds channel |
| `GITHUB_TOKEN` | ✅ GitHub MCP working |
| `POSTHOG_API_KEY` / `POSTHOG_PROJECT_ID` | ❌ absent from the container — all PostHog steps skipped this run (VGC-220) |
| `VERCEL_TOKEN` / Vercel MCP | ❌ neither present (MCP servers attached: Linear, GitHub, claude-code-remote) — no env-var or invocation-log checks possible |
| General web egress | ❌ **allowlisted.** `pokemonvgcteamreport.com`, `pikalytics.com`, `reddit.com` all fail DNS (ENOTFOUND / curl 000). Reachable: `registry.npmjs.org`, `api.linear.app`, `api.github.com`, `discord.com` |

**VGC-255 ("[INFRA] Swarm container egress policy blocks every external data
source", P1) is therefore confirmed still live, not stale.**

## Linear MCP limitation

This session's Linear MCP build exposes no issue CRUD (no `list_issues`,
`get_issue`, `save_issue`, `create_comment`). Only labels, templates,
releases, diffs, notifications. All Linear reads/writes this run go through the
GraphQL API directly with `LINEAR_API_KEY`, which is what
`.claude/scripts/linear.sh` does.

## Board at run start

143 open issues: **64 In Review**, 78 Backlog (all `auto-research`), 1 Todo,
and **0 In Progress**.

Of the 79 Backlog+Todo tickets, 58 are eligible (21 skipped: `no-claude`
non-bugs, mostly user-feedback threads and outbound-marketing asks).

⚠️ **Board-integrity finding for the human:** 64 tickets sit In Review while the
repo has **zero open PRs** — every nightly branch that fed them has been merged
to main. Their code is live. Under the run guardrail the swarm never moves a
ticket to Done, so this run leaves all 64 untouched; clearing them is a human
action. This is the condition VGC-342 and VGC-265 were filed about.

## Deliberate Wave 1 reallocation

The prompt's Wave 1 roster allocates 7 of 13 slots to web research (R1–R7:
competitor teardowns, Reddit/Twitter sentiment, mobile-UX patterns, SEO-vs-live
site, AEO/GEO citation scans). **Every one of those requires egress that this
container does not have** — verified above, not assumed. Dispatching them would
spend 7 of the 25-agent cap to have 7 agents independently rediscover
ENOTFOUND.

Compounding that: the board already carries **78 `auto-research` Backlog
tickets** and `.swarm/` holds 203 prior report files including multiple
existing competitor teardowns, Reddit scrapes and AEO audits. More research
would deepen exactly the backlog-bloat problem VGC-265 and VGC-342 are open
about, against GOAL A (drain the board), which is priority 1.

So Wave 1 runs **4 read-only agents on the code and the board** — the audits
that can actually complete here and that feed implementation directly — and the
freed budget goes to Wave 2 implementation. R1–R7 are not "skipped silently":
they are blocked on VGC-255, which is already filed at P1.

---

## Outcome — run 30-11-26

**17 commits on `swarm-nightly-2026-11-30`. 0 pushes to `main`** — `origin/main` is
byte-identical at `e936efc` from run start to run end.

Every push used the guarded explicit refspec `git push origin "$BRANCH:refs/heads/$BRANCH"`
behind the branch-guard check. No force-push, no rebase after the branch was
published, no merge into `main`.

### Commits

| SHA | Subject |
|---|---|
| `2cf5f55` | fix: hermetic discord-webhook test (unblocked the run's own gate) |
| `4e9412e` | swarm: pre-flight notes |
| `60a55cd` | swarm: Wave 1 research reports |
| `93c4a9d` | VGC-355 + VGC-357: tagged EmailResult, retry loop, email out of logs |
| `c2a5f35` | VGC-345 + VGC-358: collaborator fork fidelity, readers converged |
| `fb7ee34` | VGC-344: type pills derive from the canonical palette |
| `803df92` | VGC-346: orphan-page links + the missing spreads index |
| `614d59d` | VGC-361: coverage charts + comments translated |
| `469eeaf` | VGC-349: /tools/ev-to-sp Reg M-C copy |
| `b74277e` | VGC-353: Trick Room regression tests |
| `a0d21e3` | fix: soft-delete authz hole + user-search oracle |
| `f529d71` | fix: Discord replay freshness + session id out of URLs |
| `e934028` | fix: safe-storage "null" crash + PostHog body typing + dead code |
| `57e8f64` | swarm: run notes |
| `3844adb` | swarm: Updates page v5.34 |
| `d6cd9d2` | swarm: Discord 403/1010 user-agent gotcha |

### Budget

**13 of the 25 agent cap.** 4 read-only (board triage, security, dead-code/TS,
SEO+a11y+commit review) and 9 implementation.

Underspent on purpose, for two reasons that are evidence-based rather than
cautious: 7 of the prompt's Wave 1 slots require web egress this container does
not have (probed, see pre-flight), and the board already carries 78
`auto-research` tickets against the exact bloat VGC-265/VGC-342 are filed
about. The budget went to shipping.

### Gate at end of run

cold `tsc --noEmit --incremental false` **0 errors** · vitest **1440/1440,
147 files** (from 1320/140 at run start, +120 tests) · `next build` **136/136
static pages** · eslint **0 errors** across all 54 changed files (1 pre-existing
`<img>` warning).

### Linear

**Implemented → In Review** (13): VGC-344, VGC-345, VGC-346, VGC-349, VGC-353,
VGC-355, VGC-357, VGC-358, VGC-361, plus VGC-374/375/376/377 filed for fixes
that had no ticket.

**Commented, state deliberately unchanged** (10): VGC-354, VGC-362, VGC-356,
VGC-360, VGC-289, VGC-120 (all six provably already shipped — recommend
closing); VGC-330, VGC-290, VGC-301, VGC-351 (need a human decision).

**Process comments**: VGC-342 (the 49/64 reconciliation), VGC-255 (egress
re-verified), VGC-220 (PostHog gap + the allowlist half it misses), VGC-359
(why it was pulled).

**Filed in Backlog** (13): VGC-363 … VGC-373 with `auto-research`, plus
VGC-378 and VGC-379 for known remainders of work that did land.

**Done transitions: 0.** Verified programmatically across all 33 touched
tickets — no ticket is in Done, and every state matches its expected group.

**PostHog-sourced tickets: 0** — no credentials, and the host is off the
allowlist (VGC-220, VGC-255).

### Delivery

- PR **#99**, DRAFT, `swarm-nightly-2026-11-30` → `main`. Exactly one PR; no
  existing PR for this branch was found at pre-flight or before creation.
- Discord: posted to #builds (`1487202217298493493`), **HTTP 204**, after a
  first attempt failed 403/Cloudflare-1010 on user agent.
- Updates page: 8 items as **v5.34**, appended to the existing November 2026
  section. Prior months untouched.
- Drafts: none produced, so `.swarm/drafts/` is unchanged.

---

# Swarm run meta — 07-12-2026

- Branch: `swarm-nightly-2026-12-07`
- REMOTE_EXISTS at start: 0 (fresh branch, cut from `main` at 062c22c)
- Rebase allowed until first push; after that merge-only.
- Ahead of origin/main: 0 · Behind: 0
- Existing PR for this branch at start: none
- Working tree clean at Step 0B: yes
- PostHog credentials: ABSENT from container env (no POSTHOG_API_KEY / POSTHOG_PROJECT_ID) — PostHog pull skipped, see `.swarm/posthog-insights.md`
- Linear + Discord credentials: present (LINEAR_API_KEY, DISCORD_BUILDS_WEBHOOK)

## Dispatch log

### Board snapshot at Step 1 (via Linear GraphQL, not MCP — see note below)
- In Progress: **0**
- Todo: 1 (VGC-136, `no-claude`, skipped)
- Backlog: 87
- In Review: **77** ← tickets from prior swarm runs the human has not yet merged/closed
- Duplicate: 1

### Linear access note
The attached **Linear MCP server is authenticated to a different workspace** ("Atlaria"/ADV)
and cannot see the VGC team at all (`list_teams` returns only Atlaria; `list_issues` returns
empty). The `LINEAR_API_KEY` env var *does* reach team `VGC` (viewer = Manraj Sidhu), so every
Linear read and write this run goes through the GraphQL API directly, the same path
`.claude/scripts/linear.sh` uses. Worth reconnecting the MCP integration to the right
workspace — a Backlog ticket is filed for this.

### Deliberate deviations from the stored prompt, and why
1. **Wave 1 trimmed from 13 agents to 8.** R1+R2 merged into one competitor teardown,
   R3+R4 into one community-sentiment pass, R6+R7 into one SEO/AEO pass; R5 (mobile share
   patterns) and R8 (a11y audit) dropped. Reasons: `.swarm/` already holds 203 reports from
   prior runs covering this exact ground; a11y is already represented by two concrete,
   actionable tickets (VGC-363, VGC-366) that this run *implements* rather than re-audits;
   and the backlog is 87 deep with 77 In Review, so GOAL B has sharply diminishing returns
   against GOAL A. The freed budget went to Wave 2 implementation.
2. **L0 triage run inline, not delegated.** The full board was read directly, so the
   dispatch costs nothing and the orchestrator keeps complete context. Explicitly permitted
   by the prompt's budget note.
3. **Implementation subagents run `tsc --noEmit --incremental false` + `vitest run`, not
   `next build`.** 12+ concurrent Next builds on one container thrash CPU and risk OOM. The
   authoritative gate is unchanged and never skipped: Step 4's sequential commit loop runs
   the full lint → cold tsc → vitest → build on the *integrated* tree before every single
   commit, which is strictly stronger than each agent building its own isolated tree.
