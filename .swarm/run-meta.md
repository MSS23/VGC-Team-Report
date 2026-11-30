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
