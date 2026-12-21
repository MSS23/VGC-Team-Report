# R3 — Community sentiment: r/VGC & r/stunfisk (21 Dec 2026)

**Agent:** R3 (UX Researcher) · overnight swarm `swarm-nightly-2026-12-21`
**Briefed scope:** r/VGC, r/stunfisk — "team builder", "team report", "sharing teams", "pokepaste alternative"
**Nothing was posted anywhere.** No Reddit activity, no forms, no messages. One draft post exists, unsent, at
`/home/user/VGC-Team-Report/.swarm/drafts/r3-reddit-post-21-12-26.md`.

---

## 0. Read this before trusting anything below (confidence caveat)

**This is WebSearch-mediated, not a scrape, and the sample is small.**

- `WebSearch` works in this container and was my only working source. Ten queries were run.
- **No Reddit thread body was read, this run or any prior run.** Every `reddit.com` result the search
  engine returned was a *mirror front page* (`reddit.sudovanilla.org/r/Stunfisk`,
  `redlib.belloworld.it/r/Stunfisk`, `redlib.cypherpunktools.com/r/VGC`, `lr.in.psf.lt/r/VGC/hot`,
  `r.datuan.dev/r/stunfisk`, `cal1.lr.ggtyler.dev/...`), not a thread.
- `WebFetch` on a mirror (`lr.eu.psf.lt`) → `getaddrinfo ENOTFOUND`. Per the briefing I stopped after
  one failure and did not retry. reddit.com itself was pre-verified blocked and was never retried.
- `gh api repos/felixphew/pokepaste/...` → **HTTP 403, repository not attached to this session.** The
  14 Dec run could read GitHub issues directly; this run could not. So even the GitHub-issue fallback
  that made the last report rich is unavailable, and the two pokepaste issues cited below come from
  search snippets, not from the API.
- **PostHog was unavailable this run** — `POSTHOG_API_KEY`/`POSTHOG_PROJECT_ID` are absent from the
  container (see `.swarm/posthog-insights-21-12-26.md`). There is **no rage-click, funnel, drop-off or
  feature-usage data** behind anything here. Nothing below is behavioural evidence. None was invented.

**What this means practically:** what follows is *adjacent* community voice — overwhelmingly **Smogon
forums**, plus browser-extension listings, tool launch posts and guides — rendered through search
snippets. Quotes are "as rendered by search" and are marked **[snippet]** where I could not open the
page. Treat frequency claims as weak. Where I genuinely could not verify, I say so rather than
inferring a mood.

**Honest headline: I could not verify r/VGC or r/stunfisk sentiment directly.** Two Reddit-sourced
facts survived (§1.7, §1.10) and one of those has no recoverable URL. The rest is Smogon.

### Relationship to the 14 Dec 2026 report

`.swarm/r3-reddit-sentiment-14-12-26.md` is 7 days old and hit the same wall. This run **independently
re-confirms** its pain points 1 (Showdown moving off PokePaste), 3 (parse failures), 4 (sprite rot) and
10 (spread-rationale demand) from different sources, which raises confidence in those four. It does
**not** re-confirm pain points 6, 8, 11 or 12 — I found no new evidence for or against them. Its
recommendations R1–R5 should still be read as live; I have deliberately **not** re-filed them, and my
recommendations below are chosen to be additive rather than duplicative.

---

## 1. Verified complaints

Ordered by how well-sourced they are, not by how loud they are (I cannot measure loudness).

### 1.1 Pokémon Showdown is removing the "upload to PokePaste" button, and players asked for it back
The strongest signal of the run, and it is a market event, not a grumble.
> "Pokepaste is being phased out of an uploading option, everything will have to be done manually to
> upload after that change" **[snippet]**

