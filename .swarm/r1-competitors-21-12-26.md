# R1 — Competitor teardown: Pikalytics & PokePaste

**Date:** 2026-12-21 · **Agent:** R1 (Trend Researcher) · **Method:** `WebSearch` only (container egress blocks `curl`/`WebFetch`; `www.pikalytics.com` failed DNS/allowlist, so **no page was fetched directly**). Everything about the competitors is inferred from search result titles, URLs and snippets — treated as second-hand. Our column is read from the repo at `/home/user/VGC-Team-Report`.

> **Confidence caveat up front.** I could not load a single competitor page. Claims below marked `[unverified]` come from one snippet with no corroboration. Several Pikalytics snippets carry stale dates (one FAQ says "usage data last updated May 2026"), so treat Pikalytics' *current* state as approximate.

---

## 1. Feature matrix

| Capability | Pikalytics | PokePaste (pokepast.es) | VGC Team Report (us) |
|---|---|---|---|
| **Core job** | Ladder + tournament usage statistics | Pastebin for Showdown team syntax | Authored, shareable team *reports* |
| Per-Pokémon usage %, top moves/items/abilities | Yes, per format & rating cutoff | No | No ladder data. Only `/explore/spreads/[species]` — usage across **our own public reports** (`src/lib/spreads/species-spreads.ts`, hub capped at 100 rows, `MIN_INDEXABLE_REPORTS` gate) |
| Most-common EV/SP spreads | Yes, with usage % per spread | No | Yes, but same self-corpus caveat |
| Tournament result aggregation | Yes (`/ai/tournaments/limitless/…` pages exist, incl. Champions Reg M-A) | No | Partial — `/tournaments` archive + Limitless team import (`src/app/api/import/limitless`), but we store reports, not standings/win-rates |
| Team builder | Yes, free, with suggested sets from tournament data `[unverified: "completely free", no account]` | No | Yes-ish: inline editor + `SpreadBuilder`, report-first not builder-first |
| Damage calculator | Yes (nav lists "Damage calc") | No | Yes — `@smogon/calc`, `InlineDamageCalculator`, `CalcInput` |
| Speed tiers | Yes (nav: "speed tiers") | No | Yes — `SpeedTierChart` (Tailwind, paralysis, Icy Wind, Scarf, Booster modifiers) |
| Type/defensive coverage charts | Not seen | No | Yes — `Offensive/DefensiveCoverageChart`, `ThreatMatrix` |
| Matchup plans / strategy prose | No | No (plain text only) | Yes — `MatchupSheet`, `MatchupPlanSlide`, per-mon notes. **Our moat.** |
| Showdown import / export | Import + Export + "Share Pokepaste" buttons `[unverified]` | It *is* the format; syntax guide at `/syntax.html` | Import from paste text, pokepast.es (`/api/pokepaste`), PokeBin (`/api/pokebin`), Limitless; export via `CopyShowdownButton` |
| Champions / Reg M support | Reg M-A, M-B pages seen; Champions hub lists builder + calc as **planned** `[unverified]` | Format-agnostic text | M-A → **M-D** with legality checks, SP budgets, per-reg Mega Stones, `/tools/ev-to-sp` |
| Accounts / saved teams | Browser-local saves `[unverified]` | None (anonymous pastes) | Clerk auth, dashboard, collections, saves, follows |
| Social layer | None | None | Comments, reactions, collections, follows, `/creator/<name>`, `/explore` |
| Real-time collaboration | No | No | Yes — collaborators + version history (`src/lib/collaboration-access.ts`) |
| Mobile app | iOS + Android, offline, ad-free, ~$0.99 `[unverified]` | No (mobile-friendly site) | No native app |
| Localisation | ~8 languages (en/ja/it/fr/de/es/ko/zh via `?l=` param) | n/a (text) | `src/lib/i18n` exists; coverage unaudited |
| Machine-readable / LLM surface | **`/ai/*` pages per format, team and tournament**, plus `llms.txt` | No | `public/llms.txt` only (no per-entity AI pages) |
| Public API | None documented | None documented; third-party scrapers exist (`pokepastes-scraper` on PyPI) | None public (`/api/bot` is auth-gated internal Discord) |
| Quizzes / engagement loops | speed quiz, type quiz, calc quiz | No | None |
| Open source | No | Yes, BSD-3 (`github.com/zuils/pokepaste`, Go rewrite at v3) | No (private) |

