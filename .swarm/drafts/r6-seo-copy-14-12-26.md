# UNSENT DRAFT — SEO copy, R6, 14 Dec 2026

**NOTHING HERE IS PUBLISHED, COMMITTED OR SENT.** Draft strings only, for Wave 2 to accept, edit or reject.
Every regulation claim below must be checked against the official Play! Pokémon / Pokémon Champions
rules text before it ships. CLAUDE.md holds Reg M-D *format* work until Manraj says ship — these are
copy strings, and the hold decision is his.

All title budgets assume the root layout template adds exactly 18 chars (`" | VGC Team Report"`).

---

## 1. `/tools/ev-to-sp` — de-stale (file: `src/app/tools/ev-to-sp/page.tsx`)

Current `DESCRIPTION` (line 20) still says "Regulation M-A" only, and keyword line 34 is
`"Regulation M-A SP spread"`. Body line 345 still says "Regulation M-A legality."
(Line 214 was already corrected to "Regulation M-A, M-B and M-C".)

DRAFT description (184 chars):
> Free EV to SP converter for Pokémon Champions — Regulations M-A through M-D. Convert EV spreads to Stat Points (and back) against the 66 SP budget and 32 SP per-stat cap, with a full conversion table.

DRAFT keyword replacements for `"Regulation M-A SP spread"`:
> "Regulation M-D SP spread", "Regulation M-C SP spread", "Champions stat points"

DRAFT body fix for line 345: "Regulation M-A legality." → "Champions regulation legality."

Title stays as is (59 chars, inside budget).

---

## 2. `/blog` index — the title is currently the single word "Blog" (file: `src/app/blog/page.tsx` line 14)

Rendered title today: `Blog | VGC Team Report` (22 chars) — 38 characters of SERP budget unused and
no keyword at all.

DRAFT `TITLE` (41 chars → 59 rendered):
> VGC & Pokémon Champions Guides — Blog

DRAFT description (152 chars):
> Guides for VGC and Pokémon Champions players: regulation changes, SP and EV spreads, speed tiers, and how to write a team report that other players actually read.

---

## 3. `public/llms.txt` — stale header and an expired date claim

Line 3 still reads `Updated: 2026-05-23`. The Key-concepts block states
"M-C (current, Sep 9 – Dec 2 2026)" — a window that closed on 2 Dec 2026, which an AI crawler reads
literally as "this file is out of date".

DRAFT replacement for that clause (pending the M-D hold decision):
> **Regulation / Format:** VGC rotates formats seasonally. Regulation G and Regulation H are recent
> standard formats. Pokémon Champions runs nested Mega regulations — M-A, M-B, M-C and M-D — each a
> superset of the last. Check /champions for the regulation this site currently models.

DRAFT additions to `## Main URLs` (currently 7 URLs; these four exist and are indexable):
> - https://pokemonvgcteamreport.com/tools/ev-to-sp — EV ⇄ SP converter for Pokémon Champions Stat Points, with the full conversion table.
> - https://pokemonvgcteamreport.com/explore/spreads — Most-used Pokémon across public team reports, each linking to its common EV/SP spreads.
> - https://pokemonvgcteamreport.com/blog — Guides and write-ups for VGC and Pokémon Champions players.
> - https://pokemonvgcteamreport.com/tournaments — Tournament archive: team reports from Regionals, Internationals and Worlds.

---

## 4. `/champions/regulations` — DRAFT outline for a new hub (gap 4 in the report)

Title (42 chars → 60): `Pokémon Champions Regulations — M-A to M-D`
Description (157 chars):
> Every Pokémon Champions regulation side by side: M-A, M-B, M-C and M-D — dates, what each one added, how many Megas are legal, and the SP budget that applies to all of them.

H1: "Pokémon Champions regulations"
Table columns: Regulation · Dates · Megas legal · What it added · Still legal in later regs
One sentence per regulation, each linking into `/champions` and the relevant Mega pages.
**Do not publish the M-D row until the legal pool is verified against the official notice.**

---

## 5. `/champions/mega-stones` — DRAFT outline (gap 5)

Title (38 chars → 56): `All Mega Stones in Pokémon Champions`
Description (159 chars):
> Every Mega Stone in Pokémon Champions: which Pokémon holds it, the Mega form it unlocks, its typing, its Mega Ability, and the regulation it became legal in.

Data source is `MEGA_POKEMON_LIST` only — stone, holder, form, types, ability, slug, and
`getMegaLegalInLabel()`. Invent nothing; a stone with no data in the list is omitted, not guessed.
Third-party sources disagree on spellings (Venusaurite vs "Venasaurite") and on the total count
(one guide says 57 stones) — that disagreement is the reason this page is worth owning, and also
the reason it must be derived from our own data only.

---

## 6. `/privacy`, `/terms`, `/support` — small metadata gaps (unchanged from 16 Nov)

`/privacy` and `/terms` define only `title` + `canonical`; both inherit the root description, so
both currently serve the homepage's 203-char description. `/support`'s rendered title is
`Support VGC Team Report | VGC Team Report` — self-duplicating.

DRAFT `/privacy` description (118 chars):
> How VGC Team Report handles your data: what is stored when you build or share a team report, analytics, and your choices.

DRAFT `/terms` description (116 chars):
> The terms of service for VGC Team Report — acceptable use, your content, sharing and deletion of public team reports.

DRAFT `/support` title (14 chars → 32 rendered): `Support the site`
