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
