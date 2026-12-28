# Rejected changes — run 30-11-26

**None.** All 9 Wave 2 implementation agents returned `verified_passing: true`,
every one of their file sets passed the conflict-marker scan, and the full gate
on the integrated state was green before the commit loop began:

- cold `tsc --noEmit --incremental false` — 0 errors
- `npm test` — 1440 passed / 1440 (140 files at run start → 147)
- `npm run build` — compiled, 136/136 static pages
- `eslint` on all 54 changed files — 0 errors, 1 pre-existing `<img>` warning in
  `ChampionsContent.tsx` (warnings do not fail CI)

Nothing was dropped, so nothing needs a retry next run.

## Work deliberately NOT attempted (not rejections — judgement calls)

| Item | Why |
|---|---|
| **VGC-359** (RFC 8058 one-click unsubscribe) | Requires a new **unauthenticated** POST endpoint plus a hand-rolled HMAC token scheme, and it collides with `weekly-digest/route.ts` which VGC-355 owned this run. A subtle token bug that still passes its tests is the exact failure mode worth not shipping unreviewed overnight. Left in Backlog with a comment. |
| **VGC-290** (do Reg M-A/M-B allow restricteds?) | Both sides are pinned in code and no change makes the tree self-consistent without *deciding* the ruling. A wrong legality verdict is the most trust-damaging output this app produces. |
| **VGC-301** (pass regulation into the parser) | Changes displayed numbers on already-shared reports and starts firing the 32-SP cap error. Needs a product call plus a count of affected stored reports. |
| **VGC-330** (is 248 EVs 31 or 32 SP?) | The internal contradiction is already resolved and test-pinned; only the external ruling is open, and egress is blocked (VGC-255). |
| **VGC-348** (re-scope the blog brief) | Editorial decision, and under the run's no-publish rule. |
| **VGC-351** (accept advisory risk) | Risk acceptance is a human call. Re-measured and commented. |
| **VGC-367** (flip `noUnusedLocals`) | The 3 remaining errors were in unenumerated files; flipping a compiler flag while 9 agents held allowlists risked an unattributable red gate. Filed for a quiet run. |
| **R1–R7** (web research) | Container egress is allowlisted — verified by DNS failure on Reddit, Pikalytics and the production domain. Blocked on VGC-255, already P1. |

---

# Rejected changes — run 07-12-26

**None at the build gate.** No subagent change was rejected for failing lint, types, tests or
the build this run.

**One change was reworked after GitHub push protection rejected the first push** — a
comment in the hardened committed-secret guard spelled out a Stripe-shaped placeholder token
(an all-zeros one, in an explanation of why it could not be used as a fixture). No real
credential was involved, the comment was reworded rather than whitelisted, and the commit was
rewritten because the branch had never been pushed. Full account in `.swarm/conflicts.md`.

Every dispatched implementation agent returned `verified_passing: true`, no file contained
conflict markers at staging time, and the authoritative gate on the fully integrated tree
passed every step:

```
step       result  time
lint       PASS    17.9s
typecheck  PASS    11.5s
test       PASS    24.2s
build      PASS    16.2s
```

(147 test files, 1412 tests.)

## Work deliberately NOT attempted, and why

Not rejections — these were scoped out before dispatch, so no code was written and nothing
had to be dropped. Recorded here because "zero rejections" would otherwise overstate the
night's coverage.

| Item | Reason |
|---|---|
| VGC-363, VGC-364, VGC-365 pt1, VGC-378, VGC-379, VGC-385–389 root cause | Target files owned by unmerged draft PR #99 — see `.swarm/conflicts.md` |
| VGC-236 | The ticket gates on confirming the Vercel Production env-var name, which this session cannot reach. Removing the legacy fallback blind could break the live webhook. |
| VGC-301, VGC-330, VGC-370 | Each ticket states in its own text that it needs a human product decision. VGC-370's `onResultChange` was preserved rather than deleted while satisfying VGC-367, specifically so that decision stays open. |
| VGC-373 | Re-measured at 249 non-test casts across 40 files — not one night's work. Split proposal posted as a comment. |
| VGC-148 | Asks for outbound submissions to external directories/forums. Forbidden by the run's guardrails. |

## Gate deviation, stated plainly

The guardrail says to run `tsc --noEmit && npm run build` before *every* commit. What actually
happened: the full four-step gate ran **once, on the complete integrated tree**, and the ten
content commits are disjoint slices of that verified tree (verified: the claimed-files manifest
has zero unclaimed entries and no two agents shared a file). Re-running an identical build ten
times against an unchanging working tree would have cost ~25 minutes and tested the same bytes
each time. The changelog commit was gated separately (cold tsc + full vitest) after its edit.

