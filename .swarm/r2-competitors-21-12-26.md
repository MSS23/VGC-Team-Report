# R2 — Competitor teardown: VGCPastes · Limitless VGC · Trainer Hill
**Date:** 2026-12-21 · **Agent:** R2 (Trend Researcher) · **Scope:** features, share UX, monetization, where they beat us, integration

## Method & honesty notice (read first)

- **Direct browsing was impossible.** This container resolves no external host (`WebFetch` → `getaddrinfo ENOTFOUND`; matches `.swarm/egress-check-09-11-26.md`, which recorded every competitor host as unreachable). **`WebSearch` worked** and is the sole external source for everything below. `gh api` is scoped to this repo only, so even public GitHub READMEs were unreachable (HTTP 403).
- Consequence: every competitor claim rests on search-engine snippets, not on pages I rendered. Anything I could not corroborate from at least one on-domain snippet is marked `[unverified]`. Screenshots, paywall flows, mobile behaviour and live data freshness could **not** be checked at all.
- **Headline correction to the task premise:** **Trainer Hill is a Pokémon TCG site, not a VGC site.** Every on-domain result (`trainerhill.com/meta`, `/dashboards/deck-profile/*`, `/tools/*`) is card-game content — deck archetypes, prize checker, card usage. It is **not a competitor to us today**; it is the best available *design benchmark* for what a VGC analytics product could look like, and a live monetization data point. I have reported it on that basis rather than inventing VGC features for it.
- Our own side of the matrix is from the repo (routes, API handlers, `src/lib/import/limitless.ts`, `src/app/support/page.tsx`) and is high confidence.

---

## 1. Feature matrix

Legend: ● full · ◐ partial · ○ none · ? unknown (could not verify)

| Capability | VGCPastes | Limitless VGC | Trainer Hill (TCG) | **Us** |
|---|---|---|---|---|
| Core artifact | Google Sheets repository of pastes | Tournament/team/standings database | Meta analytics dashboards | Per-team **report** generated from a paste |
| Platform | Google Sheets + X + Discord | `limitlessvgc.com` (archive) + `play.limitlesstcg.com` (live tournaments) | Next-gen web app (`www.` + `tools.` + `plus.` subdomains) | Next.js app |
| Team archive, browsable | ● (thousands of pastes, tabs per regulation; 1500+ Reg G claimed Mar 2025) | ● (`/teams`, numeric ids back to Worlds 2017) | n/a (decks) | ◐ `/explore` + `/tournaments` — ours is user-submitted, not curated |
| Per-regulation segmentation | ● sheet tabs per reg, incl. Champions M-B/M-C/M-D | ◐ reg shown on tournament pages; no verified reg filter `[unverified]` | ● (sets/formats) | ● Reg M-A→M-D first-class incl. SP budgets |
| Official tournament results | ◐ (pastes tagged with event) | ● authoritative — placement, record, opp win %, pairings | ● | ◐ metadata only, entered by the user or pulled from Limitless |
| Live/online tournament hosting | ○ | ● (Champions VGC events, $100–$500 prizes, many TOs) | ○ | ○ |
| Export to Showdown | ◐ via PokePaste links | ● explicit "Export to Showdown" button on team pages | n/a | ● `CopyShowdownButton` |
| Rental codes | ● (rental-code images in sheet) | ? | n/a | ○ |
| Usage / meta statistics | ○ | ◐ derivable; third parties (Pikalytics, Pokemon-Zone, MetaVGC) compute stats *from* Limitless | ● archetype share, win rate, matchup tables, meta trend | ◐ `/explore/spreads`, `/api/champions/meta` |
| Per-entity analytic pages | ○ | ◐ player/tournament pages | ● deck-profile dashboards (share, rank, win rate, matchups, core cards) | ◐ `/champions/[pokemon]` mega guides (SEO) |
| Tier-list / annotation tool | ○ | ○ | ● Tier List Builder (publishable) | ○ |
| Match/game journal | ○ | ○ | ● Battle Journal (+ paid tier) | ● `/api/match-log`, Match Tracker |
| Legality validation | ○ | ◐ (TO submission rules) | n/a | ● `champions-legality.ts` — dex, megas, restricted ≤2, item/species clauses, SP/EV budgets |
| Damage calc / speed tiers / coverage charts | ○ | ○ | ○ | ● `InlineDamageCalculator`, `SpeedTierChart`, offensive/defensive coverage, `ThreatMatrix` |
| EV→SP conversion for Champions | ○ | ○ | n/a | ● `convertToChampionsSp`, `/tools/ev-to-sp` |
| Accounts | ○ (Google account to view) | ● (player dashboard for submissions) | ◐ (account implied by cloud sync) | ● Clerk |
| Collaboration / comments / forks / versions | ○ (Discord-mediated) | ○ | ○ | ● collaborators, comments, reactions, forks, version history |
| Embeds / oEmbed / OG images | ○ | ○ `[unverified]` | ○ `[unverified]` | ● `/embed/[id]`, `/api/oembed`, per-report OG + team graphic |
| PDF / PNG / OTS sheet export | ○ (sheet print) | ○ | ○ | ● `export-report.ts`, `TeamCardExport`, `OTSSheetModal`, QR codes |
| Public API | ○ | ● **official, no key** + finished-tournament **webhooks** | ○ `[unverified]` | ◐ `/api/oembed`, `/api/bot` only |
| Discord bot | ● "Sandshrew Bot" serving the repo `[unverified: single X post, 2022]` | ? | ○ (podcast hub only) | ◐ `/api/discord`, `/api/bot` (internal ops, not a public team bot) |
| Mobile experience | ✗ weak — maintainers themselves post a cut-down link because "the full sheet takes a while to load" | ? | ? | ● responsive, PWA push |

