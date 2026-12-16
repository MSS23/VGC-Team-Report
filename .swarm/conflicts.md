# Merge conflicts and contention — run 30-11-26

## Git conflicts: none

- Branch cut fresh from `main` @ `e936efc`; `AHEAD=0 BEHIND=0` at pre-flight.
- `REMOTE_EXISTS=0`, so no resumed-branch divergence.
- Conflict-marker scan (`^(<<<<<<< |>>>>>>> )`) across all 54 changed files: clean.
- Zero unclaimed working-tree changes — every modified file was reported by an
  agent, so nothing needed stashing.
- Post-commit sync with `origin/main`: see the outcome section of `run-meta.md`.

File-overlap control worked: two ticket pairs were deliberately merged into one
agent each because they shared a file — VGC-355+VGC-357 (`clerk/route.ts`) and
VGC-358+VGC-345 (`fork/route.ts`) — and VGC-359 was held back entirely because
it collides with VGC-355 on `weekly-digest/route.ts`. No two parallel agents
were ever given the same file, and no agent reported an edit collision.

## Contention that DID occur: shared-working-tree interference

Nine agents sharing one working tree and one `node_modules` interfered with each
other's **verification**, though never with each other's files:

1. **Phantom type errors.** The VGC-361 agent's in-flight i18n edits left
   `TranslationKeys` incomplete for a period, so `tsc` and `next build` failed
   on `CommentSection.tsx` and both coverage charts. **Five** other agents saw
   this and correctly attributed it to a neighbour rather than to their own work
   (reported as 43–45 errors). It cleared when that agent finished.
2. **`next build` lock.** At least three agents hit "Another next build process
   is already running" and passed on retry.
3. **PGlite `beforeAll` timeouts.** Under parallel CPU load, up to 4 Postgres-backed
   suites timed out at 30s (`collaboration-access`, `collaboration/postgres`,
   `quick-share/postgres`, `creator-profile-ownership`). All passed in isolation.
   One agent raised its new suite's hook timeout to 60s for this reason.

**Mitigation used:** four agents independently verified in a throwaway worktree
or `git archive` copy of HEAD plus only their own files. That is the right
instinct and it is worth making the standard instruction for future runs.

**Consequence for trust:** every agent's self-reported gate was measured on a
contended tree, so none of those numbers was taken at face value. The
orchestrator re-ran the full gate on the quiescent integrated state before
committing anything (green: tsc 0, 1440/1440, build 136/136).

One agent's `git archive` verification copy was wiped externally mid-build; it
fell back to the main tree once the interfering errors cleared, and said so.