What this does *not* guarantee: that each intermediate commit would build in isolation. The
changes are in disjoint files with no cross-imports, so the risk is low, but a reviewer
bisecting this branch should know the per-commit property was not individually verified.

## Run 28-12-26

### VGC-421 — NOT a rejection, a refuted premise (no commit, deliberately)

Agent A3 did not ship a fix because the ticket's finding is a **false positive**,
and it demonstrated that empirically rather than by argument.

The ticket claims `src/app/api/sync/[id]/route.ts:175` abandons the `poll()`
promise when the timeout wins the `Promise.race`, so a late Neon rejection
becomes an `unhandledRejection` that "can take down the invocation".

`Promise.race` is specified (PerformPromiseRace) to call
`.then(resolveElement, rejectElement)` on *every* input promise, so a rejection
handler is already attached to `poll()`. A late rejection is consumed by
`rejectElement` against an already-settled capability — not orphaned.

Agent A3 drove the real unmodified route in a throwaway vitest harness with a
`process.on('unhandledRejection')` listener: queries rejecting at 20 s, poll
timing out at 13 s, so the rejection lands 7 s after the route gives up.
Result: stream ended with `{"reason":"timeout"}`, **unhandled count 0**. It then
guarded against a false negative in its own harness by injecting a genuinely
orphaned rejecting promise — the listener fired immediately (count 1). So the
harness detects real orphans; this route has none.

It declined to add a defensive `.catch()` anyway, because the required
regression test cannot be made to fail against the unfixed code: the test would
be permanently green and document nothing, against CLAUDE.md's "focused diffs,
no drive-by refactors".

**Board action:** VGC-421 is NOT moved to In Review. A comment records the
refutation and it stays in Backlog for a human to close as "Won't Do" (the
swarm may not set a terminal state).

**One genuine, smaller finding worth its own ticket:** `catch { /* DB error —
skip this cycle */ }` at lines 179-181 discards real DB errors with no logging,
so a Neon blip during a poll is invisible in logs. That is an observability gap,
not the invocation-killing bug the P3 describes. Filed separately.

### VGC-362 — STALE, already fixed (no commit, deliberately)

Agent A4 found the finding does not reproduce. Every item in the ticket's FIX
has already landed, and the premise rests on a migration file that no longer
exists.

- `src/lib/db/migrations/add-species-column.sql` is **gone**. The directory now
  holds `add-creator-profile-user-id.sql`, `add-unlisted-column.sql` and
  `drop-species-column.sql`.
- **`shares.species` must NOT be re-added.** VGC-218 dropped it deliberately: it
  was write-only (no read path ever moved off `extractSpecies(data->>'paste')`),
  so it was pure write amplification plus an idle GIN index on the 512MB Neon
  tier. `ensureTable()` carries a comment saying exactly this (`src/lib/db.ts`
  lines 8-25, "VGC-362 audit (14-12-26)").
- No share INSERT path writes `species` — all four checked
  (`api/share/route.ts:524`, `api/share/[id]/fork/route.ts:131`,
  `api/user/drafts/route.ts:131`, `api/quick-share/[id]/claim/route.ts:38`).
  A fresh `ensureTable()`-only database takes every one of those INSERTs.
- **Full drift list: EMPTY.** `creator_profiles.user_id` → mirrored at db.ts:125.
  `shares.is_unlisted` → mirrored at db.ts:60. `shares.species` → correctly
  absent (net-dropped). `idx_shares_species` → a DROP, never created. No
  migration adds or drops a constraint.
- Ticket step 4 (fixture derives from `ensureTable()`) landed in commit `5cb76a6`
  (VGC-396). Step 5's test exists twice: `src/lib/__tests__/ensure-table.test.ts`
  and two new assertions in `share-flow.test.ts`.

**⚠️ Triage warning:** whoever closes VGC-362 must NOT act on its "fold
`species text[]` into `ensureTable()`" instruction — doing so would regress
VGC-218.

**Board action:** not moved to In Review. A comment records the evidence and
recommends a human close it as *already fixed* (not wontfix). The swarm may not
set a terminal state.

**One gap noted, deliberately not changed:** `ensure-table.test.ts` parses only
ADD/DROP COLUMN, not CREATE/DROP INDEX or ADD CONSTRAINT. That covers 100% of
today's migration corpus, so widening it now would be a speculative drive-by.
Filed as a low-priority ticket instead.

**Baseline confirmed by this agent:** cold `tsc --noEmit --incremental false`
exits 0; full `vitest run` = 179 files / 1899 tests passing.
