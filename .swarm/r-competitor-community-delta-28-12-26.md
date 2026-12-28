# R-A — Competitor & Community DELTA, 28 Dec 2026

**Agent:** R-A (overnight swarm) · **Window:** changes visible since mid-December 2026 (prior baseline: `r1-competitors-14-12-26.md`, `r2-competitors-14-12-26.md`, `r3-reddit-sentiment-14-12-26.md`, `r4-creator-sentiment-14-12-26.md`, `r5-mobile-share-ux-14-12-26.md`, `r-market-competitors-07-12-26.md`, `r-community-sentiment-07-12-26.md` — all read in full before searching).

**Nothing was sent anywhere.** No Reddit post, no X post, no DM, no form, no contact. No new draft was needed, so `/home/user/VGC-Team-Report/.swarm/drafts/` has no new R-A file.

## Honest headline

**On the five briefed sites, the honest answer is: almost nothing materially new in the last two weeks.** Pikalytics is the one exception and it is a real one. VGCPastes, Limitless and Trainer Hill produced zero verifiable change in the window. Reddit and X were unreachable, so the sentiment half of the brief could not be done at all this run — see §0.

What *is* new is not a change to the five briefed sites. It is **two direct competitors that ten prior teardowns never captured**, one of which (`teamsheet.gg`) is a "team report builder" with a public Reg M-D library, password-protected reports and no-account publishing. That is the finding worth the run.

---

## 0. Instrument report — read before trusting anything below

Container egress is **403-rejected at the proxy for every external host except `github.com`**. Verified by direct test:

```
pokepast.es, www.pikalytics.com, limitlessvgc.com, trainerhill.com,
play.limitlesstcg.com, www.reddit.com, x.com, victoryroad.pro
  → connect_rejected, HTTP 403 ("this session's network settings don't allow this host")
github.com → reachable via WebFetch (HTML renders); api.github.com → 403; gh CLI → scoped to this repo only
```

Consequences, stated plainly:

- **Brief item 3 (r/VGC, r/stunfisk, X creator sentiment, last ~6 weeks) could not be executed.** Reddit blocks Anthropic's crawler at source (`WebSearch allowed_domains:["reddit.com"]` is refused outright), `x.com` is proxy-blocked, and `www.smogon.com` does not resolve. I have **no verbatim community quote from the last six weeks**, and I am not going to manufacture sentiment from SEO-farm pages. R3's process note of 14 Dec stands: this role is structurally blocked and should be re-scoped or fed pasted text.
- Everything below that is not from `github.com` or this repo is a **search-index snippet of the named URL**, not a page I read. Snippet-derived dates are unreliable; where a date is load-bearing I say how I got it.
- Several snippets carried **relative** timestamps ("73 days ago", "2 days old"). I have converted these and marked them as approximate.

**Confidence key:** HIGH = read from `github.com` or this repo, or arithmetically forced · MEDIUM = corroborated snippets from the site's own pages · LOW = single snippet · UNVERIFIED = could not establish.

---

## 1. Confirmed new since mid-Dec

### 1.1 Pikalytics shipped a `/guides` content hub — including an SP guide and EV→SP converter — and it is being updated inside the delta window. **MEDIUM-HIGH. This is the one real change on a briefed site.**

`pikalytics.com/guides` is live and does not appear anywhere in the `.swarm` corpus (`grep -ril "pikalytics.com/guides"` → no hits across all ~60 prior reports). Pages confirmed by snippet:

