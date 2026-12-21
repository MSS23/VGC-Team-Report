# Swarm run meta — 2026-12-21 01:10 GMT

- BRANCH: swarm-nightly-2026-12-21
- REMOTE_EXISTS at start: 0 (fresh branch, cut from origin/main @ 9667a5f)
- Rebase allowed until first push: yes (history unpublished at start)
- EXISTING_PR at start: none
- Base for PR: main (per stored prompt). NOTE: CLAUDE.md states `dev` is the
  long-lived integration branch and main is production; flagged in PR body.
- Session git policy named branch `claude/loving-sagan-kb1xte`; stored prompt
  explicitly specifies the swarm-nightly branch, which is what is used.

## Preflight results (21-12-26)
| Integration | Status |
|---|---|
| Linear (raw API via `LINEAR_API_KEY`) | ✅ works — org "VGC Team Report", team VGC `06531926-…` |
| Linear **MCP** | ❌ **WRONG WORKSPACE** — authenticated to "Atlaria (ADV)", a different project. NOT USED this run. All Linear ops went through the raw GraphQL API so tickets could not land on the wrong board. |
| Discord webhook | ✅ reachable, channel_id `1487202217298493493` ("VGC Team Report Build") — matches the required channel |
| GitHub (`gh`) | ✅ authenticated as MSS23 |
| PostHog | ❌ creds absent — SKIPPED for the whole run, not retried (per CLAUDE.md swarm rule) |
| Vercel | ❌ no token/MCP — env-var verification not possible |
| External egress | ❌ blocked (confirms VGC-255): pikalytics, pokepast.es, reddit, and our own prod domain all 403 via proxy. **WebSearch tool DOES work** — that nuance was passed to all research agents. |

## Deviation from the stored prompt, and why
Subagents were told to verify with **cold `tsc` + targeted vitest**, NOT `npm run build`.
Six agents share ONE working tree and ONE `.next` directory; concurrent `next build` runs
would corrupt each other's output and thrash a constrained container. The full
`tsc --noEmit && next build` gate still runs **centrally in Step 4, per commit, from the
integrated state** — which is the stricter check anyway, since it sees all agents' changes
together rather than each in isolation. No commit lands without that gate passing.

## Updates page — resolved
`src/app/changelog/data.ts`, `ENTRIES: ChangelogEntry[]`, newest-first.
Shape: `{ date: "December 2026", version, title, emoji, highlight?, items: [{type:"new"|"improved"|"fixed", text}] }`.
December 2026 section ALREADY EXISTS (top entry v5.38) ⇒ **append** a new v5.39 entry at the top.
Prose is deliberately end-user facing; internal work is grouped as one "Internal safety work
with no visible change" item. Previous months are never deleted.

## Wave 2 file-overlap control
- `src/lib/db.ts` is wanted by BOTH VGC-362 and VGC-411 ⇒ **serialized**: VGC-362 dispatched first, VGC-411 held until it returns.
- All other Wave 2 tickets verified disjoint before dispatch.
- **VGC-330 deliberately NOT implemented**: the ticket states it needs a human product ruling on the
  248-EV/32-SP boundary, and three prior runs have flipped the assertions back and forth. Implementing
  it would continue the loop, so it is left for Manraj with a comment instead.
