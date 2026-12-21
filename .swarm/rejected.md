# Rejected / not-implemented — swarm run 21-12-26

## Build-gate rejections: NONE
No change was dropped at the gate. `node scripts/check.mjs --only=lint,typecheck,test,build`
passed on the fully integrated tree before any commit: lint PASS 23.1s, typecheck PASS 14.4s
(cold, `--incremental false`), test PASS 43.4s, build PASS 20.3s.

## Tickets deliberately NOT implemented, with reasons

### VGC-330 — needs a human ruling, not another assertion flip
The ticket itself says so: the 248-EV / 31-vs-32-SP boundary has no authoritative source
reachable from the container (VGC-255) and three prior runs have flipped the assertions back
and forth. Implementing it would continue that loop. **Also appears already resolved**: the
v5.38 changelog entry records the AI reference pages being corrected to "248 EVs or more is
worth the full 32 SP, exactly as the converter has always worked." Needs Manraj to confirm and
close rather than a fourth flip.

### VGC-362 — STALE, and the prescribed fix would have been a REGRESSION
The ticket says to fold `species text[]` into `ensureTable()`. `add-species-column.sql` no
longer exists; what exists is `drop-species-column.sql`, which removed the column and its GIN
index under **VGC-218** because no read path ever used it — leaving pure write amplification on
a 512MB Neon tier. All three `INSERT INTO shares` sites omit `species`. Following the ticket
literally would have resurrected exactly what VGC-218 removed. The agent verified the existing
guard (`src/lib/__tests__/ensure-table.test.ts`) has teeth by temporarily injecting the column
and watching the suite fail. **Nothing to implement — recommend closing as already-resolved.**

### VGC-421 — FALSE TICKET, defect does not reproduce
The premise ("the abandoned poll has no rejection handler") is wrong: `Promise.race` installs a
rejection reaction on every candidate, so a late rejection is absorbed by the already-settled
race promise. Verified three ways — a standalone Node repro (0 unhandled rejections), a control
proving the detector works on a genuinely orphaned promise, and a test driving the real route
under fake timers. **No production code changed.** The test-only regression guard WAS kept and
committed, because a future refactor replacing the race would create the reported bug for real.
Recommend closing as not-a-bug, or re-scoping narrowly to "the swallowed late rejection is
invisible in logs", which is true but is a P3 observability nice-to-have.

### VGC-354 — does not reproduce (third refutation)
`next@16.4.6`, zero Next.js advisories in `npm audit`, no `f3mh` identifier anywhere in the repo
or lockfile. Recommend closing.

### VGC-407 — first half was already shipped
Commit `fb7ee34` (VGC-344) already routed all three render sites through the canonical palette;
no `text-white` remains on any type pill. Only the ticket's second half — the repo-wide
duplicate-map guard — was genuinely outstanding, and that is what landed.

## Deliberately NOT attempted (scope/safety judgement, not failure)

- **R7-B: unblock allow-listed AI crawlers in `src/proxy.ts`.** This widens a bot-protection
  check on a live site. Correct as a reviewed change, wrong as an unattended overnight one, so
  it was filed as a ticket instead of implemented.
- **Reg M-D work** (e.g. `team-photo/validate.ts` missing the 27 M-D species) is held per
  CLAUDE.md until Manraj says ship. Filed, not fixed.
- **`--warning` / `--success` token contrast**: fixing it means editing `globals.css`, which
  would have collided with concurrent agents. Filed as a root-cause ticket.