---

## 2. Share UX teardown

### VGCPastes
- **Unit of sharing is a spreadsheet row**, not a page. The repo is reached through one link in the X bio (`tinyurl.com/vgcpastes2023`, later `tinyurl.com/vgcpastes2026` for Champions). Each row is species/date/event + a PokePaste link; rental-code cells open a rental-code image.
- **Distribution is social, not product.** Updates are announced on X ("103 new teams for Regulation H…", "OVER 1500 Reg G teams"), submissions arrive via X DMs or Discord. There is no canonical per-team URL on a VGCPastes domain — the shareable artifact is always a third-party PokePaste.
- **Known pain:** Sheets at this size load slowly; the maintainers publish a reduced Champions-only link explicitly because it "works better on mobile than the full sheet". An unofficial third-party search tool exists (`Aiesar/vgc-team-repository-search`) that reads the public sheet client-side — i.e. the community has built the search the product lacks.
- **Verdict:** zero share polish, maximum trust and breadth. Its share UX is *other people's* (X, Discord, PokePaste, Google).

### Limitless VGC
- **Clean, permanent, canonical URLs:** `limitlessvgc.com/teams/532/` titled "22nd Place Regional Baltimore - Team Details". The URL, the `<title>` and the content all agree — placement + event + the six builds (item, ability, Tera, nature, moves) and an **"Export to Showdown"** button.
- **Entity graph:** team ↔ player ↔ tournament ↔ standings/pairings on `play.limitlesstcg.com`, with place, points, record and opponent win %. That interlinking is what makes it the de facto citation for "what did X play at Y", and it is why Pikalytics/Pokemon-Zone/MetaVGC all cite Limitless as a source rather than compete with it.
- **Submission UX is a real flow:** players paste a Showdown export into a team-submission form on their dashboard; docs require pokepaste format.
- **Gap:** no EVs/IVs/nature in the API-visible data (see §5), no analysis layer, no embeds verified.
- **Verdict:** best-in-class *identity and permanence*, no interpretation.

### Trainer Hill (TCG)
- **Share unit is a dashboard, not a list:** `/dashboards/deck-profile/mega-excadrill-ex/` gives one archetype's field share, rank, win rate, most-played matchups and core cards on a single addressable page — the pattern we only half-have at `/champions/[pokemon]` and `/explore/spreads/[species]`.
- **Tier List Builder is share-shaped by design:** users arrange archetypes, annotate matchups and publish the ranking — user-generated, linkable, and it markets the site for free.
- **Weakness observed:** one dashboard snippet reported data roughly **459 days old**, so stale-window dashboards appear to ship without a loud freshness warning `[unverified]`. Snapshots across pages come from different date windows, which makes percentages non-comparable — a trap we should avoid.

