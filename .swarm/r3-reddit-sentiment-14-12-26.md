# Community Sentiment Research — 14 Dec 2026

**Agent:** R3 (UX Researcher) · overnight swarm
**Scope requested:** r/VGC, r/stunfisk, r/pokemon — "team builder", "team report", "sharing teams", "pokepaste alternative", "open team sheets", "EV spread sharing"

## Method + hard limitations (read before trusting anything below)

- **Reddit was not reachable at all this run, by any route.**
  - `WebSearch` with `allowed_domains: ["reddit.com"]` → hard API error: *"The following domains are not accessible to our user agent: ['reddit.com']"*. Reddit blocks Anthropic's crawler, so it is not a container-network problem and will not be fixed by an allowlist on our side.
  - `WebFetch https://www.reddit.com/...` → "Claude Code is unable to fetch from www.reddit.com".
  - Three Redlib/Teddit mirrors that appeared in search results (`lr.eu.psf.lt`, `redlib.belloworld.it`) → DNS `ENOTFOUND`; stopped after two per the environment guidance.
  - Container DNS is tightly allowlisted: `www.smogon.com`, `crob.at`, `communityone.io` all `ENOTFOUND` for WebFetch. **`github.com` is the only rich source I could fetch directly.** Everything else below is sourced from WebSearch result summaries of the named URL, so quotes are "as rendered by search", not verified on-page — marked **[snippet]**.
- **No PostHog credentials in this container**, so there is zero analytics data to cross-reference. I have not inferred anything about rage clicks, drop-off, funnel or feature usage, and nothing below should be read as behavioural evidence.
- Direct Reddit quotes were therefore impossible. What follows is *adjacent* community voice: GitHub issues on the tools players actually use (verbatim, verified), official rules documents, tool authors' own framing of the problem they built for, app-store review snippets, and competitor launch posts. The vocabulary section is drawn from how these sources phrase things.
- **Nothing was posted anywhere.** No forms, no messages, no Reddit activity. No draft posts were written this run, so `/home/user/VGC-Team-Report/.swarm/drafts/` has no new R3 file.

### Prior-report staleness check

Newest prior R3 reports: `.swarm/r3-community-sentiment-20-05-26.md` (20 May 2026), `.swarm/r3-reddit-16-05-26.md`, `.swarm/r3-reddit-sentiment.md`. **Almost every recommendation in the May report has since shipped, so that report should be treated as closed, not as a backlog.** Verified in-repo today:

| May 2026 R3 recommendation | Status today |
|---|---|
| Rental code field in every report | **Shipped** — `rentalCode` in `src/components/ui/ShareModal.tsx`, `src/app/api/share/route.ts` |
| Pokémon-level search across published reports | **Shipped** — include/exclude Pokémon, tournament, rental-available filters in `src/components/explore/ExploreFilters.tsx`; `weightedSearchVector` + GIN index in `src/lib/db.ts` |
| Structured matchup plan section | **Shipped** — `src/components/report/MatchupPlanSlide.tsx`, `MatchupSheet.tsx`, `ThreatMatrix.tsx` |
| Open Team Sheet export | **Shipped** — `src/components/ui/OTSSheetModal.tsx` (vector A4 jsPDF, regulation layout, translated move names) |
| Report templates for new players | **Shipped** — `src/lib/templates.ts` |
| Damage calc integration | **Shipped** — `src/components/report/InlineDamageCalculator.tsx`, `pokemon-detail/CalcsPanel.tsx` |
| View analytics for authors | **Shipped** — `shares.view_count`, `src/app/api/views/[shareId]`, `src/app/api/user/analytics` |
| Source attribution / creator credit | **Partly** — `shares.forked_from_id` gives fork lineage; no free-text "based on X's team from Y event" field |

Also stale in the May report: "PokePaste 155 open issues" is now **172**; and its central competitive assumption (that pokepast.es is the de-facto standard everyone links) has been disrupted — see pain point 1.

---

## 1. Pain points and unmet needs

### 1. Showdown's new official client moved sharing off Pokepaste, and players hate the new flow
> "The new official client replaced Pokepaste with teams.pokemonshowdown.com, and many players are unhappy with it" — and "Uploading takes too many clicks, and the link sits at the bottom of the export screen."
<https://github.com/chrismaghuhn/Showdown-godot/issues/4> (verified verbatim)

