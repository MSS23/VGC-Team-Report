# ⚠️ UNPUBLISHED DRAFT — R6 SEO copy (21 Dec 2026)

> **STATUS: UNPUBLISHED. NOT APPLIED TO ANY FILE. NOT SENT ANYWHERE.**
> Nothing in this document has been written into `src/`, committed, pushed, deployed, or submitted
> to any directory, search console, forum or third party. It is proposed copy only, for Manraj or
> Wave 2 to accept, edit or bin. Every claim below must be verified against the live format before
> it is published — I could not reach the live site or any primary source beyond WebSearch.
>
> **VGC-148 (submit the site to directories) was explicitly NOT actioned.**

---

## 1. `public/llms.txt` — three additional "Main URLs" lines (Rec R6)

Insert into the existing `## Main URLs` list, after the `/champions` line. Nothing else in the file
changes.

```
- https://pokemonvgcteamreport.com/tools/ev-to-sp — EV ↔ SP converter and full conversion table for Pokémon Champions. The first Stat Point in a stat costs 4 EVs; each additional SP costs 8. Budget: 66 SP total, 32 SP maximum per stat.
- https://pokemonvgcteamreport.com/explore/spreads — Most-used Pokémon across public team reports, linking to a per-species page of the most common EV/SP spreads with natures, items and the reports behind them.
- https://pokemonvgcteamreport.com/blog — Guides and write-ups: Pokémon Champions regulations, SP spreads, how to read a team report, and product updates.
```

---

## 2. Proposed `/tools/speed-tiers` metadata (Rec R3 — page does not exist)

```
TITLE (41 chars + 18-char " | VGC Team Report" suffix = 59):
Pokemon Champions Speed Tiers Reg M-D

DESCRIPTION:
Free Pokémon Champions speed tier chart for Regulation M-D, M-C, M-B and M-A. Level 50
benchmarks for every legal Mega and base form, with Tailwind, Choice Scarf, Trick Room and
paralysis toggles — and your own pasted team dropped into the list.

OG / TWITTER TITLE:
Pokémon Champions Speed Tiers — Reg M-D Level 50 Benchmarks
```

Must be verified before publishing: that the page actually ships every modifier named above. Do not
promise a toggle the page does not have — the existing Mega pages already over-promise
"movesets, damage calcs" they do not render, and that is a finding in tonight's report, not a
pattern to copy.

---

## 3. Replacement `description` for `champions/[pokemon]` (Quick win 8)

Current (`src/app/champions/[pokemon]/page.tsx:71`) promises movesets and damage calcs that are not
on the page:

> `Complete ${displayName} VGC guide for Pokemon Champions ${legalIn}: best SP spreads, movesets, damage calcs, and top competitive teams. ${ability} with ${megaStone}.`

**Option A — honest about today's page (apply if R2 is not done):**

```
`${mega.displayName} in Pokemon Champions ${reg.legalIn}: base stats, ${mega.ability} with ${mega.megaStone}, and public VGC team reports that field it.`
```

**Option B — apply only once R2 has actually shipped the spread data:**

```
`${mega.displayName} VGC guide for Pokemon Champions ${reg.legalIn}: the SP spreads players are actually running, base stats, ${mega.ability} with ${mega.megaStone}, and public team reports featuring it.`
```

Both stay inside the ~155-char SERP budget for the longest `displayName` + `legalIn` combination —
**re-measure for `Mega Crabominable` + "Regulation M-A, M-B, M-C and M-D" before shipping.**

---

## 4. Blog post briefs (Rec R5) — outlines only, not drafts

### (a) "Stat Points in Pokémon Champions: the complete guide"
*Target: gap #4. Intent: informational. Wedge: competitors are factually wrong.*

- The budget: 66 SP total, 32 maximum per stat. Contrast with 510 EVs / 252 per stat.
- The conversion, stated once and correctly: **0 SP = 0 EVs; any non-zero SP = (8 × SP) − 4 EVs at
  level 50.** So 1 SP = 4 EVs, 2 SP = 12, 16 SP = 124, 32 SP = 252.
  - **Correct a live error:** Rotom Picks' calculator states 1 SP = 8 EVs flat. That is wrong for the
    first point in a stat. Name the discrepancy without naming it as a competitor's failure.
  - **Flag an unresolved conflict rather than picking a side:** Game8 says 2 VP per Stat Point;
    ChampDex says 5 VP. **Do not publish a VP figure until a primary source is checked.**
- Why 32/32/2 is one point better than the old 252/252/4.
- The per-stat cap is reached early — walk a worked example.
- Internal links: `/tools/ev-to-sp` (the converter and table), `/faq#…` anchors, `/champions`.
- Cite our own converter as the authority, because its table is generated from the same
  `evToChampionsSp` the product runs — it cannot drift from the app.

### (b) "How to share a VGC team: open team sheets, pastes and report links"
*Target: gap #7 — the highest commercial-intent gap, with the weakest incumbents.*

- What an open team sheet (OTS) is, and when an event requires one.
- The three routes players actually use: Showdown export → PokePaste; in-game rental codes;
  a full team report link.
- What each route loses — a paste carries no reasoning; a rental code carries no spreads for readers.
- Where we fit: a report link carries the six builds **plus** matchup plans, calcs and speed tiers,
  and tiered publishing lets a creator hide spreads from public viewers.
- Be fair to PokePaste and to Victory Road's VR Pastes (OTS + CTS, password-protected, multi-language).
  Do not write a hit piece; a comparison that is visibly fair gets cited, one that is not does not.
- Internal links: `/`, `/explore`, `/faq`.

### (c) "Regulation M-D: what changed and what it means for team building"
*Target: gap #5 + #2. Intent: informational, time-sensitive.*

- **BLOCKED pending Manraj.** CLAUDE.md holds Reg M-D format work until he says ship. This brief is
  parked here; do not draft or publish it without his go-ahead.
- Every factual claim about the M-D additions must be sourced to a primary reference, not to the
  news aggregators that surfaced in tonight's searches.
- Do not publish any usage percentage we did not compute from our own public reports.

---

## 5. Not drafted, deliberately

- **No outreach copy.** No Reddit, Discord, Twitter or creator-DM drafts. Outbound sending is out of
  scope for this agent, and `.swarm/drafts/` already holds plenty from prior runs.
- **No directory-submission copy.** VGC-148 is not mine to action.
- **No fabricated usage data.** Nothing in this file contains a usage percentage, win rate or spread
  frequency, because none was measurable from this container.
