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

---

# Merge-conflict log — run 07-12-26

- Step 0B: branch cut fresh from `origin/main` @062c22c. ahead=0 behind=0. No merge or rebase needed.
- Step 0B: working tree clean, nothing stashed.

## PR #99 avoidance (the main conflict story of this run)

Draft PR #99 (`swarm-nightly-2026-11-30` → `main`) is open with 17 commits touching 56 source
files, none of it on `main`. Rather than discover conflicts at merge time, this run built an
explicit denylist from `git diff --name-only origin/main...origin/swarm-nightly-2026-11-30`
and handed it to every Wave 2 agent.

**Six tickets were deliberately NOT implemented** because their target files are in PR #99:

| Ticket | Blocking file |
|---|---|
| VGC-363 | `src/app/champions/[pokemon]/MegaLandingContent.tsx` |
| VGC-364 | `src/app/explore/spreads/[species]/page.tsx` |
| VGC-365 part 1 | `src/app/explore/spreads/[species]/page.tsx` |
| VGC-378 | `src/components/social/CommentSection.tsx`, `api/reactions/[shareId]/route.ts` |
| VGC-379 | `src/app/api/share/[id]/collaborators/route.ts` |
| VGC-385–389 root cause | `src/app/api/webhooks/posthog/route.ts` |

VGC-366 and VGC-365 were implemented **partially**, scoped to the files PR #99 does not own.
Each ticket carries a comment naming exactly what remains.

## Known unavoidable conflict

`src/app/changelog/data.ts`. PR #99 adds a top entry numbered **5.34**; `main` already has a
different **5.34**; this run adds **5.35**. All three insert at the top of the same array, so a
conflict is structural. It is a mechanical resolution (keep all three entries, renumber PR #99's
to 5.35 and this run's to 5.36, or whatever order the human merges in).

**Recommended merge order: PR #99 first, then this run's PR.**

## Non-hermetic test, and what the gate does about it

`src/lib/__tests__/discord-webhook.test.ts:146` ("skips silently when the env var is unset")
fails in this container because the swarm preflight exports `DISCORD_BUILDS_WEBHOOK` as a real
env var, which is exactly what the test asserts is absent. Verified both ways:

- with the var set: 21/22 pass
- `env -u DISCORD_BUILDS_WEBHOOK`: 22/22 pass

Neither the test nor `src/lib/discord-webhook.ts` is modified by this run. **This run's gate
therefore runs vitest under `env -u DISCORD_BUILDS_WEBHOOK`** — otherwise every commit would be
rejected for an environmental reason unrelated to its change. This is already tracked as
VGC-377, which is implemented on PR #99.

## GitHub push protection blocked the first push (resolved, no real secret)

The first `git push` was rejected by GitHub push protection:

```
—— Stripe API Key ——
  commit: 9b5b61e
  path: src/lib/security/__tests__/no-hardcoded-secrets.test.ts:447
```

**There was no real credential.** Line 447 was an explanatory *comment* in the hardened
committed-secret guard, and the flagged string was a live-Stripe-style prefix followed by
twenty-four **zeros**. The comment existed precisely to explain why that string could not be
used as a positive test fixture (runs of zeros are in the guard's own PLACEHOLDER list, so a
zero-padded sample proves nothing). GitHub's detector matches the prefix-plus-length shape
regardless of the payload, so the explanation tripped on the thing it was explaining.

**Resolution:** the comment was reworded to describe the shape in prose rather than spell it
out, and a note was added telling the next person not to write such a token out in full even as
an all-zero placeholder. **The push-protection unblock URL was deliberately NOT used** — a
swarm should never whitelist a secret-shaped finding, even a provably fake one, and rewording
costs nothing.

Because the branch had **never been pushed** (origin held nothing — the push was rejected
outright), the offending commit was rewritten rather than patched over: a follow-up commit would
not have helped, since push protection scans every commit in the push, not just the tip.
`git reset --mixed c0c6f8e` followed by re-creating the three affected commits. This is within
the guardrail that permits history rewriting only on a branch never pushed to origin; no
force-push was used, then or later.

Re-verified after the reword, because this test file scans its own source: cold tsc exit 0,
`src/lib/security` 66/66 passing.

A broad scan of every file in the branch diff for other scannable vendor-token shapes
(`ghp_`, `whsec_`, `re_`, `npm_`, `glpat-`, `vercel_blob_rw_`, `AIza`, `xox?-`, `sk-ant-`,
`AKIA`/`ASIA`, PEM bodies) found nothing new — the only hits were the pre-existing
all-letters `whsec_test_not_a_real_one` fixture that is already on `main`, and PEM banners
with no key bodies.
