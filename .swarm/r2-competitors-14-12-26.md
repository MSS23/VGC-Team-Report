# R2 — Competitor Teardown: VGCPastes · Limitless · Trainer Hill
**Date:** 2026-12-14 · **Agent:** R2 (Trend Researcher), overnight swarm
**Scope:** VGCPastes, Limitless (limitlessvgc.com / play.limitlesstcg.com / standings.limitlessvgc.com), Trainer Hill (trainerhill.com) — plus three new entrants found during the sweep.
**Method note:** This container's WebFetch is DNS-blocked for every external host (`getaddrinfo ENOTFOUND` on docs.limitlesstcg.com, trainerhill.com, limitlessvgc.com). All findings below come from WebSearch result content only. Anything I could not corroborate twice is marked `confidence: low`. **Blocker for future runs: allow `docs.limitlesstcg.com`, `play.limitlesstcg.com`, `limitlessvgc.com`, `trainerhill.com`, `pikalytics.com` in the session network settings** — a single WebFetch of the API docs would replace half of this report's guesswork.

---

## 0. What changed since the last teardown (28 May 2026) — staleness audit

The four prior R2 reports (10 May, 13 May, 20 May, 25 May, 28 May 2026) are all ~7 months old. Their "Top 5 Opportunities" are now **mostly shipped** — do not re-raise them:

| Prior recommendation | Status today | Evidence in repo |
|---|---|---|
| #2 "Automated damage calcs and speed tiers on paste import" | **SHIPPED** | `src/components/report/SpeedTierChart.tsx`, `pokemon-detail/` |
| #3 "$3-5/mo VGC match tracker (validated by Trainer Hill)" | **SHIPPED (unmonetised)** | `src/components/match-tracker/MatchTracker.tsx`, `match_logs` table in `src/lib/db.ts:310-322`, `src/app/api/match-log` |
| #4 "Discord bot for organic discovery" | **SHIPPED** | `src/app/api/bot/route.ts`, `src/app/api/discord` |
| "Rental/replica codes — we have none" | **SHIPPED** | `hasRental` filter across `ExploreFilters.tsx`, `ReportCard.tsx`, `useExploreUrlSync.ts` |
| "No meta usage stats" | **PARTLY SHIPPED** | `src/app/explore/spreads/[species]`, `src/lib/spreads/species-spreads.ts` |
| #1 "Own the self-service player-voice layer" | Still true, still the core moat | — |
| #5 "Community resource-page backlinks" | Unknown / likely still open | Not a code change; cannot verify from here |

**Stale factual claims in prior reports:** they describe VGCPastes as "mobile: poor (spreadsheet)". VGCPastes shipped a **mobile app** (announced 15 July 2026) and a Champions-only lightweight sheet view explicitly described as working "better on mobile than the full sheet" — so the mobile-UX gap we were counting on has narrowed. `confidence: low` (single X-post source, not independently corroborated).

**New entrants not in any prior teardown** (section 5).

---

## 1. Limitless — the one that matters

Limitless is three distinct properties. Prior reports conflated them; the distinction is the whole integration question.

### 1a. `play.limitlesstcg.com` — the tournament *platform* (has an official public API)
- Hosts grassroots/online VGC events (Smogon VGC Major Live 2026, Women's League VGC, UmbreNews weeklies, HeroicTitan's Battle Arena, Nemé Weekly M-B, St. Jude Charity, Champions Collective, …). Dozens per week.
- Tournament IDs are **24-char hex**; the ID is stable even when the event name changes.
- **Official public REST API at `https://play.limitlesstcg.com/api`**, docs at `docs.limitlesstcg.com/developer.html`. Endpoints include `GET /tournaments`, `GET /tournaments/{id}/details`, `GET /tournaments/{id}/standings`, `GET /tournaments/{id}/pairings`.
- **No API key needed** for tournaments/standings/details. Keys exist only for higher rate limits and the `/games/{game}/decks` categorisation-rules endpoint; keys "are only given out to public-facing projects that have a legitimate use-case" — we would qualify.
- Rate limits are communicated via response headers. No attribution requirement surfaced in search; **unverified — check the docs' ToS before shipping** (`confidence: med` on "no attribution required").
- Per team member the API returns **species + item + ability + 4 moves + tera type**. It does **not** return EVs/IVs/nature/level. Teamlists hidden by the player come back empty.
- Community wrappers already exist (`jpbullalayao/limitless-python`, `jpbullalayao/limitlesstcg-mcp`, `RenatoBaeza/limitless_tcg_datascience`) — useful as reference implementations for response shapes we cannot fetch from this container.

