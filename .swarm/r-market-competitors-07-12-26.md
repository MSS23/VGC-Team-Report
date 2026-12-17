# R-MARKET — Competitor Teardown, VGC / Pokémon team-sharing landscape

Agent: market researcher (overnight swarm). **Read-only.** No posts, comments, sign-ups, form fills or DMs were made. No repo file edited except this one. No commit.
Date: 7 December 2026.

---

## Method & evidence limits (read before trusting any number)

**`WebFetch` was DNS-blocked for every competitor domain in this container** (`getaddrinfo ENOTFOUND` on `pokepast.es`, `www.pikalytics.com`). This matches the 26 Oct 2026 run. **Zero first-party pages were read.** Everything below is from `WebSearch` index snapshots (titles, URLs, extracted snippets) plus direct reads of our own repo.

Consequence: competitor feature claims are **snapshot-derived and may lag the live site**. I have not seen a competitor's UI. Per the brief, I do not assert format support that I did not see evidenced; where evidence is older than mid-2026 it is marked **STALE**.

Hosts needing allow-listing for a future run: `pokepast.es`, `pikalytics.com`, `play.limitlesstcg.com`, `limitlesstcg.com`, `docs.limitlesstcg.com`, `trainerhill.com`, `crob.at`, `victoryroad.pro`, `vrpastes.com`.

### Confidence key

| Label | Means |
|---|---|
| **HIGH** | Corroborated across ≥2 independent queries with consistent specifics, OR read directly from this repo. |
| **MEDIUM** | Single credible source, or several sources agreeing only in outline. Directional; don't quote the number. |
| **LOW** | Single promotional/secondary source, or a vendor's own marketing page. |
| **UNVERIFIED** | Could not establish this run. Stated as a gap, not a finding. |
| **STALE** | Source evidence predates mid-2026. Possibly no longer true. |

---

## CORRECTION 1 — the current format is Reg M-D, not M-C

`CLAUDE.md` states Champions Reg **M-C** is current, Sep 9 – Dec 2 2026. **As of today that is out of date.**

- **Regulation Set M-D began 02:00 UTC, Wednesday 2 December 2026** and runs to approximately 01:59 UTC 3 March 2027. **HIGH** (multiple independent outlets plus a Bulbapedia page; Pokémon Zone carries a dedicated `/champions/regulations/m-d/` page).
- End date is **CONTRADICTORY** across outlets: most say 3 Mar 2027, Game8 and The Big Lead say 6 Mar 2027. Do not hard-code the end date from this report.
- M-D is a **further superset**: everything legal in M-A/M-B/M-C stays legal. New additions reported include **Mega Latias, Mega Latios, Mega Heatran, Mega Tatsugiri**. New-Pokémon count is **CONTRADICTORY** (20+4 / 22 / 24 depending on outlet). One source cites 275 Pokémon and 85 Megas legal. **MEDIUM** on the specific roster, **HIGH** that M-D exists and is superset-shaped.
- Nuance worth flagging to Manraj: **the first regional (Las Vegas) was reported as continuing on M-C**, so M-C is not dead for in-person play. **MEDIUM.** A format selector that silently jumps everyone to M-D would be wrong.

**Competitors are already live on M-D.** Pikalytics serves `Reg M-D` landing pages in at least ES/IT/FR locales and lists M-D Limitless events; Pokémon Zone has an M-D regulation page and an M-D "best teams" page citing 1,469 teams; Limitless is running M-D events (e.g. "Talon's FIGHT CLUB #112 POKEMON CHAMPIONS REG M-D"); metavgc.com has `/regulations/regulationm-d`. **HIGH.** The CLAUDE.md note that "Reg M-D format work is held until he says ship" is now a live competitive cost, not a neutral deferral.

## CORRECTION 2 — Trainer Hill is not a VGC competitor