### Us (for contrast)
`/s/[id]` canonical report, `/q/[id]` quick-share, `/embed/[id]` + `/api/oembed` unfurls, per-report OG image and team graphic, PDF/PNG/OTS/QR export, comments, reactions, forks, versions, collaborators. **Our share surface is strictly the richest of the four.** The deficit is upstream: we have nothing to share unless a user pastes a team.

---

## 3. Monetization

| Site | Model | Evidence |
|---|---|---|
| **VGCPastes** | None observed. Volunteer/community; no ads, no tiers, no donation link surfaced. Value captured as X audience + Discord membership. | Search snippets only; `[unverified]` that no Patreon exists |
| **Limitless** | **Ads + Patreon-to-remove-ads.** Tournament pages carry "This website is supported by ads" and "support us on Patreon to remove ads". Patreon supporters are credited on-site. Prize money on events comes from each organizer (ZGG $100, Champions Hub $500, "$250 Global VGC Welcome Tour"), not from Limitless. Hosting fees / revenue share: **not determinable** `[unverified]` | on-domain tournament pages |
| **Trainer Hill** | **Freemium via Patreon.** Free Battle Journal stores data in-browser only; **Battle Journal + is ~$3/month through Patreon with a 7-day free trial** (cloud sync across devices, faster match entry, advanced analytics/filtering, custom tags, multi-game support incl. One Piece/Riftbound). Dashboards appear free. | `plus.trainerhill.com`, `/tools/battle-journal` |
| **Us** | Optional donation only, and currently **not even live**: `support/page.tsx` gates on `NEXT_PUBLIC_DONATION_URL` and otherwise renders "Donations opening soon". No ads, no tier. | repo |

**Read:** the only proven paid VGC-adjacent product in this set is a **$3/mo cloud-sync upgrade on a match journal** — i.e. people pay to not lose their own data across devices, not for analysis. We already have a match tracker and accounts; that is the nearest validated price point to us.

---

## 4. Where they beat us — ranked

1. **Limitless owns the supply of authoritative teams; we wait for users to paste.** Every analytics site in this market feeds off Limitless. Our entire corpus is user-submitted, so our `/explore` and `/tournaments` can never be a reference the way `limitlessvgc.com/teams/532` is. This is the single structural disadvantage.
2. **VGCPastes owns the community habit.** "Where do I find the team X played?" is answered by a tinyurl to a Google Sheet, announced to an established X following, with submissions flowing in from creators. We have no comparable inbound creator pipeline — and `/creator/[name]` pages only matter once creators are already here.
3. **Limitless has a real public API *and* webhooks; we scrape its HTML.** `src/lib/import/limitless.ts` parses `.teamlist-pokemon .pkmn`, `.teamlist-results li`, `.infobox` with cheerio and throws on any markup change. A single class rename breaks our only import path. They publish `https://play.limitlesstcg.com/api` with no key required.
4. **Trainer Hill's per-entity dashboards are a better information design than our pages.** One URL = one archetype's share, rank, win rate, top matchups and core cards. Our equivalent knowledge is spread across `/explore/spreads/[species]`, `/champions/[pokemon]` and `/api/champions/meta` with no single "profile" view.
5. **Trainer Hill ships a publishable user-generated artifact (Tier List Builder) that markets the site.** Our shareable artifact requires the user to already own a team; theirs requires only an opinion — far lower activation energy.
6. **Trainer Hill has a working, validated paid tier; our donation link is literally "opening soon".** Nine months of changelog entries and no revenue path is live.
7. **Limitless's titles/URLs are self-describing** ("22nd Place Regional Baltimore - Team Details"). Our share titles are user-dependent, which costs us both SEO and link legibility.
8. **VGCPastes covers Reg M-D already** (the X account is literally styled "VGC Pokepastes • Champions MD"). Our M-D support is written but **held from production** pending Manraj's go-ahead — so right now, on the live site, a community spreadsheet beats us on current-format coverage.