Same issue lists the asks: one click to a shareable link, **permanent links that keep working after the team is deleted**, no autoconfirmed-account gate, no format picker, and support for existing paste services. A Smogon thread (July 2026) makes the cultural case: *"sharing teams cross-site is about 99% of the reason to use pokepast.es over this"* **[snippet]** — <https://www.smogon.com/forums/threads/improve-interface-usability-for-teams-pokemonshowdown-view-teams-view.3785347/>

**This is the biggest shift since the last R3 report.** The community's default share surface got worse in 2026, which is exactly the moment a report tool can take the habit.

**We solve:** paste-text and pokepaste-URL import (`src/app/api/pokepaste`), one-click share link, permanent link independent of any team slot.
**We don't:** accept a `teams.pokemonshowdown.com` / `/view-teams-` link as an import source — the link type a growing number of players now have in hand.

### 2. Pokepaste is functionally unmaintained, and the community is openly asking who will take it
> "Pokepaste has not received updates for new art in quite some time. It looks like this repo is inactive." … "What are the plans for the future of pokepast.es?" … "would you consider handing the domain + server off to someone else?" … "I'm happy to volunteer, unless you have someone better in mind!"
<https://github.com/felixphew/pokepaste/issues/329> (verified verbatim, opened 14 Sep 2026, **no maintainer reply in three months**)

The same thread names the switching cost players fear: a fork elsewhere "would result in data loss and some tools needing to update to point to a new domain."

**We solve:** nothing structurally — but this is the strongest available argument for a permanence/longevity promise on our share links, which we currently never make.

### 3. The core function of the incumbent still fails outright
> "This message appear when I try to create any type of pokepaste: 'No (or Invalid) Paste'." … "Even pasting the Talonflame example given in the format instructions."
<https://github.com/felixphew/pokepaste/issues/313> (verified verbatim, Feb 2026, still open, no replies)

**We solve:** our parser is lenient (`src/lib/parser/showdown-parser.ts` — a missing EVs line yields an all-zero spread rather than a hard failure).
**We don't:** tell a user *what* in their paste failed. There is no "paste doctor" surface that points at the offending line.

