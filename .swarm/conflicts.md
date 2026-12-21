# Merge-conflict log — swarm run 21-12-26

## Conflicts: NONE

- Branch `swarm-nightly-2026-12-21` was cut fresh from `origin/main` @ `9667a5f`.
  `main`, `dev` and the cut point were all the same commit, and nothing landed on
  `main` during the run, so `BEHIND` stayed 0 throughout. No rebase or merge was needed.
- `REMOTE_EXISTS` was 0 at start (no earlier attempt tonight), so no published history
  existed to reconcile.
- Pre-run working tree was clean; nothing was stashed before the run.
- **Unclaimed changes: none.** Every modified path matched a declared `files_changed`
  in `.swarm/claimed-files.md` (checked with `git status --porcelain -uall`). Nothing
  was stashed during integration.
- **Conflict markers: none.** All 34 changed source files were scanned for
  `^(<<<<<<< |>>>>>>> )` before staging.

## Intra-run file contention — prevented, not resolved

One genuine overlap was detected during planning and serialized rather than hit:
`src/lib/db.ts` was wanted by both VGC-362 and VGC-411, so VGC-362 was dispatched first
and VGC-411 held until it returned. (VGC-362 ultimately changed nothing, so VGC-411 took
the file cleanly.)

`src/lib/utils/__tests__/type-colors.a11y.test.ts` was touched by two agents in sequence
(VGC-407 added the duplicate-map guard; the team-graphic fix then removed its pin entry).
Because they interlock — the second agent's job included deleting the pin the first added —
both landed in a single commit rather than being split misleadingly across two.

## Transient effects of a shared working tree (informational)

Several agents reported cold `tsc` briefly failing on *another* agent's in-flight file
(`SpeedTierChart.tsx(699,28): TS1005`, `useShareUrl.ts(12,1): TS6133`). These were mid-edit
snapshots, not real defects; each cleared once the owning agent finished. The authoritative
gate ran after every agent returned and was clean. Worth knowing for future runs: a shared
tree makes per-agent typechecks noisy, which is why the real gate is central.