### 1b. `limitlessvgc.com` — the VGC *content* site
- Nav: Tournaments · Pokémon · Players · Teams · Standings. Homepage carries a "Top Pokémon" usage board with percentages (e.g. Rillaboom 47.80%) and a "Complete Pokémon Ranking" per regulation, plus an all-time Top Players table (Wolfe Glick #1).
- `limitlessvgc.com/teams/<numeric-id>` is the per-team page — **this is what our scraper targets**, and it is *not* the API-backed property.

### 1c. `standings.limitlessvgc.com` — official TPCi event standings
- URL shape: `standings.limitlessvgc.com/<4-digit-id>/standings`, `/pairings?round=N`, `/pokemon`, with division segments (`/SR/` for Seniors) and a country filter `?c=NL|US|JP|TPC`.
- Full per-player teamlists for the big events: London IC (13–15 Feb 2026, 1,455 players), Melbourne Regional (23–24 May 2026, 291 players), with RK9 pairings cross-links.
- A parallel `labs.limitlesstcg.com/<id>/…` exists with the same scheme.
- **No evidence these official events are in the public API.** Treat as HTML-only.

### Monetization / data sourcing
Ads + a ~$1/mo Patreon (per prior reports, unchanged). Data comes from being the tournament software itself for grassroots events, and from TPCi/RK9 feeds for official ones. That is an unassailable moat — we should consume it, not compete with it.

### Share/view UX
Dense desktop tables (Place · Name · Points · Record · Opp Win % · Opp Opp % · Team · List). The "List" cells are image links, so the Pokémon names are not in the page text — which is why search engines and LLMs see almost nothing of the actual teams. On mobile these tables are a horizontal-scroll slog. URLs are opaque IDs with no slug.

### Does better than us (5)
1. **Authoritative, complete, same-day event coverage.** We have six hardcoded tournaments; they have every event.
2. **Stable canonical IDs + an official API.** Our whole tournament identity is a free-text `data->>'tournamentName'` matched with `ILIKE`.
3. **Pairings and round-by-round data** — a dimension we do not model at all.
4. **Country/division slicing** (`?c=JP`, `/SR/`) — we have no geographic or age-division facet.
5. **Player pages with career results** — our `/creator/[name]` pages are per-paste, not per-competitive-record.

### Does worse than us (3)
1. **No EVs/IVs/natures anywhere** — their teamlists are structurally incomplete. Our SP/EV engine (`convertToChampionsSp`, `stat-calculator.ts`) is the exact thing they cannot provide.
2. **No player voice.** Zero write-up, reasoning, matchup-plan or lead field. Still uncontested after 7 months of watching — the strategic risk flagged in May has *not* materialised (`confidence: med`).
3. **Teams rendered as images → invisible to search and to LLMs.** Our text-first reports plus `llms.txt`/`llms-full.txt` and JSON-LD are a genuine discoverability edge.

---

## 2. Trainer Hill (trainerhill.com)

**TCG-only — not a VGC competitor. Treat purely as a design/product template.** Prior reports said the same; still accurate.

- Properties: `www.trainerhill.com` (marketing + `/tools`, `/about`), `tools.trainerhill.com`, `dashboards/`, and a **rebuilt `beta.trainerhill.com`** that has become the real home ("dashboards appear to have moved to a faster, rebuilt home, so some older pages may be out of date"). A migration we can learn from: they kept the old URLs alive rather than breaking them.
- Features: meta analysis (archetype count + share, **deck-vs-deck win-rate matrix**, rise/fall across events and dates), card trend dashboards, **Deck Diff** (compare two decklists), **Tier List Builder** (arrange archetypes, track meta %, annotate matchups, publish rankings for an upcoming event).
- **Data sourcing, stated on their About page:** online data from the play.limitlesstcg platform; Majors data from **both LimitlessTCG and PokeData**; larger events (Regionals/Internationals) uploaded "within a few days of the event's conclusion, after decklists have been released." This is precisely the model we should copy, and it confirms the API is the sanctioned ingestion path.
- Monetization: **Patreon-exclusive "Battle Journal+"** match tracking (prior reports: ~$3/mo at `plus.trainerhill.com`). Freemium analytics, paid personal-journal tier.
- **They are open-source-adjacent:** a `github.com/Trainer-Hill` org exists. Worth reading their ingestion code rather than reinventing it. `confidence: med` (org exists; contents unverified from here).

### Does better than us (4)
1. **Deck-vs-deck win-rate matrix.** We log matches (`match_logs`) but never aggregate them into a community-wide archetype matrix. The data is already in our DB.
2. **Deck Diff.** Our `/compare` exists but is `noindex` and, per the sitemap comments, deliberately excluded from search. They made diffing a first-class, linkable, shareable tool.
3. **Tier List Builder = a pre-event authoring surface.** All our value is *post*-event. Nothing on our site serves the player the week *before* a Regional.
4. **Honest, specific data-provenance page.** `/about` states exactly which source feeds which dataset and the upload latency. We have no equivalent, and our `/tournaments` page actively misleads (section 4).

### Does worse than us (2)
1. **TCG only** — no VGC presence at all, so none of this is competitive pressure, only a blueprint.
2. **Patreon-gated core retention feature**, which fragments the product across `plus.` / `beta.` / `tools.` subdomains. Our match tracker is free and in-app.

---

## 3. VGCPastes

- Still a **Google Sheet** (`tinyurl.com/vgcpastes2026`) plus a Discord with the Sandshrew bot (`discord.gg/DkhP2HDJE7`). 37K+ followers on X.
- **Cadence is their weapon:** Reg M-D live with **171 teams + 154 replica codes**; M-C shipped Sep 2026 with 68 teams + 59 codes; Reg F once took 173 new teams in a single update covering Knoxville/Melbourne/Liverpool/Charlotte. Submission is by X tag or Discord post; one volunteer (`@CastorbrownVGC`) does the replica→paste conversion.
- **Dual-artifact publishing**: every team ships as *both* a Poképaste and an in-game 10-digit replica/Team-ID code. When Champions launched before Showdown support, they published replica codes alone and backfilled pastes later — they ship around tooling gaps instead of waiting.
- Mobile: a lightweight Champions-only sheet view, and reportedly a mobile app since July 2026 (`confidence: low`).
- Monetization: none.

### Does better than us (4)
1. **Volume and speed.** Hundreds of teams per regulation, within days of an event.
2. **Replica/Team-ID codes as a first-class artifact.** We have a `hasRental` flag; they treat the code as the primary deliverable because it is the only thing that works inside Champions itself.
3. **Zero-friction submission** — tag us on X, or drop it in Discord. We require account + paste + form.
4. **Distribution inside Discord**, where VGC actually talks, via Sandshrew.

### Does worse than us (3)
1. **A spreadsheet has no per-team URL, no OG card, no SEO, no structured data.** Every one of our `/s/<id>` pages beats the entire sheet on shareability.
2. **No analysis layer** — no stats, no speed tiers, no SP conversion, no matchup plans.
3. **Single-maintainer bus factor** on the replica→paste conversion.

---

## 4. Our `/tournaments` page is the weakest surface on the site

Read `src/app/tournaments/TournamentsContent.tsx` and `src/app/tournaments/page.tsx`. Findings, all verifiable in the files:

1. **`TOURNAMENTS` is a hardcoded 6-element array** (`TournamentsContent.tsx:20-78`). Newest entry is "Global Challenge 2026 I" dated 2026-05-01 — **7+ months stale**. Four of six entries are 2025 Reg G events. Nothing on the page reflects M-B or M-C at all.
2. **`reportCount` is a hardcoded fiction** (`8`, `6`, `5`, `4`, `3`, `2`) rendered as "**8** reports". It is never checked against the `shares` table. If a visitor clicks through and sees two results, we have lied in a rendered number.
3. **The CTA links to `/explore?q=<full tournament name>&searchType=tournament`**, which `src/app/api/explore/route.ts:108` resolves as `data->>'tournamentName' ILIKE '%…%'`. The link passes `"2025 Pokémon World Championships"` — an exact-substring match including the `é`. Any user who typed "Worlds 2025" is invisible to that link. The May changelog records this CTA being "fixed" once already; it is still structurally fragile.
4. **`UPCOMING_TOURNAMENTS` in `page.tsx:40-55` emits `SportsEventJsonLd` with no `eventStatus`**, so two long-past events (Indianapolis, 29 May 2026; Worlds) are published to Google as `EventScheduled`. The client component does compute `eventStatus` by date; the server one does not.
5. **The Worlds 2026 dates in that JSON-LD are wrong.** We claim "August 14-17 in San Francisco". Multiple sources (Bulbapedia, Serebii, Moscone, SF.gov, Yerba Buena, Victory Road) agree it was **28–30 August 2026**, Moscone Center with finals at Chase Center, VGC on Pokémon Champions, Reg Set M-B. Publishing incorrect `SportsEvent` structured data is an active SEO liability, not just a typo.
6. **There is no `/tournaments/[id]` route.** `find src/app/tournaments -type f` returns exactly two files. The sitemap (`src/app/sitemap.ts:22`) lists `/tournaments` as a single priority-0.7 URL. Meanwhile Pikalytics has a page per Limitless VGC event and pokemon-zone.com has a slugged page per Champions event (section 5). We are competing for zero long-tail tournament queries.
7. **Our existing Limitless import scrapes HTML, not the API.** `src/lib/import/limitless.ts` uses `cheerio` against `.teamlist-pokemon .pkmn` on `limitlessvgc.com/teams/<id>`, and `src/app/api/import/limitless/route.ts` makes **two sequential page fetches** (team page, then tournament page) with an 8s timeout and a 2MB cap, parsing the regulation out of free text with a regex. One markup change on their side breaks it silently. The official JSON API exists and we are not using it.
8. **`parseLimitlessTournament` matches `/Regulation\s+(?:Set\s+)?(M-[A-Z]|[A-I])/` but validates against `REGULATIONS`** (`src/lib/data/tags.ts:7-11`), which stops at `Reg M-C`. Every M-D import silently degrades to `"Custom"`. Expected given the M-D hold, but it is a ticking data-quality bug the moment M-D ships.

---

## 5. New entrants (absent from all prior teardowns)

- **Pikalytics tournament mirror** — `pikalytics.com/tournaments/limitless/<slug>-<6hex>` with a parallel **`/ai/tournaments/limitless/<slug>`** machine-readable variant, self-described as "Machine-readable Pokémon Champions tournament usage, win rates, and team data". Each page declares `Source: Limitless` and carries player count, rounds, **published-teams count**, per-Pokémon usage, a "Best Pokémon Snapshot", and team lists linking back to Limitless. They have built a page for every grassroots Limitless VGC event, *including* a dedicated LLM-facing surface. This is the single most direct threat to our SEO/AI-citation strategy and it did not exist in the May reports.
- **pokemon-zone.com/champions/tournaments/<slug>/** — human-slugged per-event pages (`champions-collective-14`, `pokemon-champions-challenge-4`, `champions-royale`) with date, format, host, winner, team-composition tables showing usage %, win %, and W-L-T records, paginated, plus a cross-tournament aggregate page and a `/champions/rental/common-rental-roster/?reg=m-a` rental hub. States "Tournament results provided by LimitlessTCG".
- **pokebase.app/pokemon-champions/tournaments/<24hex>** — another Limitless mirror, keyed on the raw 24-hex API IDs (near-certain proof the public API is the feed).
- **munchstats.com/tools** — usage stats, tournaments, damage calc, replays under one roof.

**Read:** at least three independent sites now re-publish Limitless VGC tournament data as indexable pages. The API is open, it is being consumed at scale, and the per-event SEO surface is being land-grabbed right now. Our differentiator cannot be the data — it has to be *the authored report attached to the event*, which none of the four mirrors has.

---

## 6. Recommendations (each ≈1 engineer-day)

### R2-1 — Correct the `/tournaments` lies before adding anything
Delete the hardcoded `reportCount` or derive it from a single grouped query over `shares`; add `eventStatus` to the server-side `SportsEventJsonLd` in `page.tsx`; fix the Worlds 2026 dates to 28–30 Aug 2026 (Moscone / Chase Center, Reg Set M-B); drop or re-date `UPCOMING_TOURNAMENTS` so no past event is published as `EventScheduled`. Pure-correctness work, no new surface, and it must land before any ingestion work or we scale the inaccuracy. Add a vitest that fails if any `UPCOMING_TOURNAMENTS.startDate` is in the past.
`TICKET: Fix /tournaments fabricated report counts and incorrect Worlds 2026 SportsEvent JSON-LD | priority: High | confidence: high`

### R2-2 — Official Limitless API client, replacing the cheerio scrape
Add `src/lib/import/limitless-api.ts` wrapping `GET /tournaments`, `/tournaments/{id}/details`, `/tournaments/{id}/standings` with typed responses, 429 backoff, and rate-limit-header respect. Keep `normalizeLimitlessUrl` but extend it to accept `play.limitlesstcg.com/tournament/<24hex>` and bare IDs. Reroute `src/app/api/import/limitless/route.ts` to the API, collapsing two HTML fetches into one JSON call and deleting the regex regulation-sniffing. Keep the cheerio path only as a fallback for `limitlessvgc.com/teams/<id>`, which the API does not cover. Preserve the existing "missing spreads stay uninvested" notice verbatim — the API genuinely has no EVs/IVs/natures and we must never fabricate them. Tests beside it in `src/lib/import/__tests__/`, with recorded fixtures. **Verify the API ToS/attribution requirement first** (I could not fetch the docs) and request a key for the higher tier, citing the public-facing use case.
`TICKET: Replace Limitless HTML scraping with the official play.limitlesstcg.com API | priority: High | confidence: high`

### R2-3 — Per-tournament landing pages at `/tournaments/[id]`
SSG/ISR a page per event: name, date, format, player count, top cut with species rows, event-wide usage, and — the differentiator nobody else has — **the VGC Team Report write-ups authored for that event**, with a "Report your run" CTA for the rest. Slug as `<kebab-name>-<short-id>` so URLs are legible (Limitless's own are opaque). Add `SportsEvent` + `BreadcrumbList` JSON-LD and wire them into `src/app/sitemap.ts` next to the existing spread pages, reusing the `revalidate = 3600` pattern. Pikalytics and pokemon-zone have already taken this surface; the window is closing.
`TICKET: SSG per-tournament pages at /tournaments/[id] with event usage and linked community reports | priority: High | confidence: high`

### R2-4 — Durable tournament identity instead of `ILIKE` on a free-text name
Add a `tournaments` table (limitless_id PK, name, slug, date, format, player_count, event_type, source) plus a nullable `tournament_id` on `shares`, backfilled by fuzzy-matching existing `data->>'tournamentName'`. Set it automatically on every Limitless import. This is the prerequisite for R2-3 ever being accurate and it kills the "`2025 Pokémon World Championships` exact-substring" fragility in `api/explore/route.ts:108`. **Neon 512MB discipline:** store event metadata and foreign keys only — no standings rows, no pastes; keep bulk standings in the ISR cache, not Postgres. (Per CLAUDE.md, `share_versions` snapshots already burned 447MB once.)
`TICKET: Add tournaments table and shares.tournament_id to replace free-text tournament matching | priority: High | confidence: high`

### R2-5 — "Import a whole top cut" bulk flow
Extend `LimitlessImport.tsx` to accept a *tournament* URL and offer `--top-cut` / top-N / X-1-or-better filters (the exact filter vocabulary the `limitless-tournament` skill already settled on, so UX and skill stay consistent). Produce N private drafts, one per player, pre-tagged with placement, player name, event and regulation, for the user to annotate and publish. Never auto-publish under someone else's name; surface a `[skipped]` count for hidden teamlists rather than silently shrinking the set. This is the content-seeding flywheel: one TO or content creator can fill an event page in minutes.
`TICKET: Bulk import a Limitless top cut into draft reports from a tournament URL | priority: Medium | confidence: med`

### R2-6 — Community archetype win-rate matrix from `match_logs`
We already store `opponent_archetype`, `result`, `game_count` and `tournament_name` per logged game and show none of it in aggregate. Ship an anonymised, k-anonymity-thresholded archetype-vs-archetype win-rate view (suppress cells under ~20 games) as a public page. Trainer Hill's deck-vs-deck matrix is their most-cited feature and no VGC tool has one — and unlike Limitless we own this data outright, because it comes from our own users' games.
`TICKET: Public community archetype win-rate matrix derived from match_logs | priority: Medium | confidence: med`

### R2-7 — Make `/compare` a linkable, indexable "team diff"
`/compare` is deliberately `noindex` per the sitemap comment. Trainer Hill's Deck Diff proves diffing is a destination, not a utility. Give compare a shareable URL (two share IDs), an OG card, and a "diff against this event's winner" entry point from R2-3's tournament pages, then reconsider the noindex. Scope this as the URL/OG/entry-point work only; leave the diff rendering alone.
`TICKET: Give /compare shareable URLs and an OG card, entered from tournament pages | priority: Medium | confidence: med`

### R2-8 — Machine-readable per-tournament JSON to defend AI citation
Pikalytics ships an explicit `/ai/tournaments/limitless/<slug>` surface. We already ship `llms.txt` and `llms-full.txt` (sitemapped at `sitemap.ts:34-35`). Extend the same convention with a per-tournament JSON endpoint and link it from each R2-3 page, so an assistant answering "what won <event>" can cite our authored analysis rather than a usage table. Cheap, and it compounds with the JSON-LD work already done.
`TICKET: Machine-readable per-tournament JSON linked from llms.txt for AI citation | priority: Medium | confidence: med`

### R2-9 — Replica / Team-ID code as a first-class field
VGCPastes publishes 154 replica codes for M-D because the 10-digit Team ID is the only artifact that works *inside* Champions. We have a boolean `hasRental` filter but treat the code as an afterthought. Promote it: validated 10-digit field, copy button on the report and in the OG card, a `/explore` facet that is actually prominent, and expiry/"still valid?" community signalling. This is the lowest-effort way to be useful to a player holding a phone next to a Switch.
`TICKET: Promote replica/Team-ID codes to a first-class validated report field | priority: Medium | confidence: med`

### R2-10 — Publish a data-provenance page
Copy Trainer Hill's `/about`: state which dataset comes from where (user submissions vs Limitless API), the ingestion latency, what we do *not* have (EVs/IVs/natures on imported teams), and how to report an error. This is both a trust asset and the natural place to satisfy any Limitless attribution requirement found in R2-2.
`TICKET: Add a data provenance and sources page | priority: Low | confidence: high`

### R2-11 — Pre-event surface (Tier List Builder analogue)
Everything we do is post-event. A lightweight "what to expect at <upcoming event>" builder — drag archetypes into tiers, annotate matchups, publish — would capture the week-before traffic that currently goes to Trainer Hill (TCG) and Victory Road (VGC). Larger than one day in full; scope the one-day version as a read-only "meta snapshot for the current regulation" assembled from R2-3's usage data.
`TICKET: Pre-event meta snapshot page for the current regulation | priority: Low | confidence: low`

---

## 7. Open questions I could not resolve from this container

1. **Limitless API ToS / attribution.** `docs.limitlesstcg.com` is unreachable here. Must be read before R2-2 ships.
2. **Whether `standings.limitlessvgc.com` official events are API-exposed.** Evidence says no (separate 4-digit ID space, RK9 cross-links). If they are not, Regionals/ICs/Worlds coverage stays manual or scraped, and R2-3 should launch with grassroots events only.
3. **Whether the `github.com/Trainer-Hill` org contains reusable ingestion code.** Worth 20 minutes once network is open.
4. **VGCPastes mobile app** — single-source claim, unverified.
5. **Whether Reg M-D is actually live.** VGCPastes' pinned post says "Regulation MD is now live in our Repository with 171 teams". CLAUDE.md states M-C is current through 2 Dec 2026 and that M-D work is held pending Manraj's go-ahead. Today is 14 Dec 2026. **Flagging, not acting:** CLAUDE.md's format window looks stale, and `REGULATIONS` in `src/lib/data/tags.ts` has no `Reg M-D`, which means every M-D Limitless import currently degrades to `"Custom"`. This needs a human decision, not an agent one.

---

*Sources: docs.limitlesstcg.com/developer.html and /developer/tournaments (via search snippets), play.limitlesstcg.com tournament/standings pages, standings.limitlessvgc.com/0019 + /0031, limitlessvgc.com homepage, labs.limitlesstcg.com, github.com/jpbullalayao/limitless-python, github.com/jpbullalayao/limitlesstcg-mcp, github.com/RenatoBaeza/limitless_tcg_datascience, github.com/Trainer-Hill, trainerhill.com /tools /about, beta.trainerhill.com/meta, tools.trainerhill.com, x.com/VGCPastes (M-D/M-C/Reg-F repository posts), pikalytics.com/tournaments/limitless/* and /ai/tournaments/limitless/*, pokemon-zone.com/champions/tournaments/*, pokebase.app/pokemon-champions/tournaments/*, munchstats.com/tools, bulbapedia 2026 World Championships, serebii.net/playpokemon/2026/world.shtml, moscone.com, sf.gov, victoryroad.pro/2026-worlds. Plus repo-local: the `limitless-tournament` skill's references/api-notes.md.*