The brief lists Trainer Hill as a VGC tournament-data competitor. **On this evidence it is a Pokémon TCG analytics site, not VGC.** Its own tool index (`tools.trainerhill.com`) and GitHub org describe TCG metagame share, decklist analysis, card adoption, matchup win rates, tier-list creator, deck diff and prize checker. I found **no evidence of any VGC product at trainerhill.com**, in 2026 or otherwise. **MEDIUM-HIGH** (negative claim from absence of search evidence, but its own tool listing is affirmatively TCG-only).

It is still worth one thing to us: **its monetisation model.** `plus.trainerhill.com` is a **Patreon-exclusive** "battle journal" — i.e. free analytics, paid personal-history layer. That is the closest analogue to a paid tier a tool like ours could run, and it is the pattern to study. **MEDIUM.**

---

## Comparison table

| | **Pikalytics** | **PokePaste** | **VGCPastes** | **Limitless** | **Trainer Hill** |
|---|---|---|---|---|---|
| **One job** | "What do good players run on species X?" | "Turn my clipboard into a link." | "Here is every tournament team, as a spreadsheet." | "Run and record the tournament." | TCG meta analytics (**not VGC**) |
| **Primary artifact** | Their data page (species / event) | Your paste, at a URL | A Google Sheet tab | Event page + standings + team lists | TCG deck/meta pages |
| **User-generated object?** | **Yes, newly** — saved teams, share link, share image (**HIGH**, see below) | Yes — the paste is the whole product | No (curators ingest; you submit) | Yes — your registered team list | No |
| **Anything like a "team report"?** | No. Builder export ≠ report. No prose, no matchup plan. | **No, deliberately.** It is a pastebin; no analysis layer. | No — rows, not narrative | No — results, not reasoning | No |
| **Sharing mechanism** | Share link + **Share Image** button; Copy Team; Pokepaste export (**HIGH**) | URL; no auth; link-as-access-control | Sheet link (`tinyurl.com/vgcpastes2026`) + X posts | Public event URL; open-team-list display | Site URL |
| **Accounts required?** | No for data; builder saves to **browser** (**MEDIUM**) | No | No | Yes, to play/organise | No |
| **Monetisation** | Display ads + "Advertise on Pikalytics" + "Support Us"; paid native app. Builder explicitly **free** incl. save/share/export (**HIGH** on free builder; **MEDIUM** on ad/donation mix, **not re-verified this run**) | None evident. Open source (BSD), Go rewrite in v3. Community-run, "occasional downtime" (**MEDIUM**) | None evident — volunteer community operation (**MEDIUM**) | **Free for organisers and players; "currently we do not plan payment integration"** (**HIGH**, official docs). Entry fees handled off-platform via entry codes | **Patreon** (`plus.trainerhill.com`) (**MEDIUM**) |
| **API** | `/ai/...` markdown mirror + `llms.txt` (**HIGH**, as of Oct run; **not re-verified**) | None (format *is* the API) | None official; third parties scrape the sheet | **Yes** — `play.limitlesstcg.com/api`, `X-Access-Key`, `/tournaments`, `/tournaments/{id}/details`, filters incl. `game=VGC`. **Key is approval-gated** via user API settings (**HIGH**) | UNVERIFIED |
| **Champions / M-D status** | M-D pages live, multi-locale; ingests Limitless M-C **and** M-D events (**HIGH**) | Format-agnostic — it never validates anything, so M-D "works" trivially (**HIGH**) | Repo covers M-A/M-B/M-C; counts vary wildly by source (M-C 463 vs 955). M-D **UNVERIFIED** | Running M-D events now (**HIGH**) | N/A |
| **Does better than us** | Cold-start with zero input; archive back to vgc2015; population-level usage + rating-band reweighting; native iOS/Android app; multi-locale SEO; AEO surface | Frictionlessness. Zero fields, zero account, instant, universally recognised in Discord. Format rotations cannot break it | Human curation + **replica codes attached to teams**; the canonical "where did this team come from" source; feeds metavgc, MunchStats, VGC Multi Calc | Ground truth for results; it *is* the record. Free + API makes it the substrate everyone else builds on | Paid-tier playbook |
| **Does worse than us** | No analysis of *your* team's coherence/legality; no SP semantics (**MEDIUM**, inferred); ads degrade reading; builder state is browser-local, not a durable hosted artifact | **Sprites break** — a browser extension (`pokepastefix`, releases through Sep 2026) exists purely to fix missing images; no social embed preview; one team per paste; no analysis; community calls it "outdated" (**HIGH**) | Not a product — no per-team page, no analysis, spreadsheet UX on mobile is poor; curation lag | Not a reasoning artifact. Tells you *what* won, never *why* | Wrong game |