---

## 2. Share UX teardown

**PokePaste** — the benchmark for *frictionless*. No account, no auth, paste → permanent URL in one step. Syntax highlighting by type, sprite/item art previews, mobile-friendly, standards-compliant, tiny payload. Its distribution is cultural: it is the assumed format for tournament team-sheet submission and Discord posting, and an ecosystem grew *around* it (Three Island hover-previews pastes; a Firefox extension exports Showdown/Limitless opponents straight to PokePaste; Cobblemon mods post to it). I found **no evidence** it emits Open Graph tags or a rich unfurl — Discord link previews there appear to be plain, and third-party extensions exist precisely to add hover previews, which implies the site itself does not. `[unverified]` No image export, no embed, no expiry/privacy controls found.

**Pikalytics** — share is bolted onto the builder, but cleverly. Team pages expose `Copy Team`, `Share Link`, `Share Image`, `My Teams`, `Import`, `Export`, `Pokepaste`. The share link is **stateless and URL-encoded**: `pikalytics.com/team/<format>/[encoded-team-data]`, described as read-only, with a sibling `/image` route rendering a team image for Discord/social/tournament reports `[unverified — from one /ai/ page snippet]`. So: zero DB writes, no account, infinite retention, and the image is a route not a client canvas. Separately, its `/ai/` pages are a second share surface aimed at LLMs.

**Us** — the most *capable* and the most *complex*. Confirmed in-repo: public/unlisted/private visibility; expiring guest links at `/q/<id>` (`/api/quick-share`); permanent `/s/<id>`; **oEmbed endpoint** (`/api/oembed`, 1h CDN cache, public-only gate documented as load-bearing for privacy) and an `/embed/<id>` iframe; **pre-rendered og:image** PNGs stashed in Vercel Blob keyed by a card fingerprint, because on-demand `next/og` renders were timing out Discord/X unfurls (`src/lib/sharing/og-image.ts`) — a genuinely harder problem solved properly; downloadable team graphics in `wide` / `square` / `wrapped` styles; PNG + **OTS PDF** export with a QR code (`OTSSheetModal`, jsPDF + qrcode); `exportAsImage` via html2canvas-pro; stateless URL codec for homepage drafts (`url-codec.ts`, zod lazily split out to keep 63 kB gzip off `/`).

Net: our unfurl and export story beats both. Our *entry* friction does not — PokePaste is one textarea.

---

## 3. Monetization

- **Pikalytics:** website appears ad-supported; one App Store review says they bought the app to escape website ads `[unverified]`. iOS/Android app is **paid**, listed at ~$0.99 by a third-party price tracker, "100% ad-free", offline-capable, developer Griffin Ledingham `[unverified]`. The team builder and usage data are stated to be free. No subscription tier found — repeated searches for "Pikalytics Plus"/premium returned nothing, which is weak evidence of absence.
- **PokePaste:** no monetization found at all. Open-source BSD-3, no ads, no tiers, no donate link surfaced. Effectively a community utility.
- **Us:** nothing live. `docs/STRIPE_PAID_REPORTS_ARCHITECTURE.md` exists but `grep -rli stripe src` returns no implementation — it is an architecture doc only. `llms.txt` advertises us as "Free. No account required." Costs are real though: Neon 512MB free tier, Vercel Pro, Blob storage for OG cards.

