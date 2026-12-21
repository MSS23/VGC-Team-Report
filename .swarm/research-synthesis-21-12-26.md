# Research synthesis — swarm run 21-12-26

Thirteen read-only audits (R1–R8, C1–C5). Reports alongside this file.

## Run conditions that shape how much to trust this

- **Egress blocked** (confirms VGC-255). Pikalytics, pokepast.es, Reddit, and our own
  production domain all 403 through the proxy. **But the `WebSearch` tool works**, so
  R1–R7 had a real external source; what they did not have was the ability to render a
  competitor page or scrape a subreddit. Competitor and sentiment claims are
  search-snippet-mediated and tagged `[unverified]` in the reports where thin.
- **PostHog absent.** No rage-click, funnel or error data. Every conversion claim in R3/R5
  is a hypothesis, not a measurement, and no `posthog-signal` tickets exist for this run.
- **Code audits (C1–C5, R6, R8) are unaffected** — they read the repo, which is
  authoritative. Weight them accordingly: where a research report and a code audit
  disagree, the code audit is right.

## Top 5 highest-leverage opportunities

1. **Put the data we already have onto the Mega pages.** (R6-R2, R7-A — independently the
   top content finding of both audits.) 87 prerendered `champions/[pokemon]` pages carry
   ~98 characters of unique prose each, while their own meta description promises "best SP
   spreads, movesets, damage calcs". `species-spreads.ts` is already in the repo. This is a
   data-join, not a content-writing project. → **VGC-430**
2. **Unblock the AI crawlers we already allow-list.** (R7-B.) `robots.txt` plus
   `proxy.ts:48` double-lock `/api/`, so GPTBot/ClaudeBot/PerplexityBot are 403'd despite
   being allow-listed in `bot-detection.ts`. **VGC-414 ships with zero AEO value until this
   is fixed.** Filed, not implemented — it widens bot protection on a live site. → **VGC-429**
3. **An "Open Team Sheet" preset.** (R4-R1, R3.) The sharpest *product* finding of the
   night: creators are genuinely split, with spreads+explanations behind Patreon for some
   and posted free by others. An OTS view serves both instead of picking a side, and OTS is
   an established norm players already understand. Note VGC-418 already proposes exactly
   this — this run adds the evidence for why it matters.
4. **Stateless, DB-free share links.** (R1-1.) Pikalytics encodes the team in the URL: no DB
   row, no retention policy, no cleanup cron. We carry Neon cost and a 03:00 purge for the
   same job, and `url-codec.ts` already exists. Worth scoping against the 512MB tier pressure
   that VGC-218 was about.
5. **Fix the status tokens, then the 45 literals.** (R8-2, VGC-409.) `--warning` (3.03:1) and
   `--success` (3.13:1) fail AA on the light background, so CLAUDE.md's "use semantic tokens"
   and "4.5:1" rules currently contradict each other. Fixing the tokens makes ~45 downstream
   literal fixes collapse into token usage instead of 45 hand-edits. → **VGC-424**, **VGC-425**

## Top 5 quick-win bugs/issues

1. **Type palette drifted a fifth time** — `move-type-style.ts`, failing in *both* themes
   (Grass 1.93:1 light, Dark 2.52:1 dark). Four copies fixed this run; this is the last known
   one. → **VGC-426**
2. **Champions legality contradicts itself on screen** — restricted legendaries are rejected
   outright *and* shown as "Restricted Pokemon (1/2)". → **VGC-428**
3. **`move-names.ts` ships six languages (45.7 KB gz)** to English visitors who never touch
   them; `translateMove` early-returns before reading the tables. → **VGC-431**
4. **Parse warnings never reach a shared report's viewer** — they render only in the
   `isLocalDraft` branch, so the person most misled by a dropped Pokemon sees nothing. Direct
   follow-up to this run's own parser fix. → **VGC-432**
5. **`/tournaments` had no inbound link anywhere in `src/`** despite being sitemapped at
   priority 0.7 — third consecutive audit to flag it. **Fixed this run** (`cfa0e5c`).

## Blockers found

- **VGC-429 blocks VGC-414.** Shipping the read-only share API before unblocking crawlers
  delivers the endpoint to nobody it was built for.
- **VGC-424 blocks the clean version of VGC-425** and of this run's VGC-409 fix. Until the
  tokens clear AA, every component must use light/dark Tailwind pairs instead of tokens,
  which is the convention CLAUDE.md discourages. Doing VGC-425 first means doing it twice.
- **VGC-433 needs one answer from Manraj** — is `NEXT_PUBLIC_FEATURE_PHOTO_IMPORT` set in
  production? That decides whether it is latent or actively degrading M-D imports. Also held
  by the M-D release hold.
- **VGC-290 (product ruling) blocks the substance of VGC-428**, though the
  self-contradiction can be fixed independently of the ruling.
- **VGC-330 is blocked on a human ruling and should not be touched again** until it has one.

## High-conflict-risk files

**None.** The usual check — files that an audit wants changed *and* that moved on `main`
recently — came back empty, because `main`, `dev` and this branch's base were all the same
commit (`9667a5f`) and nothing landed on `main` during the run. `.swarm/main-changed-files.md`
lists 241 paths from the last 7 days, but since the branch base already contains all of them,
they carry no divergence risk for this PR. The real contention this run was *intra-run*
(`src/lib/db.ts`, wanted by two agents), which was serialized at planning time.

## Where this run corrected the board

Five tickets were investigated and found wrong, stale, or mis-titled. Recorded in
`.swarm/rejected.md` and commented onto each ticket:

| Ticket | Verdict |
|---|---|
| VGC-362 | Stale — the prescribed fix would have **regressed VGC-218** |
| VGC-421 | False — `Promise.race` already handles the rejection |
| VGC-354 | Does not reproduce (third time) |
| VGC-393 | Does not reproduce — 37.5 KB chunk counted 7× |
| VGC-406 | Number holds, **title wrong** — jsPDF's `html2canvas` v1, lazy-behind-lazy |
| VGC-407 | First half already shipped by VGC-344 |

That is a meaningful share of the "implementable" backlog that was not implementable. Worth
noting for the next run: tickets filed by earlier swarm runs cite line numbers that go stale
fast, so **verify the defect before implementing** is now the single highest-value instruction
to give an implementation agent — it caught four bad fixes tonight, one of which would have
reintroduced a deliberately-removed defect.

## Process observation for the human

The board has **0 In Progress, 1 Todo, 103 Backlog and 95 In Review**. The 95 In Review are
implemented work waiting on merges, not work waiting on engineers — which matches VGC-265 and
VGC-342, both already filed and both P1. The constraint on this project is review-and-merge
throughput, not implementation throughput. Another night of swarm output does not relieve it;
merging does.