| URL | What it is | Date evidence |
|---|---|---|
| [`/guides`](https://www.pikalytics.com/guides) | Index, self-described: *"Practical guides for Pokemon Champions VGC, tied directly into our live Reg M-D usage stats, replay data, and team building tools"* | Title renders as "Pokemon Champions Reg M-D Guides" |
| [`/guides/stat-points`](https://www.pikalytics.com/guides/stat-points) | **"Pokemon Champions Stat Points (SP) Guide & EV Converter"** — includes an EV converter and a link to test spreads in their calc | Undated |
| [`/guides/vgc-team-building`](https://www.pikalytics.com/guides/vgc-team-building) | Team-building walkthrough with a live top-threat table (Rillaboom / Sneasler / Heatran) | Snippet reports page metadata **updated 2026-12-18** |
| [`/damage-calculator`](https://www.pikalytics.com/damage-calculator) | "Pokemon Damage Calculator - Champions & VGC Reg M-D", damage rolls + KO odds, links out to Speed Tiers | Undated |

Two things in here matter more than the pages themselves:

1. **They now own an EV→SP converter and an SP explainer.** r3-14-12 pain point 9 listed the SP-conversion-dispute competitors as `champdex.com/guides/stat-points`, `pokeos.com`, `pokeidb.com` — small fry — and concluded the explainer lane was worth taking. It is now occupied by the highest-authority domain in the space. Our `/tools/ev-to-sp` is no longer competing with hobby pages.
2. **Their guides copy claims "replay data" as a live source**, and the team builder is described as using **"SpeedIQ speed tiers"** — a named feature. Neither string appears anywhere in the `.swarm` corpus (`grep -ri SpeedIQ` → no hits). Pikalytics is building named, branded versions of the two things we treat as our analysis moat (speed tiers, calcs) and wrapping them in indexable guide content.

**Why this is a delta and not Risk 1 restated:** `r-market-competitors-07-12-26.md` predicted "Pikalytics absorbs the artifact" as a *risk* and marked the strategic intent MEDIUM. This is the first dated evidence of it happening, and it is happening on the **correctness/SP axis**, not the share axis — i.e. the specific dimension CLAUDE.md names as our differentiator.

### 1.2 `teamsheet.gg` — a direct "team report builder" competitor, live with Reg M-D, absent from all ten prior teardowns. **MEDIUM-HIGH on features, HIGH on existence and on the SP finding.**

I checked this carefully before claiming novelty: `grep -ril teamsheet .swarm/` returns four files, but **every hit is a coincidental word match** ("teamsheet submission" on Limitless, the "Teamsheet Graphic" Chrome extension, "how to share VGC team pokepaste teamsheet" as a search string). **The product `teamsheet.gg` has never been reported.**

Confirmed surface (all from its own pages via snippet):

- **Positioning:** turns a pokepaste into a team report with EV spreads, usage stats and shareable sheets. Announced on Smogon as *"a unique sharable link to share your team, with a preview when you link on Discord or Twitter"*, supporting *"Smogon formats, VGC, and Draft Leagues"* — [Smogon thread 3784020](https://www.smogon.com/forums/threads/teamsheet-gg.3784020/).
- **Launched 10 June 2026**, per its own [Developer Log](https://teamsheet.gg/devlog). Devlog entries through 19 June 2026 ship: view counts on team cards, **Discord and Twitter link previews**, view-milestone notifications, a nickname field, followers, comment replies, and a "teambuilding ladder". (Search index may not have crawled later entries; treat 19 June as the last *confirmed* entry, not the last entry.)
- **Live and active right now:** the homepage "Latest" strip shows **Reg M-D** reports as recent as ~2 days old (relative timestamp, approx.), and [`/teams`](https://teamsheet.gg/teams) is a browsable public library headed *"VGC Reg M-D · Browse every public Pokemon team report."*
- **Reports can be public or password-protected, and no account is needed to publish.**
- Indexable per-report URLs `/t/<slug>-<6char>`, creator pages `/u/<name>`, tag filters `?tag=Hyper+Offense`, and a separate [`/generator`](https://teamsheet.gg/generator) that fills **the unmodified official Play! Pokémon team list PDF**.
- Roadmap item on the Smogon post: collaborative reports (we already ship collaboration — a genuine remaining edge).
- Real titles in the library match exactly the vocabulary r3 catalogued: *"Arsal's Indianapolis Regional Champion Team"*, *"Raichu X Experiences The Rainbow On A 10 Game Win Streak To Champions Tier"*, *"Wait is Vileplume good? 2nd Place at the largest regulation M-B Tournament - a Team Report"*.

**This closes two of our outstanding "parity gap" recommendations as already-shipped-by-a-competitor.** r3-14-12 rec R1 called password-protected shares *"the only clear parity gap versus VR Pastes"*; r1-14-12 rec 4.4 proposed dropping the mandatory author name. teamsheet.gg has both, free, and launched in June.

**The actionable half — teamsheet.gg renders Champions SP values labelled "EVs". HIGH (arithmetically forced).** Spreads quoted off its live report pages:

| Report | Rendered as | Sum | Max stat |
|---|---|---|---|
| Snorlax | `EVs 32 HP / 32 Def / 2 SpD` | **66** | 32 |
| Sinistcha | `EVs 32 HP / 13 Def / 7 SpA / 14 SpD` | **66** | 32 |
| Sinistcha-Masterpiece (Arsal's Indianapolis team) | `EVs 32 HP / 7 Def / 27 SpD` | **66** | 32 |

Three independent spreads, each summing to **exactly 66** with a per-stat maximum of **exactly 32**. Those are Stat Points — the Champions budget CLAUDE.md names (66 total, 32 per stat) — printed under the label "EVs". A reader who copies those numbers into a Showdown EVs line gets a near-uninvested Pokémon. This is the first *direct competitor* evidence (rather than inference) that nobody else models SP natively, and it is checkable in one page load.

Sources: [teamsheet.gg](https://teamsheet.gg/) · [/teams](https://teamsheet.gg/teams) · [/devlog](https://teamsheet.gg/devlog) · [/about](https://teamsheet.gg/about) · [/generator](https://teamsheet.gg/generator) · [Arsal's Indianapolis report](https://teamsheet.gg/t/arsal-s-indianapolis-regional-champion-team-hnyckc) · [Smogon announcement](https://www.smogon.com/forums/threads/teamsheet-gg.3784020/)

### 1.3 `openteamsheets.com` — brand-new entrant that owns the "open team sheets" keyword. **MEDIUM on features, HIGH on novelty.**

`grep -ril openteamsheets .swarm/` → **zero hits**. No Smogon announcement thread found (two queries), so this is unannounced and recent.

- Self-description: *"A free hub for finding, building and sharing Pokémon Champions VGC teams."*
- Homepage declares the live format as **"Regulation M-D · rules still being added"** — i.e. they are on M-D but openly incomplete on legality.
- [`/builder`](https://www.openteamsheets.com/builder): New team / Import team, and *"open a tournament team in the builder from its page"* — so they have tournament team pages feeding a builder, the exact flow r2-14-12 rec R2-5 proposed for us.
- [`/community`](https://www.openteamsheets.com/community): *"No community teams yet. Published teams will appear here."* — **an empty community page is strong evidence of a very recent launch.**
- Negation search is a stated feature ("not Sneasler").

The strategic point is the domain, not the product: **"open team sheet" / "OTS" is the highest-intent vocabulary in the format** (r3 pain point 6, r4 rec 4.3), it is a mandatory tournament artifact, and an exact-match domain now sits on it. Our OTS work lives behind a modal with no addressable URL (r3 pain point 6: *"there is no `/s/<id>/sheet` URL"*). That gap just got a competitor with a matching domain.

### 1.4 Showdown's teambuilder **does** import a PokePaste URL — r1-14-12's headline "OVERTURNED" finding 1.1 is itself wrong. **MEDIUM-HIGH, and the most actionable item in this report.**

r1-14-12 §1.1 declared, as its single most load-bearing correction: *"Showdown reads PokePaste links natively… **This appears to be false**"* (MEDIUM-HIGH), and rebuilt its positioning on "the moat is habit, not plumbing".

Contrary evidence found this run, from two independent directions:

1. A Smogon feature request is titled **"Done - Let us paste teams.pokemonshowdown.com links into the teambuilder, *just like pokepastes*"** — [thread 3789808](https://www.smogon.com/forums/threads/let-us-paste-teams-pokemonshowdown-com-links-into-the-teambuilder-just-like-pokepastes.3789808/). The title's premise is that pokepaste URL import already works; the thread is marked **Done** with the developer replying *"it's done and live on the new client now."* Search index reports the thread as ~73 days old ⇒ **approximately mid-to-late October 2026**. Not a December delta, but it was not in any prior report.
2. Third-party guides describe the mechanic concretely: you click **"Import from Text or URL"** and paste the URL — [vgcguide.com/checking-everything](https://www.vgcguide.com/checking-everything), corroborated by [crob.at's share guide](https://crob.at/guide/share-showdown-teams) and [pokestats.gg](https://pokestats.gg/team-builder) (*"PokePaste URLs work in the same Import dialog"*). No source reports the URL route failing.

I could **not** verify the one thing that decides how big this is: **whether Showdown's importer fetches an arbitrary URL or only an allowlist of hosts.** `github.com` code search on `smogon/pokemon-showdown-client` requires sign-in and returned nothing; `www.smogon.com` does not resolve.

**Why it matters:** if the importer is not host-allowlisted, then r1-14-12 rec 4.1 (`/s/[id]/raw`) is not merely "become machine-readable" — **a VGC Team Report URL would paste directly into the Showdown teambuilder**, which is a far larger prize than the ticket as written claims, and would make us a drop-in peer of pokepast.es inside the tool players actually use. If it *is* allowlisted, the ticket's value is unchanged. One person with Showdown open settles it in thirty seconds.

### 1.5 Three adjacent new tools, none previously reported. **LOW-MEDIUM each; listed for the record, none recommended.**

- **Stockkarp** — VGC replay-review tool for Showdown; scores each board state and move, steps through turns, suggests alternatives. Public beta, sign-in required, Chrome extension. *"Each review asks for your team, which is required for closed team sheet games."* **Supports Reg M-C only** — see §3. [Smogon 3789821](https://www.smogon.com/forums/threads/stockkarp-a-vgc-game-review-tool.3789821/). Not in corpus.
- **Mew's Truck** — a top-ranked VGC ladder bot whose **"Matchup Lab"** takes two pasted teams and simulates tens of thousands of games to recommend each side's best leads. [Smogon 3789554](https://www.smogon.com/forums/threads/new-name-mews-truck-1-ranked-vgc-bot-what-do-i-do-with-this-thing-now.3789554/). Not in corpus. This is the only tool found that *generates* matchup/lead guidance rather than asking the author to type it — adjacent to our MatchupPlanSlide.
- **LoryColo/reportbuilder** ("Team Report Builder", Italian, GitHub Pages + Firestore) — read first-party on `github.com`, so **HIGH** on features: live-preview report editor, **team versions with "Duplicate as new version" and "Mark changes" to highlight diffs**, round-by-round tournament tracking (opponents, countries, opponent teams, YouTube/Twitch links), matchup notes with Favorable/Even/Hard labels and lead/back plans, inline sprite syntax, export to `.zip`/`.md`. Google sign-in; per-report sharing by email. 22 commits; no date visible. No Champions, M-D, SP or password support. [github.com/LoryColo/reportbuilder](https://github.com/LoryColo/reportbuilder). Not in corpus.

### 1.6 PokeStats.gg has a dated M-D hole, and share links that expire. **LOW-MEDIUM (its own pages).**

[`pokestats.gg/team-builder`](https://pokestats.gg/team-builder) — Champions + VGC + Smogon builder with PokePaste/Showdown import-export; sharing *"stores a copy of the team and its format on the server and creates a short link"* which **expires one year after first shared**; saving to a "Box" needs an account. Its competitive page states **Reg M-D is not yet live and M-D usage data is expected early January**. Mentioned in two May-2026 reports as a name only; the expiring-link and M-D-gap facts are new.

### 1.7 Negative results worth recording (so the next run does not redo them)

- **VGCPastes:** no change found. Two queries; search returned nothing but unrelated regulatory-affairs pages. The 171-teams/154-codes M-D figure in r2-14-12 could not be refreshed. **The ~July 2026 mobile-app claim remains single-source and unverified for a second consecutive run** — stop re-listing it as a fact.
- **Limitless:** no dated change found. Its `limitlesstcg.com/category/website-news` page mentions a redesign, a card database and an "enhanced Rankings" tool, **all undated**, and is TCG-side. Third-party Limitless mirrors (Pikalytics, pokebase) show indexed VGC events no newer than Oct 2026 — suggestive of a crawl lag, not a Limitless change. No evidence either way on the API ToS question r2 left open.
- **Trainer Hill:** zero results. Still TCG-only. r2-14-12's conclusion ("not a VGC competitor, treat as a blueprint") stands; **it should be dropped from the briefed set** — it has produced no finding in three consecutive runs.
- **PokePaste:** still unmaintained. First-party read on `github.com`: newest issues are **#337 "Sinistcha image is broken" (24 Dec 2026)**, #336 (6 Dec), #335 (2 Dec); **issue #329 "The future of pokepast.es" (14 Sep 2026) still has no maintainer reply** — now 3.5 months. Open issue count 173 (was 172 on 14 Dec). The commit list on both `main` and `master` renders empty to WebFetch, so I cannot confirm commit dates. **HIGH** on the issues; the sprite-rot and abandonment patterns are already in r3 and are not re-reported.
- **Play! Pokémon Access (TPCi, official):** checked as an existential-risk probe. **No VGC team-list feature.** Bulbapedia's version history ends at **1.11.1 (iOS 19 Oct 2026 / Android 16 Oct 2026)**; the only build-related feature is a **TCG** Deck Builder ("create, manage, validate, test, import, export, and share") added in 1.11.1. No December release. Reassuring, and worth re-checking each run: a VGC analogue of that TCG deck builder would be the single largest threat to this product.
- **crob.at, PokeBin, vgc.tools, game8 Team Sharing Board, pokestats.gg, rankedboost, VGCHelper, chomplab, vrpastes, vgcmulticalc:** all already covered, chiefly in `r-market-competitors-07-12-26.md` §"a new cohort is attacking exactly our lane". **Not re-reported** — see §3.

---

## 2. Unmet needs worth building

Only needs that are *new or newly evidenced* this run. Each is tied to a specific piece of evidence above, not to vibes.

### 2.1 A machine- and Showdown-readable representation of a share — with the Showdown-import question settled first

Evidence: §1.4. r1-14-12 already has the ticket (`/s/[id]/raw` + `/s/[id]/json`, CORS-open) and rated it Urgent on the "PokePaste's `/json` is the asymmetry" argument. What is new is that the prize may be considerably larger: a raw-text URL that Showdown's "Import from Text or URL" accepts turns our share link into a *playable* artifact, not just a readable one. The build is unchanged; the **verification step before building is new and cheap**. Do not re-ticket the endpoint — attach the check to it.

### 2.2 An addressable Open Team Sheet URL, before the exact-match domain takes the term

Evidence: §1.3 (`openteamsheets.com`), plus r3-14-12 pain point 6 (our OTS output is a modal with no URL) and §1.2 (teamsheet.gg puts entries on the *unmodified official* Play! Pokémon PDF). Three independent tools now treat the team sheet as an addressable, linkable artifact; ours is the only one trapped behind a builder modal. The gap is a route, not a renderer — `OTSSheetModal`'s data path (`teamToOpenSheet`) already exists. This is the cheapest way to defend a term we are about to lose to a domain name.

### 2.3 Say "Stat Points", in the UI and in the OG card, where competitors say "EVs"

Evidence: §1.2 — three live teamsheet.gg reports print SP values under an "EVs" label, each summing to exactly 66. §1.1 — Pikalytics now publishes an SP guide and EV converter, so the *explainer* lane is closing even as the *rendering* stays wrong everywhere else. The asset here is not a feature, it is a visible correctness claim: an SP-labelled spread with a `66 / 66 · max 32` budget readout is a one-glance proof that we are the only tool that knows what the numbers mean. Our engine already computes it (`convertToChampionsSp`); the gap is that a stranger who lands on a report cannot tell our numbers from a competitor's mislabelled ones.

### 2.4 Generated lead/matchup guidance, not a blank box

Evidence: §1.5 (Mew's Truck "Matchup Lab" — paste two teams, simulate, get best leads) and §1.5 (LoryColo's "Mark changes" version diff). r3-14-12 rec R3 already proposed auto-drafting *spread* rationale; this is the adjacent and now-evidenced case: nobody has shipped generated *lead* guidance attached to a report, but a ladder bot has shipped the engine for it. Flagged as a direction, **not** proposed as a ticket — it is well over a day and the swarm board does not need another speculative one.

---

## 3. Already known — pointer only, deliberately not re-reported

Verified against the corpus by grep before writing. Each of these came up in my searches and is **not** a finding:

| Topic | Already in |
|---|---|
| crob.at as a full PokePaste alternative (multi-team pastes, PokePaste + `psim.us` + `teams.pokemonshowdown.com` URL import, REST API, public gallery, no login, OG previews, Showdown auth) | `r-market-competitors-07-12-26.md` §"new cohort", Risk 2 — covered in more detail than I could add |
| PokeBin fork (fixes OTS spacing parse failures) | `r-market-competitors-07-12-26.md`, `r-community-sentiment-07-12-26.md` |
| chomplab.app, vrpastes.com (password-protected OTS/CTS), vgcmulticalc.com (SP-or-EV toggle) | `r-market-competitors-07-12-26.md` §"new cohort" |
| vgc.tools, pokemon-zone, pokebase, metavgc, munchstats, poketools, dittobase, champdex, rankedboost | r1/r2-14-12 §5, `r-market-competitors-07-12-26.md`, `r6-seo-16-11-26.md` |
| Pikalytics M-D surface (`/ai/team/gen9championsvgc2026regmd`, `/topteams`, `battledataregmbs3`, locale variants, stateless encoded share links + `/image`) | `r6-seo-14-12-26.md` line 36, `r1-competitors-14-12-26.md` §1.2/§3.1, `r7-aeo-26-10-26.md` |
| Showdown's new client moved sharing off PokePaste; "too many clicks"; autoconfirmed gate; team-dump culture | `r3-reddit-sentiment-14-12-26.md` pain point 1 & 11 |
| PokePaste unmaintained / issue #329 / sprite rot / teams filed as issues / `noindex` / no viewport meta | `r3-reddit-sentiment-14-12-26.md` 2–5, `r1-competitors-14-12-26.md` §2.3 |
| Replica/Team ID codes: 10 slots, overwrite on re-share, penalty risk, "rental" vs "Team ID" vocabulary | `r4-creator-sentiment-14-12-26.md` §4.2, `r3` pain point 7, `r-community-sentiment-07-12-26.md` §7–8 |
| Reg M-D dates (2 Dec 2026 – 3 Mar 2027), 4 new Megas (Latias, Latios, Heatran, Tatsugiri), our validator typed to M-C only | `r3-reddit-sentiment-14-12-26.md` pain point 13, `r-market-competitors-07-12-26.md` CORRECTION 1 + Risk 3 |
| VR Pastes exists with password protection (and was updated for M-D on ~2 Dec 2026) | `r3-reddit-sentiment-14-12-26.md` pain point 8; the M-D update is confirmed by [a Victory Road X post](https://x.com/VGCVictoryRoad/status/2128096861571481926) but predates the delta window |
| Game8 Team Sharing Board, VGCHelper MCP, Victory Road report pipeline, Trainer Hill as blueprint-only | `r-market-competitors-07-12-26.md`, `r4-creator-sentiment-14-12-26.md`, `r2-competitors-14-12-26.md` §2 |

**On M-D tool support (brief item 4), the honest state:** every finding is either already in `r3`/`r-market` or is a negative. New *this* run: `openteamsheets.com` is live on M-D but says "rules still being added" (§1.3); `pokestats.gg` has **no** M-D data until "early January" (§1.6); `Stockkarp` supports **M-C only** (§1.5); `teamsheet.gg` has a live M-D report library (§1.2); Pikalytics' guides hub is M-D-branded and was touched 18 Dec (§1.1). The pattern — that several competitors are *behind* on M-D while Pikalytics and teamsheet.gg are ahead — is the only genuinely new M-D information, and it does not change the standing ship decision, which is Manraj's.

---

## 4. Ticket candidates

Four, maximum, and each is new rather than a restatement. Two are small verifications attached to work that already has a ticket; I have scoped them that way deliberately given 108 unimplemented `auto-research` tickets on the board.

### T1 — Verify whether Showdown's "Import from Text or URL" accepts a non-pokepaste URL, and record the answer on the existing `/s/[id]/raw` ticket
**Priority: High · Confidence: high (that the check is cheap and decisive) · Size: 15 minutes, no code**
Open Showdown's teambuilder, click Import from Text or URL, paste (a) a `pokepast.es` URL, (b) an arbitrary plain-text paste URL on another host. Record the result as a comment on the existing raw/json ticket. If arbitrary hosts work, the endpoint's payoff changes from "machine-readable" to "pasteable into Showdown", which should re-rank it; if they do not, the ticket is unchanged and we have stopped a wrong premise (§1.4) from propagating further. **No new engineering ticket — this attaches to one that already exists.**

### T2 — Addressable Open Team Sheet route at `/s/[id]/sheet`
**Priority: High · Confidence: med-high · Size: ~1 day**
Expose the existing `OTSSheetModal` / `teamToOpenSheet` output at a real URL: an OTS-level view (species, item, ability, moves, Tera; stats and Nature withheld, per the official handbook line) plus the A4 PDF, honouring `privateFields` and the share's visibility. Add it to the sitemap and `llms.txt`. Rationale: §1.3 — an exact-match `openteamsheets.com` is now live on the term, teamsheet.gg prints to the unmodified official PDF, and ours is the only OTS output in the space with no link. This is a route over an existing renderer, not new UI, and it is the defensible half of r3's rec R1 without the password/embargo scope.

### T3 — Label Stat Points as SP with a visible `66 / 66 · max 32` budget readout on the report and the share card
**Priority: High · Confidence: high · Size: ~1 day**
Where a Champions-regulation report renders a spread, label it **SP** (not EVs) and show the budget used against 66 with the per-stat 32 cap, on `PokemonCard`, `PokemonDetailSlide` and the team graphic. Rationale: §1.2 — a direct competitor renders SP values under an "EVs" label on live Reg M-D reports (three spreads, each summing to exactly 66, max exactly 32), and §1.1 — Pikalytics is now publishing the SP explainer content, so the correctness claim has to be visible *in the artifact* rather than only in a tools page. `convertToChampionsSp` already produces the numbers; this is labelling and a budget line. Needs a vitest beside it asserting the readout against a 252/252/4 → 65-of-66 case (the artifact the community itself trips over).

### T4 — Add `teamsheet.gg` and `openteamsheets.com` to the tracked competitor set, and drop Trainer Hill from it
**Priority: Medium · Confidence: high · Size: ~1 hour, docs only**
Record both in whatever file the swarm briefs read from, with the one-line characterisations in §1.2 and §1.3, and retire Trainer Hill (TCG-only; three consecutive runs with zero findings; already settled as blueprint-not-competitor in `r2-competitors-14-12-26.md` §2). Rationale: `teamsheet.gg` launched **10 June 2026** and survived ten teardowns unseen because the briefed set is a fixed list of five sites, four of which are now static. The brief itself is the bug.

---

## 5. What a human should check before acting

1. **Showdown URL import allowlist** (T1) — gates how we rank the raw/json endpoint. Could not be read: `smogon.com` does not resolve and GitHub code search needs sign-in.
2. **teamsheet.gg's devlog past 19 June 2026** — one page load. Everything in §1.2 about its *current* feature set is snippet-derived; the SP-labelling finding is the only part that is arithmetically certain.
3. **`openteamsheets.com` ownership and launch date** — an empty `/community` page is suggestive, not proof. If it is a one-weekend project, T2's urgency drops (though the term still matters).
4. **Pikalytics `/guides` full index** — I confirmed three pages by snippet. If the hub is larger than that, §1.1 understates it.
5. **Network settings.** Every run since May has burned budget rediscovering that only `github.com` is reachable. Allowing `pokepast.es`, `pikalytics.com`, `play.limitlesstcg.com`, `docs.limitlesstcg.com`, `teamsheet.gg`, `openteamsheets.com`, `crob.at`, `victoryroad.pro` would convert this role from snippet-archaeology to first-party reads. Reddit and X cannot be fixed this way (crawler-level block) and should be dropped from the brief or supplied as pasted text.

## Sources

Read first-party on `github.com` (HIGH): [felixphew/pokepaste issues](https://github.com/felixphew/pokepaste/issues) · [issue #329](https://github.com/felixphew/pokepaste/issues/329) · [shairaba/showdown-team-sharer](https://github.com/shairaba/showdown-team-sharer) · [LoryColo/reportbuilder](https://github.com/LoryColo/reportbuilder)

Snippet-derived: [pikalytics.com/guides](https://www.pikalytics.com/guides) · [/guides/stat-points](https://www.pikalytics.com/guides/stat-points) · [/guides/vgc-team-building](https://www.pikalytics.com/guides/vgc-team-building) · [/damage-calculator](https://www.pikalytics.com/damage-calculator) · [/team/gen9championsvgc2026regmdbo3](https://www.pikalytics.com/team/gen9championsvgc2026regmdbo3) · [teamsheet.gg](https://teamsheet.gg/) · [teamsheet.gg/teams](https://teamsheet.gg/teams) · [teamsheet.gg/devlog](https://teamsheet.gg/devlog) · [teamsheet.gg/generator](https://teamsheet.gg/generator) · [teamsheet.gg Arsal report](https://teamsheet.gg/t/arsal-s-indianapolis-regional-champion-team-hnyckc) · [Smogon: teamsheet.gg](https://www.smogon.com/forums/threads/teamsheet-gg.3784020/) · [openteamsheets.com](https://www.openteamsheets.com/) · [/builder](https://www.openteamsheets.com/builder) · [/community](https://www.openteamsheets.com/community) · [Smogon: teams.pokemonshowdown.com link import — Done](https://www.smogon.com/forums/threads/let-us-paste-teams-pokemonshowdown-com-links-into-the-teambuilder-just-like-pokepastes.3789808/) · [Smogon: Return pokepaste to new client](https://www.smogon.com/forums/threads/return-pokepaste-to-new-client-new-way-of-sharing-teams.3788776/) · [vgcguide.com/checking-everything](https://www.vgcguide.com/checking-everything) · [crob.at share guide](https://crob.at/guide/share-showdown-teams) · [Smogon: Stockkarp](https://www.smogon.com/forums/threads/stockkarp-a-vgc-game-review-tool.3789821/) · [Smogon: Mew's Truck](https://www.smogon.com/forums/threads/new-name-mews-truck-1-ranked-vgc-bot-what-do-i-do-with-this-thing-now.3789554/) · [pokestats.gg/team-builder](https://pokestats.gg/team-builder) · [pokestats.gg/competitive](https://pokestats.gg/competitive) · [rankedboost Champions builder](https://rankedboost.com/pokemon-champions/team-builder/) · [Bulbapedia: Play! Pokémon Access](https://bulbapedia.bulbagarden.net/wiki/Play!_Pok%C3%A9mon_Access) · [Bulbapedia: Regulation Set M-D](https://bulbapedia.bulbagarden.net/wiki/Regulation_Set_M-D) · [Victory Road: Champions Regulations](https://victoryroad.pro/champions-regulations/) · [Victory Road X post: VR Pastes updated for M-D](https://x.com/VGCVictoryRoad/status/2128096861571481926) · [limitlesstcg.com website news](https://limitlesstcg.com/category/website-news) · [Game8: Team Sharing Board](https://game8.co/games/Pokemon-Champions/archives/Team-Share)