---

## 5. Integration opportunities

**What we have today:** `GET /api/import/limitless?url=…&result=N` fetches `limitlessvgc.com/teams/<id>` and `/tournaments/<id>` as HTML, cheerio-parses them into a paste plus `ReportTags` (regulation, date, player count, region), rate-limited 15/key, 2 MB cap, 8 s timeout. It is **one team at a time, pull-only, and scraping-based.** Depth: shallow — no standings, no pairings, no bulk, no freshness signal.

**The official API (verified):**
- Base `https://play.limitlesstcg.com/api`, docs `docs.limitlesstcg.com/developer`, **no key needed** for tournaments/standings/details.
- Endpoints seen: `GET /games`, `GET /tournaments` (filterable by **game**, format, organizer), `GET /tournaments/{id}/details`, `/standings`, `/pairings`. Tournament ids are 24-char hex.
- **Webhooks for finished tournaments** — push, not poll. This is the piece we are not using at all.
- **Critical limitation:** per team member the API exposes **species + item + ability + 4 moves + Tera only — no EVs/IVs/nature/level.** So API-sourced pastes are *partial*. That is exactly where we add value (SP/EV budgets, spreads, speed tiers) — but it also means **the HTML team pages carry nature where the API does not**, so the scraper is not redundant. Right answer is likely: API for discovery/standings/bulk, HTML page for the full build.
- Rate limiting: 429s with backoff; cache aggressively (the reference implementation uses 1 h TTL for finished events, 5 min for in-progress).

**Pull opportunities, ranked**
1. Migrate discovery to the API; keep the scraper only for spread/nature enrichment, behind a feature flag with a scrape-failure fallback.
2. Subscribe to the **finished-tournament webhook** → auto-seed `/tournaments` and `/explore` with real events minutes after they end. This directly attacks weakness #1 above.
3. Pull standings/pairings to show *context* nobody else renders well: "this spread finished 7-2, beat these archetypes".
4. **VGCPastes:** the repository is a *public* Google Sheet, readable via the Sheets CSV/`gviz` endpoint with no auth (the third-party search tool does exactly this). A one-way, attributed importer ("Import from the VGCPastes repository") is technically small. **Ask permission first** — this is a volunteer community asset and scraping it unasked is reputational risk, not legal risk.
5. **Trainer Hill: no integration.** Wrong game. Treat purely as design reference.

**Push opportunities**
- There is no verified way to push into Limitless programmatically (submissions are a human dashboard form) `[unverified]`.
- The realistic push is **outward**: a public read API / Discord bot of our own. VGCPastes' Sandshrew bot shows the community will use a Discord-native team lookup; we already have `/api/bot` and `/api/discord` plumbing and the richest per-team analysis in the market. Being *the* thing other tools cite — the way everyone cites Limitless — is the only durable answer to weakness #1.

---

## 6. Recommendations (Linear Backlog candidates)