**Read:** neither competitor has proven that VGC players pay for software. Pikalytics' evidence is that ~$1 to remove ads is the ceiling people accept. Any paid tier of ours should be priced against that reality, not against SaaS norms.

---

## 4. Where they beat us (ranked)

1. **Pikalytics owns the data layer; we own none of it.** Ladder and tournament usage, win rates, top spreads per format. This is the thing players open daily, and every analysis feature we have (threat matrix, speed tiers, matchup plans) would be sharper if it were anchored to real meta frequencies instead of the user's own guesses. Our `/explore/spreads` is "what our users posted", which is a different and much weaker claim — and we should stop letting it read as usage data.
2. **PokePaste's entry friction is near-zero and ours is not.** Textarea → URL. We ask for a paste and then present a builder, visibility choices, auth prompts and a report to author. Every extra step loses the player who just wants a link to drop in Discord before their match.
3. **PokePaste has ecosystem gravity.** Extensions, mods, scrapers and tournament rules all point at it. Nobody writes an extension for us. Its format is the interchange standard, which means we are always downstream of it.
4. **Pikalytics' stateless share links cost them nothing.** `/team/<fmt>/[encoded]` plus `/image` means no row, no retention policy, no cleanup cron, no Neon pressure. We run a `cleanup` cron at 03:00 purging stale shares and once burned 447MB on `share_versions`. They sidestep the entire class of problem.
5. **Pikalytics ships per-entity machine-readable pages (`/ai/*`); we ship one `llms.txt`.** As players increasingly ask an assistant "what's good in Reg M-D", the site with a crawlable page *per format and per tournament* is the one that gets cited. A third-party audit scored pikalytics.com 71/100 and flagged broken links in its own llms.txt, so this is imperfect but shipped.
6. **Pikalytics has a native app and 8-language localisation.** Offline access at a tournament venue with bad wifi is a real use case we cannot serve.
7. **Pikalytics has retention loops we lack.** Speed/type/calc quizzes give a reason to return on a day you aren't writing up a team.

Where **we** beat both, for balance: authored strategy content, social graph, real-time collaboration, Champions M-D legality (likely ahead of Pikalytics, whose Champions tooling reads as partly "planned"), OTS PDF export, oEmbed/embeds, and a genuinely solved OG-unfurl pipeline.

---

## 5. Recommendations

1. **Ship a stateless, DB-free share link for unsaved reports.** Extend `src/lib/sharing/url-codec.ts` into a first-class read-only route (e.g. `/t/<encoded>`) that renders a full report from URL data with zero DB write, so a player can get a shareable link without an account, a row, or a cleanup obligation — exactly Pikalytics' `/team/<fmt>/[encoded]` pattern. Pair it with a "save this permanently" upsell on the rendered page. *Why:* removes our biggest friction gap vs PokePaste and removes Neon-growth risk from casual shares. **Effort: M. Confidence: high.**
2. **Add a one-field "instant report" entry path on `/`.** Paste → report rendered immediately with no visibility picker, no auth prompt and no builder chrome; defer every choice to after the player has seen value. *Why:* PokePaste wins on a single textarea; our funnel asks too much before the payoff. **Effort: S. Confidence: high.**
3. **Relabel our spreads data honestly, then decide whether to buy or build real usage data.** Rename `/explore/spreads` surfaces and `UsageHubCTA` so they read as "spreads from VGC Team Report write-ups (n=…)", never as ladder usage; then scope a follow-up on sourcing genuine Reg M-D frequencies (Limitless standings we already import, or a licensed/partner feed). *Why:* mislabelled data is a credibility risk against the site that actually has the numbers, and the honest version is still a differentiated claim. **Effort: S for the relabel, L for real data. Confidence: high (relabel) / med (sourcing).**
4. **Publish per-entity machine-readable pages under `/ai/` to match Pikalytics' LLM surface.** Static markdown-ish pages per format (M-A…M-D), per Mega, and per tournament, generated from data we already hold, linked from `public/llms.txt`, plus an agent-facing directive on normal pages. *Why:* assistants are becoming a discovery channel for "what's legal/good in Reg M-D" and Pikalytics already has shelf space there; our Champions M-D coverage is our strongest claim and nothing machine-readable asserts it per-format. **Effort: M. Confidence: med.**
5. **Move the team-graphic image to a cache-first public route usable without a saved share.** A `/image`-style endpoint that renders from encoded team data (not just a share id), reusing `renderTeamGraphic`, so Discord/stream/tournament-report images work for unsaved and guest reports too. *Why:* Pikalytics exposes exactly this; our graphic currently presupposes a share row and our og:image pipeline is already the hard part, done. **Effort: M. Confidence: med.**
6. **Do not build a subscription yet; validate with a ~$1-equivalent one-off instead.** Before implementing `docs/STRIPE_PAID_REPORTS_ARCHITECTURE.md`, test willingness-to-pay on a single concrete artifact (e.g. premium OTS/print pack or custom-branded team graphic) at a price anchored to Pikalytics' ~$0.99 ad-free app, which is the only observed VGC price point. *Why:* the only two comparable products monetize at ~$1 or not at all; a subscription build is a large bet against that evidence. **Effort: S to test, L if it validates. Confidence: med (the $0.99 figure is `[unverified]` third-party).**

