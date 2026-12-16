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