| # | Recommendation | Effort | Confidence |
|---|---|---|---|
| R2-1 | **Move the Limitless importer onto the official API for discovery, keep HTML only for spread enrichment.** Add `src/lib/import/limitless-api.ts` using `GET /tournaments?game=<vgc>` + `/{id}/standings`, with the documented cache TTLs (1 h finished / 5 min live) and 429 backoff. Keeps us working when `.teamlist-pokemon` markup changes; unlocks bulk. Vitest beside it per repo convention. | **M** | **High** — API, endpoints and the no-key policy are verified; exact VGC `game` slug still to confirm |
| R2-2 | **Subscribe to the Limitless finished-tournament webhook and auto-seed the tournament archive.** New `src/app/api/webhooks/limitless/route.ts` next to the existing clerk/linear/posthog webhook handlers. Turns `/tournaments` from a hand-maintained `ARCHIVED_MAJORS` array (which has already shipped stale "upcoming" events once — see the comment in `tournaments/page.tsx`) into live data. **Check Neon 512 MB impact before storing team rows** — `share_versions` already cost 447 MB once. | **M** | **Med-High** — webhook system is documented; payload shape unverified |
| R2-3 | **Ship a per-species "profile" page, Trainer Hill style.** Consolidate `/explore/spreads/[species]`, `/champions/[pokemon]` and `/api/champions/meta` into one addressable page: usage share, common spreads, items/abilities/Tera, top partners, placements. Big SEO surface and the single clearest UX gap vs. a working competitor. **Always stamp the data window** — Trainer Hill ships ~459-day-old dashboards without a loud warning; don't copy that. | **L** | **Med-High** |
| R2-4 | **Decide and ship a monetization path.** `/support` currently renders "Donations opening soon" — nine months of changelog with no live revenue route. Trainer Hill validates ~$3/mo via Patreon for *cloud sync + advanced filtering on a match journal*; we already have accounts and a match tracker. Either wire `NEXT_PUBLIC_DONATION_URL` now (hours) or scope a supporter tier around match-tracker sync/analytics. | **S** (donation link) / **M** (tier) | **Med** — the Trainer Hill price point is verified; our willingness-to-pay is not |
| R2-5 | **Make shared reports self-describing.** Derive `<title>`/OG text as "{Placement} {Event} — {Core} | VGC Team Report" when tournament tags exist, mirroring Limitless's "22nd Place Regional Baltimore - Team Details". Cheap, compounding SEO and link legibility; touches `og-image.ts`/share metadata only. | **S** | **High** |
| R2-6 | **Ask VGCPastes for a partnership before building anything against their sheet.** Offer attributed two-way value: an "Import from VGCPastes" button plus a "View full report" link back. Their sheet is slow on mobile by their own admission and the community has already built an unofficial search tool for it — a polished report layer is complementary, not competitive. Outreach first; code only after a yes. | **S** (outreach) / **M** (importer) | **Med** — sheet is public and machine-readable; permission is a social question |

---

## 7. Sources

All reached via `WebSearch` snippets; **no page was rendered** (egress blocked).

- https://limitlessvgc.com/teams — Limitless VGC team archive
- https://limitlessvgc.com/teams/532/ — team detail page incl. "Export to Showdown" (also /180, /195, /269, /523, /536, /18)
- https://play.limitlesstcg.com/tournament/6b0e28fee0b5cca158bc15e7/standings — standings columns, ads/Patreon notice
- https://play.limitlesstcg.com/tournament/69ee8e9df9b24b9bd5b02859 — Champions VGC $100 event (ZGG)
- https://play.limitlesstcg.com/organizer/2232 , /672 — organizer pages
- https://docs.limitlesstcg.com/developer , /developer/tournaments , /developer/games — public API + webhooks
- https://docs.limitlesstcg.com/player/decklists — pokepaste-format submission requirement
- https://x.com/VGCPastes/status/1833593363985272955 , /1899561526723563799 , /1899561683175223411 , /2043019222050316438 , /1598713852648382465 — repo scale, reg tabs, mobile-link workaround, Sandshrew bot
- https://github.com/Aiesar/vgc-team-repository-search — unofficial VGCPastes search tool (metadata only; README unreachable)
- https://www.scribd.com/document/630880063/VGCPastes-Repository-SV-Series-1-pdf — early repo overview (2023, dated)
- https://www.trainerhill.com/ , /meta , /about , /tools , /tools/battle-journal , /tools/prize-checker , /tools/tier-list
- https://www.trainerhill.com/dashboards/deck-profile/mega-excadrill-ex/ — deck-profile dashboard shape
- https://tools.trainerhill.com/dashboards/tier-list/ , /dashboards/meta-trend/
- https://plus.trainerhill.com/ — Battle Journal + pricing
- https://victoryroad.pro/pokemon-sword-shield-rental-vgc-teams-2020/ — VGC Pokepaste Repository described as a community resource
- Local: `.swarm/egress-check-09-11-26.md`; repo files `src/lib/import/limitless.ts`, `src/app/api/import/limitless/route.ts`, `src/app/tournaments/page.tsx`, `src/app/support/page.tsx`, `src/app/api/oembed/route.ts`
- Limitless API field-level limits (species/item/ability/moves/Tera only, no EVs/IVs/nature; cache TTLs; 429 backoff) corroborated by the `limitless-tournament` skill's `references/api-notes.md` on this machine
