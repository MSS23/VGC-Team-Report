# Research synthesis — run 28-12-26

Wave 1 was 7 agents, not the scripted 13. Reason, stated plainly: `.swarm/`
shows R1–R8 have each run roughly ten times with the same competitor set, and
the board carries **133 `auto-research` tickets, 108 of them unimplemented**.
Research is not the constraint — implementation and review are. The run's own
priority order puts Goal A (drain the board) above Goal B (compound it), so
budget moved to Wave 2. Wave 1 kept the 5 code-quality audits, which feed
implementation directly, plus 2 delta-only research agents.

## Top 5 highest-leverage opportunities

1. **Reconcile the 100 In Review tickets.** Human-only, and the single biggest
   thing available. Unmerged remote branches are down to two, so most prior
   swarm work has reached `main` — a large share of those 100 are shipped and
   waiting on a status flip. VGC-265 and VGC-342 said this when the figure was
   10 and 50. It is now 100.
2. **`teamsheet.gg` (R-A).** A direct "team report builder", live since 10 June
   2026, with a Reg M-D public library, password-protected reports, no-account
   publishing, OG previews and creator pages — **invisible across ten prior
   teardowns**. Three of its live reports print Champions SP under the label
   "EVs" (spreads summing to exactly 66, max exactly 32), which is hard evidence
   nobody else actually models SP. That is our moat, and it is narrower than we
   thought because a closer competitor exists than any prior report recorded.
3. **Pikalytics has moved into our lane (R-A).** A new `/guides` hub including
   `/guides/stat-points` ("SP Guide & EV Converter") and
   `/guides/vgc-team-building` (metadata updated 18 Dec), plus "SpeedIQ speed
   tiers". None of those strings appear in ~60 prior reports.
4. **Showdown may accept PokePaste URLs after all (R-A).** The 14-12 report's
   headline "OVERTURNED 1.1" is itself wrong. If true and the importer is not
   host-allowlisted, the existing read-only share-API ticket (VGC-414) becomes
   "our link pastes straight into Showdown". **A 15-minute human check that could
   reprioritise a whole ticket.** Unverified — do not act on it until checked.
5. **The verified-creator takeover is still unfixed (C4).** `creator_profiles.name`
   is a case-sensitive `TEXT PRIMARY KEY`, reads use `LOWER(name)`, and no unique
   index on `LOWER(name)` was ever added. Carry-over, not new.

## Top 5 quick wins — four of which were implemented tonight

1. ✅ MD_ITEMS retro-ban (C5 #1) — implemented, commit `25c2aad`.
2. ✅ Status tokens below AA (VGC-424) — implemented, `50e5341`.
3. ✅ Team-graphic type badges (VGC-426) — implemented, `6b0f24f`.
4. ✅ Mega guide test staleness (C1 NEW-1) — implemented, `423b675`.
5. ⬜ `/s/[id]`'s new hero is cancelled by a `router.replace` to `/?s=` which
   canonicalises to `/` — about 5,000 URLs (R-B). Not implemented; filed.

## Blockers hit this run

- **PostHog: no credentials.** Skipped for the whole run per the setup rule. No
  error/rage-click/funnel data, so nothing was prioritised on analytics evidence
  and no `[PostHog]` tickets were filed.
- **Vercel: no token, no MCP.** Env vars and invocation logs unreadable, so the
  webhook's remaining env-var question stays open.
- **Reddit and X unreachable.** Reddit blocks Anthropic's crawler at source;
  x.com and smogon.com are proxy-blocked. R-A has **no community quote from the
  last six weeks and did not fabricate one** — brief item 3 simply could not be
  executed.
- **Trainer Hill: three runs, zero findings.** Recommend dropping it from the
  competitor brief.

## Four tickets whose premise was refuted or stale

This is the run's most useful by-product and deserves its own heading, because
it means the board has been sending agents after work that does not exist:

| Ticket | Verdict |
|---|---|
| VGC-421 | **Refuted.** `Promise.race` attaches a rejection handler to every input promise, so the "abandoned poll" cannot raise an `unhandledRejection`. Proven empirically with a harness validated against a real orphan: unhandled count 0. |
| VGC-362 | **Stale.** Already fixed by VGC-396 plus the 14-12 audit. ⚠️ Its stated fix would *regress* VGC-218 — do not act on it when closing. |
| VGC-406 | **Misdiagnosed.** html2canvas-pro ships once; the "duplicate" is a different package (`html2canvas@1.4.1`) that jsPDF declares as an optional dependency and no user ever fetches. Real saving 0 KB, not 43.6 KB. |
| VGC-429 | **Not reproducible** (R-B). The allow-list runs first; 16 real AI-crawler UAs all pass. Re-scope or close. |

Also worth noting: **VGC-354 is closed, for the fifth report running.** Installed
`next` is 16.4.6; GHSA-f3mh ranges 16.0.0–16.4.4, fixed in 16.4.5. Already
applied in commit `6b61e64`. `next` appears zero times in tonight's 33-advisory
audit.

## High-conflict-risk files

Cross-referencing recommendations against `.swarm/main-changed-files.md`:
`src/app/globals.css`, `src/lib/accent-themes.ts` and
`src/components/layout/Navbar.tsx` all appear there and were all edited tonight.
They were serialized (VGC-427 before VGC-424) and fenced per-agent, and the
integrated tree gated green, so no conflict materialised. C3's T2 candidate
(Clerk's `Show` shipping the Pages Router to 4 dashboard routes) touches four
files that are *all* on the list — flagged, not implemented.