The thread's opening poster — a Smogon **Tiering Contributor**, i.e. not a drive-by — asked for the
PokePaste upload option to be restored. The same thread references unspecified **"Pokepaste developer
concerns"**, which hints the removal is relationship-driven rather than technical; I could not verify
that link and it stays `[unverified]`. Note the thread's own proposal (a tickable setting to write true
stats into PokePaste uploads) was **Rejected**, so Showdown is not moving toward deeper PokePaste
integration.
<https://www.smogon.com/forums/threads/tickable-setting-to-put-true-stats-in-pokepaste-upload.3774674>,
<https://www.smogon.com/forums/posts/10793627/>

**Why it matters to us:** the one-click path from Showdown to a shareable link is being withdrawn from
under the entire community. Every player who shares a team is about to need a new habit. That is the
single best acquisition window this product will get, and it has a clock on it.

### 1.2 PokePaste mis-parses pastes with irregular spacing — badly enough that someone forked it
A whole alternative tool exists for this one bug:
> "Pokepaste has difficulties parsing pastes with improper spacing. This is fixed in PokeBin." **[snippet]**

The author specifically names **sets copied out of forced open team sheets** (BO3 OTS VGC ladder) as the
breaking input. PokeBin is described as "essentially a fork of PokePaste", open source, and it
deliberately **keeps PokePaste's format**. Its author hoped to merge a PR into Showdown for
import/export. Acknowledged gaps: no single-column layout, no CAP Pokémon.
<https://www.smogon.com/forums/threads/pokebin.3736569/>, <https://www.smogon.com/forums/posts/9978178>

**Our state:** better than PokePaste, and not advertised. `src/lib/parser/showdown-parser.ts:230`
splits on `/\n\s*\n/`, so stray spaces on the separator line are already tolerated, and
`src/app/api/pokepaste/route.ts:136-142` carries a comment showing someone already diagnosed
PokePaste's CRLF-vs-LF collapse (the bug that sends every sprite to `0-0.png`) and normalises around it.
**But** `showdown-parser.ts:244` discards any block whose species resolves to `"Unknown"` *and drops its
warnings with it* — so an unrecognised block vanishes with no message to the user. That is our own
version of the "fails silently" complaint, and it is a small, testable fix.

### 1.3 Sprites on pokepast.es rot continuously, and the community patches it with browser extensions
Two separate extensions exist purely to repair someone else's images:
- **pokepastefix** (Chrome + Firefox), last updated ~late Sep 2026, "restores missing Pokémon images,
  including alternate forms and Mega Evolutions… uses PokeAPI sprites with a fallback image server"
  **[snippet]**. Its changelog records v1.2.1 fixing a Firefox CSP block on PokeAPI fetches, and the
  author noting Safari "hard enforces the CSP" so external images will not load there at all.
- Open pokepast.es issues: **#334** Camerupt loading the placeholder `0-0.png` instead of `323-0.png`;
  **#335** new Mega sprites (Glimmora, Tatsugiri) never added **[snippet — read from search, not the
  GitHub API, which 403'd this run]**.

<https://chromewebstore.google.com/detail/pokepastefix/ekceaboabpgkgbpigacngnjagcdhdkmn>,
<https://addons.mozilla.org/en-CA/firefox/addon/pokepastefix/>,
<https://github.com/afnleaf/pokepastefix>,
<https://github.com/felixphew/pokepaste/issues/334>, <https://github.com/felixphew/pokepaste/issues/335>,
<https://www.smogon.com/forums/threads/pokepaste-image-fix.3733096/>

**Our state:** already solved and already a differentiator —
`src/components/report/FallbackSprite.tsx` plus `src/lib/sharing/og-sprite.ts` implement the
HOME → dex → gen5 fallback chain with PNG-byte checking. **Protect this; do not regress it.** Note the
incumbent's failures cluster on *Megas and new forms* — exactly the Champions Reg M content we are built
around, including the M-D Megas.

### 1.4 Updating a team you already shared is clunky — the link does not move with the edit
> "I had a team uploaded, made a small edit in my teambuilder, and wanted to upload it again,
> overwriting the old team I saved" — the available options being save-a-copy-and-delete-the-old, or
> copy the importable and edit the old one, which the poster calls "annoying when done often" **[snippet]**