### 4. Sprites rot, continuously, and nobody fixes them
Open today: "sprites not addeed" (#335, opened 2 Dec 2026), "Camerupt not loading correct sprite" (#334, Nov 2026), "New Pokémon images already available" (#226, open since Mar 2024).
<https://github.com/felixphew/pokepaste/issues> (verified)

**We solve this well** — `FallbackSprite.tsx` URL fallback chain + `/api/sprite` proxy + `src/lib/sharing/og-sprite.ts` for OG renders. This is a real, demonstrable advantage we do not currently say out loud anywhere a player would read it.

### 5. Players are so short of a place to *publish* a team that they file it as a GitHub issue
19 of the 26 open issues on page 1 of the pokepaste tracker are not bug reports at all — they are team names: "Tatsumingo 8-0" (#336), "Gengaroso", "Chatonoel", "Trick Room Sand Team", "Meowstic Psyspam", "Snow team", "Mark's Team".
<https://github.com/felixphew/pokepaste/issues> (verified)

Note the vocabulary in #336: **"8-0"**. Players identify a team by its *record*, not its archetype.

**We solve:** Explore + creator profiles + public reports.
**We don't:** speak this vocabulary. There is no "post my 8-0 team" framing, and no record field (W-L) that is first-class in the share/report model.

### 6. Open team sheets are mandatory, must be legible, and locals still run on paper
> "the 2026 Pokémon VGC season will utilize an open team list format" … competitors must supply a list that is "legible and accurate" … "some competitions (particularly local-level competitions) may require competitors to bring their own paper copies of their team lists" **[snippet]**
<https://www.pokemon.com/static-assets/content-assets/cms2/pdf/play-pokemon/rules/play-pokemon-vgc-tournament-handbook-en.pdf>

Third-party generators exist purely for this (NuzTools, <https://dhsufi.github.io/PokemonTeamListCreator/>, <https://www.draftcentral.gg/tools/pokemon-team-sheet-generator>), which is itself the demand signal.

**We solve this strongly** — `OTSSheetModal` renders a vector A4 PDF in regulation layout with translated move names, and it is reachable from the report viewer (`HomePageClient`), so viewers of a shared report get it too.
**Gap:** it is a modal behind the builder UI, not an addressable artefact — there is no `/s/<id>/sheet` URL a player can open at a venue on their phone or hand to a judge.

### 7. An inaccurate replica/Team ID code is a penalty risk, and we validate ours not at all
> "adding a replica code to your Pokémon Video Game Team List is required at most higher level tournaments" … "providing an inaccurate code may result in a tournament penalty!" **[snippet]**
<https://support.rk9.gg/kb/article/59-submitting-champions-team-list>

Guides stress the fragility: codes are "case-sensitive and easy to misread", so "copy and paste them directly whenever possible to avoid typos" **[snippet]** — <https://www.destructoid.com/best-replica-team-codes-in-pokemon-champions-and-how-to-use-them/>

**We don't solve this:** `rentalCode` is validated as `z.string().optional()` (`src/app/api/share/route.ts:74`) — free text, no shape check, no warning when the paste is edited after the code was captured, so a report can silently advertise a code that no longer matches its own team. Vocabulary note: the game and RK9 call this a **Team ID / replica code**; our UI says "rental code".

### 8. Pre-tournament secrecy is an emotional, high-status need — and competitors already ship the feature for it
Wolfe Glick's Perish Trap team leaked days before NAIC 2025 and was piloted by another competitor; he called the situation **"incredibly unjust"** **[snippet]**
<https://dotesports.com/pokemon/news/pokemon-world-champion-wolfe-glick-shares-incredibly-unjust-truth-about-the-vgc-community>

The tooling response is explicit. Victory Road's VR Pastes launch post: *"Create open and closed team lists at once ▶️ Encrypted password protection available for both CTS & OTS ▶️ … All 8 in-game languages available"* **[snippet]** — <https://x.com/VGCVictoryRoad/status/2011128695105470702>. VGCPastes' Discord bot `/openteam` converts a paste to an OTS and the authors stress *"It is private to keep your team info safe!"* **[snippet]** — <https://x.com/VGCPastes/status/1603418797892739073>. A Showdown teambuilder extension now offers VRPastes sharing *"(as an Open Team Sheet, a full paste, or both — optionally password-protected)"* (verified verbatim) — <https://github.com/shairaba/showdown-team-sharer>.

**We don't solve this at all.** `shares` has `is_public`, `is_unlisted`, `is_draft`, `deleted_at` — no password, no embargo, no "OTS-level now, full spreads later" split (`src/lib/db.ts:41-44, 208, 268`). This is the single clearest feature-parity hole versus Victory Road, and it maps onto the most emotionally charged story in the format.

### 9. The EV→SP conversion rule is genuinely disputed across community tools
Guides split three ways: the tiered rule (first SP in a stat costs 4 EVs, each later SP 8 → 252 EVs = 32 SP) at <https://champdex.com/guides/stat-points>; a flat `1 SP = 8 EVs` at <https://www.pokeos.com/p/champions/stats>; and `(EV + 4) ÷ 8` variants elsewhere. Several note the artefact players actually trip over: a classic 252/252/4 spread converts to **65 of 66 SP, leaving one point spare** **[snippet]** — <https://pokeidb.com/tools/champions-sp>

**We solve this, correctly.** `evToChampionsSp` in `src/lib/analysis/stat-calculator.ts` is `min 1, ceil(EV/8), 248+ → 32 cap`, i.e. the tiered consensus; `championsSpToEv` is derived from it so the two directions cannot disagree. 252/252/4 → 65 SP, matching the community's own observation.
**Gap:** `/tools/ev-to-sp` presents a converter but does not *adjudicate* the dispute or explain the stray point — the exact question players are searching.

### 10. Spread reasoning is the content everyone demands and almost nobody writes
A published 2020 team report's author admits being *"not entirely sure"* what their inherited EV spread was designed to do, and simply listed the calcs they found interesting **[snippet]** — <https://medium.com/@amunsa/the-second-best-4-times-vgc-2020-team-report-3e84a843897f>

Posting rules push the other way. The Pokémon Champions VGC community guide: *"If your EV spreads are not simple 252 / 252 spreads, please explain any important reasoning"*, and asks for "key speed benchmarks" plus a paste, rental code or complete list **[snippet]** — <https://communityone.io/en/servers/1457350549216432295/pokemon-champions-vgc/forum/vgc-team-building-rules-posting-guide/>. r/stunfisk's own RMT guidance says a good post explains "what the EV spread does", and names "doesn't even include the EV spreads" as the bad example **[snippet]** — <https://www.reddit.com/r/stunfisk/comments/frw5c5/how_to_write_a_good_rate_my_team> (snippet only; page not fetchable). Smogon guidance asks authors to justify "non-252/252 spreads" with "key speed tiers and relevant damage calcs" **[snippet]** — <https://www.smogon.com/forums/posts/10277953>

**We solve:** `SpreadBuilder`, `pokemon-detail/NotesPanel`, `CalcsPanel`, `SpeedTierChart`, `TeamStats` — the surfaces exist.
**We don't:** generate the sentence. We already compute battle speed and damage; we never turn "252 Spe, Timid" into "outspeeds X at +0, survives Y" prose the author can accept, edit or delete. The blank notes box is the thing nobody fills.

### 11. Tournament players need one link that holds many teams
Showdown-godot #4's feature list includes **"Grouped team exports for tournaments"** (verified); the Smogon usability thread frames it as culture: *"team dumps are an important part of the tours and smogon culture"* **[snippet]** — <https://www.smogon.com/forums/threads/improve-interface-usability-for-teams-pokemonshowdown-view-teams-view.3785347/>. Smogon runs standing "Set/Team Dump" threads (e.g. <https://www.smogon.com/forums/posts/10912567>).

**We partly solve:** `src/app/api/user/collections` + `/q/[id]` exist.
**We don't:** present a collection as a public, importable "team dump" — no import-all, no per-team paste copy from a single page.

### 12. Mobile competitive tools remain crippled, and players say so bluntly
> "No reason to charge for this app when you CANT EVEN TEAM BUILD?!" … "the app and website DO NOT match. If you're team building use the website otherwise you're getting outdated building stats." … "the app is outdated by 6 months now" **[snippet]**
<https://apps.apple.com/app/id1511370166> (Pikalytics; reviews surfaced via <https://appshunter.io/ios/app/1598784937/reviews/2> and <https://worldsapps.com/reviews-pikalytics-battle-strategy>)

Most of these reviews are 2020–2024 and Pikalytics' current listing claims a mobile team builder and a Reg M-C damage calculator, so treat the complaint as **weakening, not current**.

**We solve:** responsive web, no app-store staleness, no paywall. Mostly already answered — low priority to act on.

### 13. Regulation M-D has been live for 12 days and our validator does not know it exists
M-D runs **2 Dec 2026 → 3 Mar 2027**, adding 24 newly eligible Pokémon and four Megas (Latias, Latios, Heatran, Tatsugiri) **[snippet]** — <https://bulbapedia.bulbagarden.net/wiki/Regulation_Set_M-D>, <https://insider-gaming.com/everything-new-in-pokemon-champions-regulation-m-d>. Competitors already publish M-D landing pages: crob.at's VGC page is titled "Pokémon Champions VGC 2026 Reg M-D Teams to Copy & Paste" (<https://crob.at/teams/vgc>), and a builder advertises export "written the way Showdown expects" for Reg M-D **[snippet]** — <https://vgcbuilder.com/>

**We don't solve this.** `src/lib/validation/champions-legality.ts:140` types regulation as `"Reg M-A" | "Reg M-B" | "Reg M-C"` only. CLAUDE.md states M-C is current through 2 Dec and that **M-D work is held until Manraj says ship** — so this is a policy hold, not an oversight. But the user-visible consequence is live right now: a legal M-D team containing Heatran or Mega Latias will be mis-detected or flagged illegal by our own legality check, on the product's headline promise. Flagging for a ship decision; not implementing.

---

## 2. Vocabulary real players use (use these strings in UI and SEO copy)

- **"paste"** / "team paste" / "pokepaste" — generic, used as a verb and a noun. Not "export".
- **"team dump"**, **"set dump"** — a multi-team link.
- **"OTS"** and **"CTS"** — open / closed team sheet. "Team list" is the official term; players say "team sheet" or "OTS".
- **"Team ID"** / **"replica code"** (Champions) vs **"rental code"** (SV era). RK9 and the game say Team ID/replica; our UI says rental.
- **"SP" / "stat points"**, "66 SP", "32 cap" — and "spread" still means the EV/SP allocation.
- **"benchmarks"**, "speed tiers", "bulk thresholds", "calcs", "non-negotiable benchmarks".
- **Records as identity**: "8-0", "top cut", "day 2". Players name teams by result.
- **"RMT" / "rate my team"**, "Team Bazaar" (r/stunfisk's weekly thread, which requires a pokepast.es or pastebin link).
- **"legal" / "eligible"** rather than "valid" for regulation checks.

---

## 3. Recommendations

Five small changes, ordered by how loud the complaint is relative to the build cost.

### R1. Password + embargo on shares ("closed sheet now, full report later")
Add `password_hash` and `reveal_at` to `shares`; a protected report serves an OTS-level view (species, item, ability, moves, Tera) and withholds spreads/notes/calcs until the password is entered or `reveal_at` passes. Reuses the existing `OTSSheetModal` data path (`teamToOpenSheet`) for the redacted view, so the work is a gate plus one view mode, not a new renderer. Answers pain points 6 and 8, closes the only clear parity gap against VR Pastes, and lets a player share a team sheet for a tournament without publishing the build. Neon impact is two columns, no new rows — safe against the 512MB guardrail.
`TICKET: Password-protected and time-released shares (OTS-only view until reveal) | priority: High | confidence: high`

### R2. Validate the Team ID / replica code and warn when it goes stale
Shape-check the code on submit (fixed length, case-sensitive charset, copy-only input with no autocorrect), relabel the field **"Team ID (replica code)"** with "rental code" as helper text, and set a `team_id_captured_at`-style marker so the report shows "team edited after this code was captured — re-check before submitting" when the paste changes afterwards. Directly addresses a documented penalty risk (pain point 7) and the "case-sensitive and easy to misread" failure mode. Small, self-contained, testable in `src/lib/` with a vitest beside it.
`TICKET: Validate Team ID / replica code format and flag stale codes after paste edits | priority: High | confidence: high`

### R3. Auto-draft the spread rationale from data we already compute
In the spread/notes panel, generate an editable one-line rationale per Pokémon from the existing engine — "252 Spe Timid: outspeeds <nearest meta benchmark>; 156 HP / 100 Def: survives <top threat>'s <move>" — pre-filled, accept/edit/dismiss. We already have `calcBattleSpeed`, the calc engine, `SpeedTierChart` and the threat list; this only assembles a sentence. Answers the most consistent demand across r/stunfisk RMT rules, Smogon analysis guidance and the Champions server posting guide (pain point 10), and it is the one thing no competitor does because it needs both the calc engine and the report in one place.
`TICKET: Auto-drafted spread rationale lines (speed and bulk benchmarks) in the notes panel | priority: High | confidence: med`

### R4. Accept a teams.pokemonshowdown.com link as an import source, and show a paste doctor on failure
Extend the import path (beside `src/app/api/pokepaste`) to resolve `teams.pokemonshowdown.com` / `/view-teams-` links, and when a paste cannot be parsed, name the offending line and what was expected instead of failing silently to a zero spread. Captures the exact migration moment described in pain point 1 — players now hold a Showdown team link and no paste — and answers the incumbent's oldest unfixed bug (pain point 3).
`TICKET: Import teams.pokemonshowdown.com links plus a paste doctor error panel | priority: Medium | confidence: high`

### R5. Make a collection a public, importable team dump
Give collections a public page listing every team with a per-team "copy paste" button, a "copy all" and an OTS sheet per team. The data and routes exist (`api/user/collections`, `/q/[id]`); this is a view plus a visibility flag. Answers "grouped team exports for tournaments" and Smogon team-dump culture (pain point 11), and it is the natural landing surface for a tournament organiser or a team of practice partners.
`TICKET: Public importable collection pages (team dump view) | priority: Medium | confidence: med`

**Considered and not recommended this cycle:** a longevity/permanence promise in copy (pain point 2 — marketing, not product, and it invites a durability commitment we should decide deliberately); a free-text "based on X's team from Y event" attribution field (pain point 5/fork lineage mostly covers it); mobile-specific work (pain point 12 is weakening); an explainer on `/tools/ev-to-sp` settling the conversion dispute (pain point 9 — real SEO value, but it is R-team/content scope rather than a product change).

**Escalation, not a recommendation:** Reg M-D (pain point 13) is live and our legality validator rejects legal teams. CLAUDE.md holds M-D work pending Manraj's go-ahead, so I have not touched it — but it needs a yes/no this week, not next cycle.

---

## 4. Process note for the swarm owner

R3's remit has now been Reddit-blocked on at least two consecutive runs (the May 2026 report records the same failure). Reddit blocks Anthropic's crawler at the source, so no container network change will fix it. Either re-scope this role to the sources that *are* reachable — GitHub issue trackers of the tools players use proved by far the richest, with verbatim quotes and dates — or supply Reddit content as pasted text in the task prompt. Continuing to brief "research r/VGC" guarantees a degraded run.