### Per-site notes that matter

**Pikalytics — the encroachment is real and is the headline risk.** Its team-builder FAQ now reads: *"You can save teams in your browser, copy a team, share it with a link, or export a team image to post in tournament reports, Discord, or social media"* and *"Building, saving, sharing, and exporting teams is completely free."* The OU builder toolbar shows **Copy Team / Share Team / Share Image / Import / Export / Pokepaste**. **HIGH** (corroborated across multiple builder-page snippets in different formats). Note two caveats: the `/team` page snippet said **"usage data last updated May 2026"** (**STALE** — may be a cached snapshot rather than true staleness), and Pikalytics reuses "Pokemon Champions" page templates onto non-Champions formats, so title text is not reliable evidence of format support. Unknown: whether share links are server-hosted or URL-encoded, and whether they persist. **UNVERIFIED and worth one fetch when DNS allows** — it decides whether they have a durable artifact or just a querystring.

**PokePaste — incumbent by inertia, eroding.** Open source, BSD, Go v3, `felixphew/pokepaste`. Access control is "anyone with the link"; a Smogon post calling pastes "private" is a forum opinion, not policy (**CONTRADICTORY**, resolve as link-based access). Signals of erosion: the `pokepastefix` extension for broken images, the **PokeBin** fork, and an open Smogon thread *"Return pokepaste to new client / New way of sharing teams"* arguing pokepastes is "just outdated." **HIGH** that dissatisfaction exists; **MEDIUM** on its scale. What it deliberately does not do: validate, analyse, authenticate, preview socially, or hold more than one team.