`[unverified attribution]` — the snippet blends Showdown's saved-team browser with PokePaste upload and
I could not open the page to tell which the poster meant. The *shape* of the complaint (a shared link
is immutable, so an edit means a new link and a dead old one) is the part I would rely on; the exact
tool is not confirmed.
<https://www.smogon.com/forums/posts/10583083>, <https://www.smogon.com/forums/posts/10595116>

### 1.5 Bulk import of pastes back into Showdown lags or crashes the browser
> "It exports teams as a pokepaste, but I have to copy+paste the teams into the import/export all teams
> field, which can cause enormous amounts of lag and / or browser crashes" **[snippet]**

The request attached to it: let a user paste a PokePaste *link* straight into the import field, and
allow creating a folder and bulk-importing many pastes into it.
<https://www.smogon.com/forums/threads/a-few-improvements-to-saved-teams.3734707/>,
<https://www.smogon.com/forums/threads/issues-with-server-side-teams.3744207>

### 1.6 Shared paste links quietly stop working
> "The one you have up there isn't working" — one poster asking another for a refreshed paste **[snippet]**

Thin evidence, one instance, but it is the plainest statement of the durability problem: a team shared
in a thread is a dead link some months later, and the thread is still there.
<https://www.smogon.com/forums/posts/11208194/>

### 1.7 r/stunfisk's Team Bazaar hard-requires pokepast.es or pastebin.com hosting
The one r/stunfisk fact I could source with a date. The Team Bazaar Tuesday mod post — reported as
~6 days before the crawl, so **current** — describes a casual thread for teams with recent success,
and its **first listed rule is that teams must be hosted on pokepast.es or pastebin.com** **[snippet]**.
The companion RMT guidance post asks authors to state "what the team is weak to and what team members
aren't pulling their weight."
<https://www.smogon.com/forums/posts/9424677/> (Smogon Bazaar equivalent),
<https://www.smogon.com/forums/posts/9417114/>; mirror URLs that the engine surfaced but I could not
open: <https://lr.eu.psf.lt/r/stunfisk/comments/frw5c5/how_to_write_a_good_rate_my_team>,
<https://reddit.sudovanilla.org/r/Stunfisk>

**Why it matters:** this is a hard distribution gate, not a preference. A pokemonvgcteamreport.com link
is **not on that allowlist**, so a player cannot post our report in the subreddit's main team-sharing
thread. Good news: we already ship the escape hatch —
`src/app/api/pokepaste/route.ts:119` POSTs a paste to pokepast.es and returns the link. The gap is
discoverability and framing, not capability.

### 1.8 Players want the *reasoning* behind a spread, and the canonical resources do not supply it
> "Shouldn't there be a brief explanation for the EV spreads for the Regulation E sample sets on the
> StrategyDex?" — reply: "I believe it's being worked on." **[snippet]**

A second poster notes that *other* formats' dex entries give "1-2 sentences to why some sample sets use
that specific EV spread when it isn't 252/252/4, as well as why the Pokemon would opt for a specific
Tera type." VGC Guide runs a whole multi-part EV series to fill the same hole.
<https://www.smogon.com/forums/posts/11046572/>,
<https://www.smogon.com/forums/threads/vgc-ask-a-simple-question-get-a-simple-answer.3588172/post-9817126>,
<https://vgcguide.com/eving-1-how-to-make-simple-ev-spreads>

This recurs across sources: the Bazaar rules ask for "a description on how your team works", the RMT
guidance asks for weaknesses, and this asks for per-spread justification. It is the most *repeated*
unmet need in the whole run, and it independently re-confirms the 14 Dec report's pain point 10.