---

## 6. Sources

Searches only; no page was fetched. URLs are those returned by `WebSearch`, and snippet text is the search tool's summary of them.

- https://github.com/zuils/pokepaste — PokePaste source, Go v3 rewrite, BSD-3, feature blurb
- https://pokepast.es/syntax.html — PokePaste format guide
- https://pkg.go.dev/github.com/erusel/cobblepaste — third-party export-to-PokePaste tooling
- https://www.smogon.com/forums/threads/three-island-an-extension-for-a-seamless-pokepaste-experience.3692887 — hover-preview extension (implies no native unfurl)
- https://addons.mozilla.org/en-US/firefox/addon/showdown-team-sheet-viewer — Showdown/Limitless → PokePaste exporter
- https://pypi.org/project/pokepastes-scraper/0.2.1/ — third-party PokePaste scraper
- https://www.smogon.com/forums/posts/9978178 — PokeBin as an alternative paste service
- https://www.pikalytics.com/ai/champions — Pikalytics Champions "Information Hub" (AI-readable page)
- https://www.pikalytics.com/ai/team/championspreview — encoded read-only team share pattern + `/image` route
- https://www.pikalytics.com/ai/tournaments/limitless/vgc-uu-champions-regulation-m-a-weekly-6-612fed — per-tournament AI page
- https://pikalytics.com/team/championstournaments — Champions team builder + action buttons
- https://www.pikalytics.com/pokedex/gen9vgc2025regg/Pikachu?l=en — per-Pokémon usage/spread page, `?l=` localisation
- https://apps.apple.com/us/app/id1511370166 — Pikalytics: Battle Strategy listing (ad-free, offline)
- https://apppricinglab.com/app/apple/1511370166 — third-party price tracker (~$0.99)
- https://apptopia.com/ios/app/1511370166/about — listed as Paid on iOS and Google Play
- https://www.mintlify.com/score/pikalytics.md — third-party audit: pikalytics.com llms.txt present, 71/100, broken links flagged
- Local repo (ground truth for our column): `README.md`, `CLAUDE.md`, `public/llms.txt`, `src/app/api/oembed/route.ts`, `src/lib/sharing/og-image.ts`, `src/lib/sharing/url-codec.ts`, `src/lib/sharing/team-graphic-image.tsx`, `src/components/ui/OTSSheetModal.tsx`, `src/lib/utils/export-report.ts`, `src/app/explore/spreads/page.tsx`, `src/app/api/{pokepaste,pokebin,import/limitless,quick-share,bot}/`, `docs/STRIPE_PAID_REPORTS_ARCHITECTURE.md`