**A new cohort is attacking exactly our lane — this is more important than any of the five briefed sites.** Visual/structured paste-sharing entrants found this run: **crob.at** (self-described "best PokePaste alternative"; sprites, item icons, multi-team pastes, PokePaste URL import, Showdown share-link import, **REST API**, **public team gallery**, no login; built by "Sergio," stated Showdown staff — **LOW-MEDIUM**, all from its own marketing); **chomplab.app/pastes** (Closed *and* Open Team Lists, Open hides spreads/IVs); **vrpastes.com** (public Open Team Lists or **password-protected** pastes; used by Victory Road for event team lists — **MEDIUM**); **vgcmulticalc.com/paste/** (SP-or-EV toggle, open team sheet or password, "Show SPs"); plus **pokemon-zone.com**, **metavgc.com**, **munchstats.com**, **pkmnteambuilder.com**, **vantagevgc.com**, **retreatcost.com**, **pokereplicas.com**. **HIGH that this cohort exists and is active; LOW-MEDIUM on any individual feature list** (mostly vendor self-description).

**Victory Road is the real incumbent for the "team report" artifact.** `victoryroad.pro/sv-reports/` is *"all our team reports written by their very own creators, compiled in this page."* The cultural artifact is a **long-form, authored, prose write-up** — e.g. a linked "Team Report & Warstory" from the 2025 Senior World Champion, and a 2014 World Champion "Follow Me: Team Report." **HIGH** that this genre is long-established and editorially curated. This is the thing our product name claims. We are not competing with a pastebin for this; we are competing with a blog post and a Google Doc — and losing on narrative, winning on structure.

---

## The Champions-native fact that reframes everything: Replica Team codes

Pokémon Champions ships a **first-party in-game team-sharing primitive**: a short alphanumeric **Replica Team code** (e.g. `QGYAG5WE3C`, a Mega Charizard Y team attributed to LenVGC). A player opens Replica Teams → "Share Your Battle Teams" → a code appears under View Details; another player types the code and the whole team imports into a squad slot. **HIGH** that the feature and code format exist (many independent outlets, consistent code shape and flow). Details that are **MEDIUM/CONTRADICTORY**: the exact menu path, whether it's under Train or Team Management, and whether up to 10 teams can be stored. Known friction: codes are **case-sensitive**, you must already **own the base species and all held items**, the imported team is **not battle-ready** (movesets need checking), and **VP spent adjusting a copied team is unrecoverable**.

Why this matters more than anything else in this report:

1. **The unit of sharing in Champions is drifting from the paste to the code.** Codes are spread on Reddit, Discord and X; community spreadsheets track them; VGCPastes attaches replica codes to its Worlds teams; Victory Road runs a `/champions-replica/` page; vgcmulticalc and metavgc surface replica codes alongside teams; `pokereplicas.com` appears to exist purely as a replica-team app (**LOW** — the name did not resolve in a second query).
2. **Our product has zero replica-code support.** I grepped the repo: the only matches for `replica` are three unrelated code comments (`replicates extractSpecies() logic`, `replicate the base64url encode/decode`, `Replicate the dedup query`). **HIGH, repo-verified.** There is no parse, no display, no generate.
3. A report that doesn't carry the code is missing the field the reader most wants to copy, and the code is the natural reason to open a hosted page rather than read a flat paste.

---

## Where our product already stands (repo-verified, HIGH)

Worth stating so the recommendations don't duplicate shipped work. `src/app/` and `src/app/api/` already carry: `embed/[id]`, `api/oembed` (so social/rich embeds exist), `api/team-graphic` + `src/lib/sharing/team-graphic-image.tsx` (image export), `quick-share` (guest links, 30-day TTL, cookie-owned, no account), `explore` + `explore/spreads/[species]` (public gallery + SEO spread pages), `spotlight`, `reactions`, `comments`, `collaboration`, `compare`, `tournaments`, `api/pokepaste` + `components/input/LimitlessImport.tsx` (import from both incumbents), `OTSSheetModal.tsx` (open team sheet), and `src/lib/sharing/redact-paste.ts` — per-field privacy (`evs`/`ivs`/`nature`/`item`) that **fails closed** on malformed input. That redaction feature is genuinely ahead of chomplab/vrpastes-style OTS, which only toggle wholesale.

The notable private-only asset: **`match_logs`** (`src/lib/db.ts`) holds `result` (win/loss/tie), `game_count`, `tournament_name`, `opponent_archetype`, `notes`, and a nullable `share_id`. `src/app/api/match-log/route.ts` is **fully auth-gated and `user_id`-scoped on every verb**. So we already collect the one thing no competitor has — *how the team actually did* — and we show it to nobody.

---

# The three questions

## Q1 — The single clearest unmet need

**Nobody connects a team to the reasoning and the result behind it, in a durable artifact the builder owns.**

The landscape splits cleanly and leaves one hole:

- Pikalytics, Pokémon Zone, VGCPastes, Limitless, MunchStats all answer **"what"** — aggregate usage, who ran what, who won. None answers "why these 66 SP, why this item, what does this beat."
- PokePaste, crob.at, chomplab, vrpastes all answer **"here is the list"** — transport, with increasingly pretty rendering. None of them hold an argument, and none of them know whether the team won.
- Victory Road answers **"why"** properly — authored prose team reports — but as **editorially curated long-form**. It is slow, gatekept, and effectively unavailable to the 7-2-at-a-weekly player. It is also unstructured: a Victory Road report cannot be diffed, filtered, or turned into a speed tier.

So the hole is the **self-serve, structured, outcome-attached team report**: the mid-tier player's write-up, generated in minutes rather than written in an evening, carrying both the reasoning *and* the record. Confidence: **HIGH** on the shape of the gap (it falls out of the table above, not from one source); **MEDIUM** that players will supply the reasoning — that is a behavioural bet, and the `match_logs` table being auth-only means we have no public evidence yet of how many fill it in.

The sharpest wedge inside that gap is **outcome attachment**. "Here is my team" is a commodity that four products give away free. "Here is my team, here is why, and here is the 7-2 it went at Sitrus-Series #72" is something no competitor in this teardown can produce — Limitless has the result but not the reasoning, Victory Road has the reasoning but not the structure, and we already have the data for both sitting in a private table.

## Q2 — Where we are most at risk of being made redundant

Three risks, worst first.

**Risk 1 (highest) — Pikalytics absorbs the artifact.** This is the acute one, and it changed since the briefed competitive set was drawn up. Pikalytics now has **Save / Share Team / Share Image, free**, bolted to the thing we cannot build: the usage corpus, the 2015-onward archive, rating-band reweighting, a native app, multi-locale SEO and a shipped AEO surface. If their share link becomes a durable hosted page rather than a querystring, they have a report artifact backed by data we don't have, in front of an audience we don't have. **Confidence HIGH** on the buttons existing; **MEDIUM** on strategic intent; **UNVERIFIED** whether links are server-hosted — that single unknown is the most valuable fetch on this list.

**Risk 2 — the visual-paste cohort commoditises "pretty paste."** crob.at, chomplab, vrpastes, vgcmulticalc and pkmnteambuilder are converging on sprites + spread display + OTS toggles + password protection + galleries, free and login-free. **Every feature we have that is only "PokePaste but nicer" is on a path to zero differentiation.** crob.at specifically has a public team gallery and a REST API — the two things that would otherwise be our network-effect moat. Confidence **MEDIUM-HIGH** on the convergence trend, **LOW-MEDIUM** on individual feature claims (vendor marketing).

**Risk 3 — format drift makes us wrong, which is worse than making us plain.** We are a *correctness* product: legality, SP budgets, speed tiers. That is only a moat while it is right. M-D went live on 2 December and `CLAUDE.md` still names M-C as current; the M-D roster is held pending a ship signal; and Las Vegas is reportedly still on M-C, so the right answer is **multi-format**, not "switch to M-D." A report that marks a legal M-D team illegal is worse than PokePaste's dumb textarea, which can never be wrong because it never claims anything. **HIGH** — this is repo- and calendar-verified, not inferred.

Secondary, slower: **the replica code bypasses the paste entirely.** If Champions players settle into "post the code" as the default, the Showdown paste stops being the thing in the clipboard, and a paste-in product loses its entry point. **MEDIUM.**

Where we are *not* at risk: nobody in this teardown is building outcome-attached reasoning, and Limitless's explicit "no payment integration, free forever" posture plus approval-gated API means the results substrate stays open to us rather than becoming a walled competitor.

## Q3 — Features that most increase public sharing

The growth loop fails at a specific point: a report is most shareable **at the moment the player has a result**, and right now the result is in an auth-gated table and the report is a static artifact with no reason to be seen by anyone else. All three features below attack that, and all three are differentiating rather than catch-up.

### 3a. Opt-in verified record badge on the public report — **Confidence HIGH · Size S**

Surface `match_logs` on the share, opt-in and off by default: a "**7-2 at <tournament_name>**" badge in the report header and in the OG image, derived from existing `result`/`game_count`/`tournament_name` rows already joined to `share_id`.

Why this one is first: it is the **only** recommendation here that no competitor can copy, because none of them hold your results; the schema, the match tracker and the OG-image pipeline (`src/lib/sharing/og-image.ts`, `team-graphic-image.tsx`) all already exist; and it converts the exact emotional moment that makes someone post ("I went 7-2") into a reason to publish *our* link instead of a screenshot. It also plays directly into the `explore`/`spotlight` galleries, which currently have no quality signal to sort on — a record gives them one.

Build is **S**: a boolean on the share's private-fields machinery, an aggregate query, a header component, an OG-image line. Risks to respect: it is self-reported, so label it "self-reported," never "verified," unless it came through `LimitlessImport`; and it must default off and route through the same fail-closed path as `redact-paste.ts`, because a record plus a tournament name is more identifying than a spread.

### 3b. Replica Team code as a first-class field — parse, display, copy, QR — **Confidence MEDIUM-HIGH · Size S-M**

Accept a Champions replica code on a report; display it as a prominent copy-to-clipboard chip with a QR fallback; include it in the OG image and the embed; and accept a code pasted into the import box as an alternative entry point to a Showdown paste.

Why: the code is the single most copy-worthy line in a Champions team report and we have **zero** support for it (repo-verified). It is what VGCPastes, Victory Road, metavgc and vgcmulticalc already attach to teams, and what players actually trade in Discord. A hosted page is strictly better than a plain code in chat, because the page can carry the two things the in-game import does not: the **prerequisites** (you must own the species and every held item, or the import fails) and the **"not battle-ready, check movesets, VP is unrecoverable"** warning. That is genuine utility, not decoration, and it makes our page the preferred wrapper for a code.

Confidence is **MEDIUM-HIGH** not HIGH because I could not read a first-party page: the code alphabet, length and checksum are inferred from community guides, so **validate permissively** — store and display any plausible code, never reject one. Build **S-M**: a field, a chip, a QR, an OG line, plus import-box branching. Do not attempt to generate or verify codes against the game.

### 3c. Report-to-report "what changed" diff and credited fork — **Confidence MEDIUM · Size M**

Let a viewer fork a public report into their own, with automatic attribution back to the source, and render a structured diff of what they changed — species swaps, item changes, SP reallocations, move changes.

Why this is the loop rather than a feature: it makes every public report a **starting point** instead of a terminus, and it makes publishing *selfish* — you publish to get credited when people build on yours. It also builds on the one asset nothing else in the landscape has: our data is **structured**, so we can diff two teams where a PokePaste or a Victory Road write-up cannot. Attribution is a known community norm (teams are routinely credited to their builder — the LenVGC code, "Alex Underhill's Top 16 team"), so a credit chain fits existing behaviour rather than asking players to learn a new one. It also gives `explore` a genuine graph to surface.

Confidence **MEDIUM**: the norm is real, but that players will fork *in our product* rather than just re-paste is an untested behavioural bet, and the SP-vs-EV diff display across nested regulations (M-A through M-D) is fiddlier than it looks. Build **M** — a parent pointer on `shares`, a diff engine over `ParsedTeam`, diff UI, and the attribution surface. Dependency worth noting: do **3a** first, because a fork graph with no quality signal is noise, and a record gives it ranking.

### Explicitly not recommended

- **A prettier paste view.** crob.at, chomplab, vrpastes and vgcmulticalc are all doing this for free; it is Risk 2 and spending there buys nothing.
- **A usage-stats pipeline.** Pikalytics, Pokémon Zone and MunchStats have the corpus and the archive. Unwinnable; import from them instead (we already import from Limitless).
- **A paid tier, yet.** Limitless is free with no payment plans and Pikalytics' builder is explicitly free including share and export. The only paid precedent in this set is Trainer Hill's Patreon personal-history layer — which, notably, is the *same shape* as 3a. If we ever monetise, the match tracker is the candidate, not the report.

### One cheap unblock before building

A single successful fetch of `pikalytics.com/team` would resolve Risk 1 — specifically whether their Share Team link is a durable server-hosted page or a querystring. That one bit changes how urgent 3a and 3c are. It needs `pikalytics.com` allow-listed in the session's network settings; it could not be done this run.

---

## Sources

Pikalytics: [App Store listing](https://apps.apple.com/us/app/pikalytics/id1511370166) · [Reg M-C pokedex](https://www.pikalytics.com/pokedex/gen9championsvgc2026regmc) · [team builder](https://www.pikalytics.com/team) · [OU builder toolbar](https://www.pikalytics.com/team/gen9ou) · [tournaments index](https://www.pikalytics.com/tournaments) · [M-C Kickoff Cup](https://www.pikalytics.com/tournaments/limitless/r-vgc-regulation-m-c-kickoff-cup-64abbd) · [M-D locale page](https://www.pikalytics.com/?l=spa)

PokePaste & the visual-paste cohort: [felixphew/pokepaste](https://github.com/felixphew/pokepaste) · [Smogon: "Return pokepaste to new client"](https://www.smogon.com/forums/threads/return-pokepaste-to-new-client-new-way-of-sharing-teams.3788776/) · [Smogon: PokeBin fork](https://www.smogon.com/forums/threads/pokebin.3736569/) · [pokepastefix extension](https://addons.mozilla.org/en-US/firefox/addon/pokepastefix/) · [crob.at](https://crob.at/) · [crob.at PokePaste alternative](https://crob.at/pokepaste-alternative) · [crob.at about](https://crob.at/about) · [ChompLab pastes](https://chomplab.app/pastes) · [VR Pastes](https://www.vrpastes.com/) · [VGC Multi Calc paste](https://vgcmulticalc.com/paste/)

VGCPastes: [@VGCPastes on X](https://x.com/vgcpastes) · [multi-regulation corpus PR](https://github.com/bill1447/champions-practice-bot/pull/143) · [VGC Multi Calc teams](https://vgcmulticalc.com/teams/) · [MunchStats teams](https://www.munchstats.com/teams/)

Limitless: [organizer docs](https://docs.limitlesstcg.com/organizer.html) · [organizer FAQ](https://docs.limitlesstcg.com/organizer/faq) · [developer docs](https://docs.limitlesstcg.com/developer) · [tournaments API](https://docs.limitlesstcg.com/developer/tournaments) · [platform](https://play.limitlesstcg.com/) · [upcoming VGC](https://play.limitlesstcg.com/tournaments/upcoming?game=VGC) · [about](https://limitlesstcg.com/about) · [Bulbapedia](https://bulbapedia.bulbagarden.net/wiki/Limitless_TCG)

Trainer Hill: [tools site](https://tools.trainerhill.com/) · [GitHub org](https://github.com/Trainer-Hill) · [cards](https://www.trainerhill.com/cards)

Reg M-D: [Bulbapedia Regulation Set M-D](https://bulbapedia.bulbagarden.net/wiki/Regulation_Set_M-D) · [Pokémon Zone M-D](https://www.pokemon-zone.com/champions/regulations/m-d/) · [Pokémon Zone regulations](https://www.pokemon-zone.com/champions/regulations/) · [Pokémon Zone M-D teams](https://www.pokemon-zone.com/champions/teams/) · [Game8 M-D](https://game8.co/games/Pokemon-Champions/archives/642428) · [metavgc M-D](https://metavgc.com/regulations/regulationm-d)

Replica codes: [Game8 team sharing board](https://game8.co/games/Pokemon-Champions/archives/Team-Share) · [Destructoid](https://www.destructoid.com/best-replica-team-codes-in-pokemon-champions-and-how-to-use-them/) · [Insider Gaming](https://insider-gaming.com/best-pokemon-champions-replica-teams/) · [Vandal](https://vandal.elespanol.com/en/pokemon-champions/pokemon-champions-best-replicated-teams.html) · [Geeks + Gamers](https://geeksandgamers.com/best-pokemon-champions-replica-teams-codes-how-to-use-them-top-teams-to-copy-2026/) · [Victory Road Champions Replica](https://victoryroad.pro/champions-replica/)

Team-report genre: [Victory Road SV reports](https://victoryroad.pro/sv-reports/) · [Victory Road Champions Arena](https://victoryroad.pro/vr-champions-arena/) · [2026 season calendar](https://victoryroad.pro/2026-season-calendar/) · [DevonCorp VGC resources](https://devoncorp.press/resources/up-to-date-vgc-resources)