### 1.9 Champions replica codes are fragile to transcribe and go stale
10-digit, **case-sensitive**, so guides say copy-paste rather than retype; players hold ~10 team slots;
shared codes stop working as the community rotates them, and a screenshot of the rental-code screen
*without* the code is unusable in-game **[snippet]**. The official `@Pokemon_Champs` account is named as
the most consistent source of new codes.
<https://progameguides.com/codes/pokemon-champions-team-codes/>,
<https://insider-gaming.com/best-pokemon-champions-replica-teams/>,
<https://games.gg/ur/news/pok%C3%A9mon-champions-replica-team-codes-community-sharing/>

**Our state:** `rentalCode` is captured in `ShareModal`/`TeamOverview`/`PdfExport` but, as far as I can
see, never shape-validated. This re-confirms the 14 Dec report's R2 and I defer to it.

### 1.10 An r/VGC poster asked whether full team sheets *with stats* get published anywhere `[unverified]`
Reported by the search engine as an r/VGC question — whether full team sheets including stats ever get
posted, and whether a good website aggregates them. **I could not recover the thread URL** and could
not open any mirror, so this is single-source and unconfirmed. I am keeping it because it is almost
verbatim this product's pitch; I am flagging it because I cannot prove it exists.

What *is* confirmed is the supply side: no incumbent does this well. VGCPastes is "one of the largest
collective resources of teams" and is **a Google/Excel spreadsheet**; MunchStats and MetaVGC both
re-publish *from* that spreadsheet; Limitless carries open teamsheets as tournament records.
<https://munchstats.com/about/>, <https://metavgc.com/about>,
<https://docs.google.com/spreadsheets/d/1kUY2051h30Brhbr43UfRjsaAN3ZrUCcFxpnI33P6AQ4/edit>,
<https://pokemon-zone.com/champions/team-search/>

### 1.11 Things I looked for and did NOT find — treat as absent, not as refuted
Recording these so the next run does not re-spend the queries:
- **No** r/VGC or r/stunfisk thread complaining about PokePaste outages or downtime.
- **No** thread calling PokePaste dead, unmaintained, or naming a successor — the 14 Dec report's
  "openly asking who will take it" framing did **not** reproduce from these sources.
- **No** complaint about VGCPastes being hard to search. Plausible, unevidenced, do not act on it.
- **No** complaint about open-team-sheet tooling or scouting, and **no** new evidence on mobile
  friction. The 14 Dec pain points 6, 8 and 12 neither strengthened nor weakened this run.

---

## 2. Unmet needs, ranked by recurrence

Recurrence = number of *independent* sources this run, not community volume. Max possible here is ~3.

| # | Unmet need | Independent sources | Confidence |
|---|---|---|---|
| 1 | **Say *why* a spread/Tera is what it is**, in a sentence, next to the set | 3 (§1.8 dex request, §1.7 Bazaar "how your team works", §1.7 RMT weaknesses) | **High** — also re-confirms 14 Dec pain point 10 |
| 2 | **A reliable Showdown → shareable-link path that survives the Showdown change** | 3 (§1.1 removal + restore request, §1.5 bulk-import crash, §1.2 PokeBin's Showdown PR hope) | **High** — strongest, and time-boxed |
| 3 | **A paste that parses whatever the player actually pasted, and says so when it can't** | 2 (§1.2 OTS spacing, §1.3 `0-0.png` collapse) | **High** |
| 4 | **Sprites that are simply always there, Megas and new forms included** | 2 extensions + 2 open issues (§1.3) | **High** on the need; we already meet it |
| 5 | **A shared team link that stays correct after the team is edited, and stays alive** | 2 (§1.4, §1.6) | **Medium** — §1.4's attribution is unverified |
| 6 | **Browsable team sheets *with stats*, not a spreadsheet** | 1 unverified Reddit ask + a clear supply gap (§1.10) | **Low-medium** |
| 7 | **Replica/Team ID codes that are hard to get wrong** | 1 (§1.9) | **Medium** — already covered by 14 Dec R2 |

---

## 3. What people actually praise — do not break these

Every one of these is a constraint on us, not a feature idea.

1. **PokePaste's one-job simplicity.** The canonical description is still *"like Pastebin but for
   Pokemon teams"* (<https://gist.github.com/aergonaut/6795932>). The praised workflow is four words:
   *"click upload to pokepaste on the bottom, then share the link"*
   (<https://communityone.io/servers/1457350549216432295/pokemon-champions-vgc/forum/mega-charizard-x-team-build-showdown-pokepaste/>).
   **Constraint: paste → link must stay reachable in one action, with no account.** Any gate we add to
   that path loses to a 10-year-old text host.
2. **Format compatibility above all.** PokeBin, a tool built *in protest* at PokePaste, still kept
   PokePaste's format. The format is the standard; deviating from it is not an option.
3. **View-only by default.** A Smogon team-sharing thread records *"Public - Anyone can view and
   critique, not edit"* as the expected access model (<https://www.smogon.com/forums/posts/8608117>).
   **Constraint: a shared report must never look editable to a stranger.** Our collaboration model
   (`src/lib/collaboration-access.ts`) is right to be opt-in.
4. **Free, no app store, no paywall.** Pikalytics is praised as free with usage-derived suggested sets;
   VGC Helper is praised but is an iOS app. Responsive web with no install is the posture players
   reward (<https://www.pikalytics.com/team/ou>, <https://apps.apple.com/us/app/vgc-helper/id1598784937>).
5. **Being the thing other tools cite.** VGCPastes is praised for *being the source* everyone else
   builds on. Credibility here is downstream-citation, not features — which is why the fork-lineage
   (`shares.forked_from_id`) and attribution surface matters more than it looks.
6. **Community-run and openly credited.** *"What started as a one-man job by Evan is now a large team
   effort"* is quoted approvingly about VGCPastes **[snippet]**. Visible human stewardship is part of
   the trust.

---

## 4. Product recommendations

Four items. Each is self-contained and files as a Backlog ticket. I have kept the count low on purpose:
the 14 Dec report already filed five, four of which this run re-confirms rather than supersedes, and
padding to six would mean inventing demand I did not find.

### R1. Ship a Showdown-change landing path: accept `teams.pokemonshowdown.com` links, and own the query
**Effort: M · Confidence: High**
Showdown is withdrawing its one-click PokePaste upload (§1.1). Two parts:
(a) extend `parseTeamLink` in `src/lib/utils/team-links.ts` — currently `kind: "pokepaste" | "pokebin"`
only — with a `"showdown"` kind resolving `teams.pokemonshowdown.com` / `view-teams-` links, with a
proxy route beside the existing `api/pokepaste` and `api/pokebin` ones (the pattern, rate limit and
`BLOCKED`/`UNREADABLE` copy are already established, so this is a third sibling, not new architecture);
(b) a page answering *"Showdown removed upload to PokePaste — now what?"* in the players' own words.
This is the highest-confidence finding in the report **and it expires**: once players settle on a new
habit, the window closes. Overlaps the 14 Dec R4 — treat R1 as R4 with the urgency re-stated and the
content half added.
`TICKET: Import teams.pokemonshowdown.com links + "Showdown removed PokePaste upload" landing page | priority: High | confidence: high`

### R2. Never swallow an unparsed block — surface it
**Effort: S · Confidence: High**
`src/lib/parser/showdown-parser.ts:244` keeps a parsed block only when `species !== "Unknown"`, and
discards that block's `warnings` along with it. A player who pastes a format we do not recognise gets a
report with a missing Pokémon and no explanation — our own instance of the complaint in §1.2. Fix:
always propagate the block's warnings, name the offending line and what was expected, and render them
in the input UI. Add the OTS-copy spacing case and a no-blank-line-separator paste as vitest
regressions beside the parser, per the repo convention. Genuinely small, fully testable in `src/lib/`,
and it defends the one axis where we already beat both PokePaste and PokeBin.
`TICKET: Surface warnings for unparsed Pokemon blocks instead of silently dropping them | priority: High | confidence: high`

### R3. Make "post this to r/stunfisk" a one-click action on a finished report
**Effort: S · Confidence: Medium**
Team Bazaar's rule 1 requires pokepast.es or pastebin.com hosting (§1.7), so our link alone cannot be
posted there. We **already** have the capability — `POST /api/pokepaste` mints a pokepast.es link and
already normalises CRLF so sprites do not collapse to `0-0.png`. What is missing is the framing: a
share-sheet action that mints the paste and hands back *both* links with copy-ready text ("paste link
for the Bazaar, report link for the detail"). This converts a rule that currently locks us out into a
reason to pass through us. Verify the button's current prominence in `ShareModal` before sizing; if it
is already surfaced, this collapses to a copy change.
`TICKET: "Share to Team Bazaar" action — mint pokepast.es link + copy-ready post text from a report | priority: Medium | confidence: med`

### R4. Keep a shared link correct after the team is edited
**Effort: M · Confidence: Medium**
§1.4 and §1.6 together describe a link that silently drifts from the team it names, or dies. We already
hold `shares.edit_token` (`src/lib/api/ids.ts:15`), so the identity half exists. Add an explicit
"update this report in place" path from the owner's view that keeps the URL stable, plus a visible
"last updated" stamp on the public report so a reader can tell whether a thread's two-month-old link is
still current. **Check against the Neon 512MB guardrail first** — CLAUDE.md records `share_versions`
snapshots eating 447MB in July 2026, so this must be an in-place update with a timestamp, explicitly
**not** version history. Confidence is medium because §1.4's attribution is unverified.
`TICKET: In-place report updates on a stable URL + visible "last updated" stamp (no version snapshots) | priority: Medium | confidence: med`

### Deliberately not recommended this cycle
- **Spread-rationale auto-drafting** is my #1 unmet need (§2) and I am *not* re-filing it — it is
  already the 14 Dec report's **R3**, unchanged and still correct. This run should be read as a second
  independent confirmation that raises its priority, not as a new ticket.
- **Replica-code validation** — same: 14 Dec **R2** already covers §1.9.
- **Password/embargo shares** (14 Dec R1) and **public collection team-dumps** (14 Dec R5) — I found
  **no new evidence either way** this run. Leave them on their existing confidence, do not re-justify
  them with this report.
- **Sprite work** — §1.3 is a need we already meet. The action is "add a regression test so it stays
  met", not a feature.
- **Anything about VGCPastes being hard to search** — I looked, found nothing (§1.11). Do not build on it.

### Escalation, not a recommendation
**Reg M-D.** CLAUDE.md states M-D has been live since 2 Dec 2026, and
`src/lib/validation/champions-legality.ts` is listed as supporting M-A/M-B/M-C/M-D. The 14 Dec report
escalated this as a gap; the architecture map now claims M-D support, so **the code may have moved since
and I did not re-verify it** — this is outside my read-only research remit and I did not run the gate.
Someone with the implementation remit should confirm whether M-D is actually wired through and whether
the release hold still stands. Relevant to §1.3: PokePaste's missing sprites are concentrated on new
Megas, which is exactly the M-D content.

---

## 5. Sources actually used

Smogon forums (primary source this run, all via search snippet unless noted):
- <https://www.smogon.com/forums/threads/tickable-setting-to-put-true-stats-in-pokepaste-upload.3774674>
- <https://www.smogon.com/forums/posts/10793627/>
- <https://www.smogon.com/forums/threads/pokebin.3736569/>
- <https://www.smogon.com/forums/posts/9978178>
- <https://www.smogon.com/forums/posts/10583083>
- <https://www.smogon.com/forums/posts/10595116>
- <https://www.smogon.com/forums/threads/a-few-improvements-to-saved-teams.3734707/>
- <https://www.smogon.com/forums/threads/issues-with-server-side-teams.3744207>
- <https://www.smogon.com/forums/posts/11208194/>
- <https://www.smogon.com/forums/posts/9424677/>
- <https://www.smogon.com/forums/posts/9417114/>
- <https://www.smogon.com/forums/posts/11046572/>
- <https://www.smogon.com/forums/threads/vgc-ask-a-simple-question-get-a-simple-answer.3588172/post-9817126>
- <https://www.smogon.com/forums/posts/8608117>
- <https://www.smogon.com/forums/threads/pokepaste-image-fix.3733096/>

Sprite repair ecosystem:
- <https://chromewebstore.google.com/detail/pokepastefix/ekceaboabpgkgbpigacngnjagcdhdkmn>
- <https://addons.mozilla.org/en-CA/firefox/addon/pokepastefix/>
- <https://github.com/afnleaf/pokepastefix>
- <https://github.com/felixphew/pokepaste/issues/334>
- <https://github.com/felixphew/pokepaste/issues/335>

Aggregators, tools and guides:
- <https://munchstats.com/about/>
- <https://metavgc.com/about>
- <https://pokemon-zone.com/champions/team-search/>
- <https://victoryroad.pro/sv-reports/>
- <https://www.pikalytics.com/team/ou>
- <https://apps.apple.com/us/app/vgc-helper/id1598784937>
- <https://vgcguide.com/eving-1-how-to-make-simple-ev-spreads>
- <https://www.vgcguide.com/teambuilding>
- <https://docs.google.com/spreadsheets/d/1kUY2051h30Brhbr43UfRjsaAN3ZrUCcFxpnI33P6AQ4/edit>
- <https://gist.github.com/aergonaut/6795932>
- <https://communityone.io/servers/1457350549216432295/pokemon-champions-vgc/forum/mega-charizard-x-team-build-showdown-pokepaste/>
- <https://progameguides.com/codes/pokemon-champions-team-codes/>
- <https://insider-gaming.com/best-pokemon-champions-replica-teams/>
- <https://games.gg/ur/news/pok%C3%A9mon-champions-replica-team-codes-community-sharing/>

Reddit URLs the engine surfaced but which could **not** be opened (listed for transparency — no content
below was read from them):
- <https://lr.eu.psf.lt/r/stunfisk/comments/frw5c5/how_to_write_a_good_rate_my_team> (DNS ENOTFOUND)
- <https://cal1.lr.ggtyler.dev/r/stunfisk/wiki/vgc_resources>
- <https://reddit.sudovanilla.org/r/Stunfisk>, <https://redlib.belloworld.it/r/Stunfisk>
- <https://redlib.cypherpunktools.com/r/VGC>, <https://lr.in.psf.lt/r/VGC/hot>
- <https://r.datuan.dev/r/stunfisk>

---

## 6. Process note for the swarm owner

**R3's Reddit remit has now failed on three consecutive runs** (May 2026, 14 Dec 2026, today). Reddit
blocks Anthropic's crawler at source, so no container network change fixes it, and mirror hosts are
outside the session's allowed domains. This run was additionally *worse* than 14 Dec, because the
GitHub-issues fallback that carried that report returned **403 — repository not attached to this
session**, removing the one source that produced verbatim, dated, verifiable quotes.

Three options, in order of preference:
1. **Attach the relevant third-party repos** (`felixphew/pokepaste`, `afnleaf/pokepastefix`) to the
   swarm session so the GitHub-issues fallback works again. Cheapest fix, biggest quality gain.
2. **Re-scope the role to "Smogon + tool-tracker sentiment"**, which is what it has actually been for
   three runs, and brief it accordingly so the output is not framed as a failed Reddit study.
3. **Supply Reddit content as pasted text in the task prompt.**

Continuing to brief "research r/VGC and r/stunfisk" guarantees another degraded run. Also: restoring
`POSTHOG_API_KEY`/`POSTHOG_PROJECT_ID` would let the next R3 cross-reference claimed friction against
real behaviour, which is the only thing that would turn these medium confidences into high ones.
