# R-B — Combined SEO / AEO-GEO / Accessibility DELTA audit — 28 Dec 2026

**Repo:** `/home/user/VGC-Team-Report` · **Branch:** `swarm-nightly-2026-12-28` · **Base:** `main @5a97c95`
**Mode:** strictly read-only on source. No edits outside this file, no commits, no pushes, nothing posted or submitted anywhere.

**Baselines re-verified against:** `.swarm/r6-seo-14-12-26.md`, `.swarm/r7-aeo-14-12-26.md`, `.swarm/r8-a11y-14-12-26.md`.
There are **no `*-21-12-26.md` reports in `.swarm/`** — I looked; the 14 Dec set is the most recent of all three. Everything below is the delta against it.

**Evidence basis**

| Source | Confidence |
|---|---|
| Repo source read directly (`src/app`, `src/components`, `src/lib`, `public/`, `src/proxy.ts`, `next.config.ts`, `vercel.json`) | **HIGH** |
| Contrast ratios | **HIGH — every number below was computed** from the literal token values with a WCAG 2.x relative-luminance implementation, including sRGB conversion of Tailwind v4's oklch palette (read out of `node_modules/tailwindcss/theme.css`) and correct alpha compositing. Nothing is estimated. |
| Bot allow/block verdicts | **HIGH** — the two pattern arrays were executed against 20 real published crawler UA strings. |
| Prerendered HTML / live site | **NOT measured.** No build was run (disk policy) and no egress to our own domain. Findings are source-level; where the 14 Dec report measured `.next` HTML I say so. |

**In-flight files.** `.swarm/main-changed-files.md` lists 59 files touched by the Dec-25 UI/UX redesign. Recommendations whose files appear there are marked **⚠ IN-FLIGHT**. Separately, **`src/lib/accent-themes.ts` was modified in the working tree by another swarm agent during this audit** (VGC-427 fix); I read the new version and report against it.

---

## Verdict table — the 8 already-ticketed items

| Ticket | Verdict | One-line evidence |
|---|---|---|
| **VGC-424** `--warning`/`--success` below 4.5:1 on light bg | **STILL PRESENT** | `globals.css:46-47` — `--success #16A34A` = **3.13:1** on `#FAF9F6`, **3.30** on `#FFFFFF`, **2.89** on `#F2F0EB`; `--warning #D97706` = **3.03 / 3.19 / 2.80**. |
| **VGC-425** 45 un-paired dark-tuned colour literals | **STILL PRESENT — exactly 45, unchanged** | Worst `text-amber-400/70` = **1.48:1** on `#FFFFFF`, matching the ticket's figure to 2 d.p. Now spread over **16** files, not 11. |
| **VGC-426** move-type pills fail contrast both themes | **FIXED** | `src/lib/utils/move-type-style.ts:30-34` now returns a 10 % tint + `color: var(--text-primary)` → 15–17:1 in both modes. |
| **VGC-427** `applyAccentTheme` pins light accent in dark mode | **FIXED IN THE WORKING TREE, UNCOMMITTED** | `src/lib/accent-themes.ts:84-96` now resolves `data-dark-mode` and writes the matching half, and removes the dead `--accent-foreground`/`--accent-dark` pins. Another agent landed this mid-audit. |
| **VGC-408** 67 `focus:outline-none` sites | **STILL PRESENT — 67, unchanged, across 32 files** | Replacement rings measure **1.52–2.57:1** against their own surfaces (`ring-accent/30` 1.60–1.66, `/40` 1.88–2.06, `/50` 2.21–2.57, `blue-500/40` 1.62, `orange-500/40` 1.52) vs the 3:1 bar. The base rule they override (`globals.css:890-895`) is **4.53:1 light / 7.24:1 dark** — correct. |
| **VGC-429** allow-listed AI crawlers 403'd by `proxy.ts` | **NOT REPRODUCIBLE AS WRITTEN — recommend re-scoping or closing** | `bot-detection.ts:89` evaluates the allow-list *before* the block-list. I executed both arrays against 20 real UA strings: GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-User, Claude-SearchBot, PerplexityBot, Perplexity-User, Google-Extended, Applebot-Extended, Meta-ExternalAgent, MistralAI-User, cohere-ai, DuckAssistBot, YouBot, Amazonbot all **pass**. Only Bytespider (deliberate) and an **empty UA** (`bot-detection.ts:86`) 403. |
| **VGC-430** 87 champions pages ~98 chars of unique prose | **STILL PRESENT AND NOW WORSE** | 87 slugs in `src/lib/data/mega-pokemon.ts`; the `description` strings measure min **74**, median **97**, mean **98.4**, max 181 chars. The redesign then **deleted** the "Using X in VGC" prose block and the visible FAQ (`MegaLandingContent.tsx:59, 187-195`), so unique prose per page is now *only* that one sentence. |
| **VGC-403** no machine-readable surface; 7 URLs in `llms.txt` | **STILL PRESENT (staleness half fixed)** | `public/llms.txt:3` is now `Updated: 2026-12-14` and names M-D correctly — good. But **Main URLs is still exactly 7** (`llms.txt:18-24`) and `public/llms-full.txt:16-57` lists the **same 7**. `/blog`, `/blog/[slug]`, `/explore/spreads`, `/tools/ev-to-sp` (prose-only mention at `llms-full.txt:96`) and the entire **87-page `/champions/[pokemon]` cluster** are absent. |

---

# 1. SEO

Ranked by impact.

### S-1 — `/s/[id]`'s new server hero is cancelled by a client redirect to a URL that canonicalises to the homepage · **NEW** · ~5 000 URLs

**This is the most consequential SEO change since 14 Dec, and it is half-landed.**
`src/app/s/[id]/hero.tsx` is new: the route now server-renders a real `<main>` with one `<h1>`, a labelled team list and a `<h2>` (`hero.tsx:130,135,153,182`), and `page.tsx:300` emits it before any JS. The 14 Dec report's F3/VGC-318 ("body is a client redirect") is therefore **fixed for a non-JS crawler**.

But `src/app/s/[id]/page.tsx:301` still mounts `<ShareRedirectClient to={'/${qs}'} silent={hero !== null} />`, and `src/app/s/[id]/redirect.tsx:23-25` runs `router.replace(to)` on hydration unconditionally — `silent` only suppresses the *spinner*, not the navigation. A JS-rendering crawler (Googlebot's WRS, OAI-SearchBot, PerplexityBot) therefore ends its render at `/?s=<id>`, and `src/app/page.tsx:5` declares a **static** `alternates.canonical = "https://pokemonvgcteamreport.com"`. Every one of the ~5 000 sitemapped share URLs can be read as a duplicate of `/`.

**Fix (pick one, in order of preference):**
1. Drop the redirect when the hero rendered — render the interactive report in place at `/s/[id]` (the client already takes the share id). Delete the `silent` branch at `redirect.tsx:27` and the `ShareRedirectClient` call at `page.tsx:301`.
2. If the redirect must stay, stop `/?s=` self-canonicalising to `/`: `app/page.tsx` must not emit a bare homepage canonical for a request carrying `?s=`.

⚠ IN-FLIGHT: `src/components/home/HomePageClient.tsx`, `HomePageServer.tsx` are in `main-changed-files.md`; `src/app/s/[id]/*` is not.

### S-2 — `/tournaments` is still a total orphan, still sitemapped at 0.7 · **STILL-UNFIXED** (14 Dec F6)

`grep -rn 'href="/tournaments'` across all of `src/` returns **zero** app links (only `PersistentNavbar.tsx:16`, a `pathname ===` comparison, and a Limitless test fixture). It is absent from `PageFooter.LINK_GROUPS` (`src/components/layout/PageFooter.tsx:13-39`, which now has 12 links in 3 groups) and from `PageNavbar.PRIMARY_LINKS`/`MORE_LINKS` (`src/components/layout/PageNavbar.tsx:28-37`). It is still sitemapped (`src/app/sitemap.ts:23`). Its 8 `SportsEvent` entries are all past (`src/app/tournaments/page.tsx:55-67`, `TournamentsContent.tsx:23-68` — latest `2026-08-30`).
**Fix:** one line in `PageFooter.LINK_GROUPS` under "Product". ⚠ IN-FLIGHT (`PageFooter.tsx`, `TournamentsContent.tsx`).
*Note: `/blog` — the other orphan from 14 Dec — is **FIXED**, now at `PageFooter.tsx:29`.*

### S-3 — `/privacy` and `/terms` still serve the homepage's 203-char description · **STILL-UNFIXED**

`src/app/privacy/page.tsx:7-8` and `src/app/terms/page.tsx:6-7` export `title` + `canonical` and **no `description`**, so both inherit `layout.tsx:40`. Two indexable pages advertising "The free VGC team report builder…".
**Fix:** one `description` line each (~150 chars).

### S-4 — `/support` title still self-duplicates; `/blog` title is still one generic word · **STILL-UNFIXED**

- `src/app/support/page.tsx:6` — `"Support VGC Team Report"` + the `"%s | VGC Team Report"` template (`layout.tsx:38`) renders **"Support VGC Team Report | VGC Team Report"**. Fix: `"Support the Project"`. (It *did* gain a real `description` at `:7` — that half is fixed.) ⚠ IN-FLIGHT.
- `src/app/blog/page.tsx:14` — `const TITLE = "Blog"` → `"Blog | VGC Team Report"`, **22 chars**, 38 of budget unused, zero keywords, on a route whose `keywords` array at `:27-29` already names "Regulation M-D". Fix: `"VGC Guides & Champions Format Blog"` (34 + 18 = 52).

### S-5 — Mega-page `BreadcrumbList` still starts at "Champions", not Home · **STILL-UNFIXED**

`src/app/champions/[pokemon]/page.tsx:181-186` — `position: 1` is `Champions`. 87 pages.
**Fix:** insert a `position: 1` Home item and renumber. Mechanical.

### S-6 — Sitemap still ships 100+ rows with no `lastModified` · **STILL-UNFIXED** (partly)

`src/app/sitemap.ts:16-43` — the 13 static rows and all 87 `/champions/[pokemon]` rows carry `changeFrequency` + `priority` but no `lastModified`; only `blogSitemapEntries()` (`:46`), the spread pages and the DB-fed share/creator rows have one. Minor but free.

### S-7 — `/explore` is still a `CollectionPage` that names nothing · **STILL-UNFIXED**

`src/app/explore/page.tsx:52` emits `CollectionPage`; there is no `ItemList` anywhere in `explore/page.tsx` or `ExploreContent.tsx`. Still blocked on client-fetched reports. ⚠ IN-FLIGHT (`ExploreContent.tsx`).

### S-8 — `/dashboard/profile` and `/dashboard/privacy` are indexable while their siblings are not · **NEW** · low

`src/app/dashboard/page.tsx` and `src/app/dashboard/notifications/page.tsx` set `robots: { index: false }`; `src/app/dashboard/profile/page.tsx` and `src/app/dashboard/privacy/page.tsx` export **no metadata at all**, so they inherit the root (indexable, no canonical of their own). Not sitemapped, so the exposure is link-discovery only.
**Fix:** copy the `robots` block from `dashboard/page.tsx`. ⚠ IN-FLIGHT (both files).

### S-9 — `www` → apex still not 301'd · **STILL-UNFIXED**

`src/proxy.ts:70-71` exempts both `CANONICAL_HOST` and `www.${CANONICAL_HOST}` from the canonical redirect. Low value — self-canonicals consolidate. Do not spend a ticket.

### Fixed since 14 Dec (do not re-litigate)

| 14 Dec finding | Status |
|---|---|
| **F1 — homepage prerenders an empty shell** (`"Loading team builder…"`, 0 `<h1>`, 0 content links) | ✅ **FIXED.** `HomePageServer.tsx:20` now uses `<Suspense fallback={<LandingShell />}>`, and `LandingShell.tsx` ships one `<h1>` (`:76`), five `<h2>`s and crawlable links to `/champions`, `/faq`, `/explore` (`:43,128,134,140`). This was rec #1 for two reports running. |
| **§0 headline — the site still says M-C is current** | ✅ **FIXED.** M-D is named across 30 source files; `/champions` title+description+keywords (`champions/page.tsx:10,24,48`), the mega pages' `regulationCopy()` (`[pokemon]/page.tsx:37-49`), `/tools/ev-to-sp` (`:22,109,216,347`), `sitemap.ts:36-39`, `faq`, `blog`, `llms.txt:12,30` and `llms-full.txt`. |
| **F7 / rec #2 — `/tools/ev-to-sp` says "Regulation M-A" only** | ✅ **FIXED.** Description, FAQ body and both prose sites now read "M-D, M-C, M-B and M-A". |
| **VGC-365 title half — spread titles 60–72 chars** | ✅ **FIXED.** `explore/spreads/[species]/page.tsx:73` is now `${name} EV Spreads` (≤ 43 + 18). |
| **`/blog` orphan** | ✅ **FIXED** (`PageFooter.tsx:29`). |
| **`llms.txt` stale header / expired M-C window** | ✅ **FIXED** (`llms.txt:3,30`). URL coverage is not — see VGC-403. |
| **`/embed/[id]` indexability** (never audited) | ✅ Correct — `embed/[id]/page.tsx:28` emits `noindex, nofollow` inline. |

---

# 2. AEO / GEO

### A-1 — `llms.txt` and `llms-full.txt` both omit the 87-page Mega cluster and all three routes shipped since May · **STILL-UNFIXED** = VGC-403

Both files are now factually *correct* (`Updated: 2026-12-14`, M-D named, the 4-then-8 SP ladder spelled out at `llms.txt:29` and guarded by `src/lib/analysis/__tests__/sp-docs-drift.test.ts`). What is missing is **surface**: 7 Main URLs in `llms.txt:18-24`, the same 7 in `llms-full.txt:18-57`. Absent: `/blog` and `/blog/[slug]`, `/explore/spreads` and `/explore/spreads/[species]`, `/tools/ev-to-sp` as a *listed* URL (it appears only mid-prose at `llms-full.txt:96`), `/creator/[name]`, and every `/champions/[pokemon]` page. That last one is the whole entity corpus — 87 Mega guides with ability, stone, typing, base stats and regulation already modelled in `src/lib/data/mega-pokemon.ts`.
**Fix, concretely:** add a `## Champions Mega guides` section generated from `getRegMDMegasWithSprites()` (one line per Mega: name — stone — ability — legal-in label — URL). That is the single highest-value AEO change available and it needs no new data.

### A-2 — Still no `/glossary` route, and `GLOSSARY.md` still does not exist · **STILL-UNFIXED** (R7-3)

`ls GLOSSARY.md` → absent. `docs/adr/` → absent. No `DefinedTerm`/`DefinedTermSet` anywhere in `src/`. **`CLAUDE.md` now claims both exist** ("Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root") — that is documentation drift, worth flagging to Manraj independent of the SEO value. ⚠ IN-FLIGHT (`CLAUDE.md` is in `main-changed-files.md` and is modified in the working tree).

### A-3 — The Mega cluster lost the only prose an answer engine could quote · **STILL-UNFIXED, ESCALATED** = VGC-430

See the verdict table. `MegaLandingContent.tsx:187-195` documents the removal of the "Using X in VGC" section and the visible FAQ, with a sound rationale (Google deprecated FAQ rich results for non-authoritative sites in Aug 2023, and `FAQPage` markup for content you do not render is a manual-action risk). The rationale is right about the *schema*; removing the **visible prose** with it is what deepened VGC-430. These 87 pages now carry one 98-char sentence of unique text each, plus a base-stat table, a team list and a related-Megas grid — all templated. An LLM asked "what does Garchompite do" has nothing here to lift.
**Fix:** restore a 3–5 sentence per-Mega body (not a FAQ, no schema) sourced from the fields already in `MEGA_POKEMON_LIST`: stat deltas vs the base form, what the ability changes, the regulation it debuted in, one checkable role sentence. ⚠ IN-FLIGHT (`MegaLandingContent.tsx`).

### A-4 — VGC-429 does not describe a defect that exists · **RE-SCOPE OR CLOSE**

Evidence in the verdict table. The one real residual is `bot-detection.ts:86` — `if (!userAgent) return true` — which 403s any fetcher that sends no UA, and `/llms.txt`, `/llms-full.txt`, `/robots.txt` and `/sitemap.xml` **do** run the full middleware stack (the matcher at `proxy.ts:167` excludes `.html/.css/.js/.csv/…` but not `.txt` or `.xml`). That is defensible policy, not a bug. The structural fragility worth one comment on the ticket: the 11 newer agent UAs I tested pass only because they match no *block* pattern, not because they are allow-listed — adding a generic block pattern later would silently 403 them.

### A-5 — `/faq` and `/tools/ev-to-sp` remain the two citable pages, and both are now correct · ✅

`/faq` still renders 13 visible `<h2>`s plus `HowToSchema` with `SHARE_VGC_TEAM_HOW_TO_STEPS` matching the rendered steps. `/tools/ev-to-sp` is now format-accurate. No action.

---

# 3. Accessibility (WCAG 2.1 AA)

### B-1 — `text-accent` on `bg-accent-surface` fails 4.5:1 in light mode on 6 of the 9 gen themes, including the default · **NEW** · 31 sites · **BLOCKER**

The 14 Dec report verified this pair in **dark mode only** ("Dark `--accent-surface` pairs pass — 5.06–6.49:1") and never measured the light half. Measured now:

| Gen preset (`src/hooks/useTheme.ts`) | accent | accentSurface | `text-accent` on `bg-accent-surface` |
|---|---|---|---|
| gen1 | `#8256e6` (`:21`) | `#f5f3ff` (`:23`) | **4.33** ✗ |
| gen2 | `#ad5f05` (`:30`) | `#fffbeb` | 4.59 ✓ |
| gen3 | `#12843c` (`:39`) | `#f0fdf4` | 4.57 ✓ |
| gen4 | `#3370d5` (`:48`) | `#eff6ff` | **4.37** ✗ |
| gen5 | `#0a7aac` (`:57`) | `#f0f9ff` | **4.48** ✗ |
| gen6 | `#dc2626` (`:66`) | `#fef2f2` | **4.41** ✗ |
| gen7 | `#c64b0a` (`:75`) | `#fff7ed` | **4.48** ✗ |
| gen8 | `#077d9a` (`:84`) | `#ecfeff` | 4.58 ✓ |
| **gen9 — the default** | `#df1d47` (`:93`) | `#fff1f2` (`:95`) | **4.34** ✗ |

The same pair also fails for `random-accent.ts` **rose 4.34 / pink 4.35 / orange 4.48** (`src/lib/utils/random-accent.ts:3,8,10`) and for `accent-themes.ts` **rose 4.34 / sunset 4.48** (`src/lib/accent-themes.ts:14,19`). The `:root` defaults in `globals.css:33,35` are the gen9 pair, so the site fails **out of the box, before any theme is picked**.

**31 call sites** pair `text-accent` with an opaque `bg-accent-surface`, nearly all at 10–12 px bold (so AA needs 4.5:1, not 3:1). Highest-traffic: the navbar's active-page chip `PageNavbar.tsx:142,154`; `PasteInput.tsx:248`; `ReportCard.tsx:46`; `SpotlightCard.tsx:69`; `ChampionsContent.tsx:241,331,479`; `PokemonCard.tsx:228`; `TeamOverview.tsx:556`; `MetaSnapshot.tsx:69`; `ReportPreview.tsx:40`; `MatchupPlanSlide.tsx:224`; `CommentSection.tsx:184`; `EditChangelog.tsx:68,159`; `CollaboratorPanel.tsx:193`; `FollowButton.tsx:55`; `LanguageSelector.tsx:60`; `Navbar.tsx:377,414,536`.

**Fix — six hex values, nothing else.** Darkening each failing accent by 1–3 % clears the bar *and improves the existing white-on-accent ratios*:

| | current | → | new ratio on its surface | white-on-new (was 4.75–4.83) |
|---|---|---|---|---|
| gen1 | `#8256e6` | `#7E53DF` | 4.55 | 5.01 |
| gen4 | `#3370d5` | `#326ED1` | 4.52 | 4.90 |
| gen5 | `#0a7aac` | `#0A79AA` | 4.56 | 4.85 |
| gen6 | `#dc2626` | `#D82525` | 4.57 | 4.99 |
| gen7 | `#c64b0a` | `#C44A0A` | 4.56 | 4.85 |
| gen9 | `#df1d47` | `#D81C45` | 4.57 | 5.03 |

Each value lives in **four** places and all four must move together, or the blocking bootstrap will fight the stylesheet: `src/app/layout.tsx:97` (the inline `<script>` palette), `src/hooks/useTheme.ts:21-98`, `src/lib/utils/random-accent.ts:3-10`, `src/lib/accent-themes.ts:14-19`, plus the `:root` pair in `src/app/globals.css:33`. ⚠ IN-FLIGHT: `accent-themes.ts` is being edited right now by another agent; `PageNavbar.tsx`, `PasteInput.tsx`, `ReportCard.tsx`, `SpotlightCard.tsx`, `ChampionsContent.tsx`, `PokemonCard.tsx`, `TeamOverview.tsx`, `ReportPreview.tsx`, `MatchupPlanSlide.tsx`, `LanguageSelector.tsx` are all in `main-changed-files.md`.

### B-2 — 67 `focus:outline-none` sites still strip a correct 4.53:1 ring for a 1.52–2.57:1 one · **STILL-UNFIXED** = VGC-408 · **BLOCKER**

Count re-verified: **67 occurrences across 32 files**, unchanged. `globals.css:890-895` already provides `outline: 2px solid var(--accent); outline-offset: 2px` — **4.53:1 light / 7.24:1 dark**, comfortably over the 3:1 bar of 1.4.11/2.4.11. Every override replaces it with an alpha ring measured against its own surface:

| replacement | light | dark |
|---|---|---|
| `ring-accent/30` | 1.60–1.63 | 1.63–1.66 |
| `ring-accent/40` (the dominant one) | 1.88–1.94 | 2.03–2.06 |
| `ring-accent/50` (`Button.tsx:13`) | 2.21–2.32 | 2.48–2.57 |
| `ring-blue-500/40` (`CompareContent.tsx:480`) | 1.62 | 1.80 |
| `ring-orange-500/40` (`CompareContent.tsx:499`) | 1.52 | 1.99 |

Three sites strip the outline and add **no ring at all**: `src/components/input/PasteInput.tsx:284` — *the product's primary input*, `src/components/ui/NotificationBell.tsx:129`, `src/components/explore/ExploreFilters.tsx:628`.
**Fix is still the cheapest blocker on the board:** delete the 67 `focus:outline-none` / `focus-visible:outline-none` utilities and the alpha rings that follow them. The base rule underneath is already correct, so this is a pure deletion. ⚠ IN-FLIGHT: `PasteInput.tsx`, `ExploreFilters.tsx`, `CalcInput.tsx`, `TeamOverview.tsx`, `PokemonCard.tsx`, `CalcEntryGroup.tsx`, `ReportNotices.tsx`, `ChampionsContent.tsx`.

### B-3 — 45 un-paired dark-tuned Tailwind literals, down to 1.48:1 · **STILL-UNFIXED** = VGC-425 · **BLOCKER**

Exactly 45, unchanged, now across **16** files (the ticket says 11 — scope has grown). Measured against the sRGB conversion of Tailwind v4's oklch palette:

| literal | hex | on `#FAF9F6` | on `#FFFFFF` | on `#F2F0EB` |
|---|---|---|---|---|
| `text-amber-400` | `#FFB900` | **1.64** | 1.72 | 1.51 |
| `text-amber-400/70` | — | — | **1.48** | — |
| `text-emerald-400` | `#00D492` | **1.84** | 1.94 | 1.70 |
| `text-red-300` | `#FFA2A2` | **1.82** | 1.92 | 1.69 |
| `text-blue-400` | `#51A2FF` | **2.51** | 2.64 | 2.32 |
| `text-purple-400` | `#C27AFF` | **2.65** | 2.79 | 2.45 |
| `text-red-400` | `#FF6467` | **2.74** | 2.89 | 2.54 |
| `text-red-200`/`amber-200`/`emerald-200` (`ConnectivityStatus.tsx:88,89,118`) | — | **1.18–1.38** | 1.24–1.45 | 1.09–1.28 |

Worst clusters: `pokemon-detail/CalcEntryGroup.tsx:15,16,26,27,37,38` (6), `SpeedTierChart.tsx:513,514,635,642,653,706,721,729` (8), `MatchupPlanSlide.tsx:210,544,556,590,593,648,651` (7), `CommonModesSlide.tsx:505,517,520,542,545` (5). ⚠ IN-FLIGHT: all four of those files.
**Fix:** pair each with a light-mode sibling (`text-red-600 dark:text-red-400`) or route through the semantic tokens, which already have correct per-mode values (`globals.css:46-48` / `:316-319`).

### B-4 — 6 of 10 `role="dialog"` elements have no Tab trap, 4 have no `aria-modal`, and there is no shared primitive · **PARTLY NEW** · SERIOUS

Correcting the 14 Dec report: `ShareModal.tsx:151-196`, `OTSSheetModal.tsx:308-353` and `WhatsNewModal.tsx:90-106` **do** trap Tab (my first grep missed `e.key !== "Tab"`), and `ExportThemePickerModal.tsx:17` correctly delegates to its parent. Those four stay verified-clean. The remaining six do not, and four of them were never listed:

| file:line | `aria-modal` | Tab trap | initial focus | accessible name |
|---|---|---|---|---|
| `src/components/ui/WalkthroughOverlay.tsx:259` | ✗ | ✗ | ✗ | ✓ | **NEW** |
| `src/components/ui/ShortcutHintOverlay.tsx:66` | ✓ | ✗ | ✗ | ✓ | **NEW** |
| `src/components/ui/NotificationBell.tsx:126` | ✗ | ✗ | ✓ | ✓ | **NEW** |
| `src/components/social/VersionHistoryPanel.tsx:159` | ✗ | ✗ | ✗ | ✓ | **NEW** |
| `src/components/report/InlinePokemonEditor.tsx:138` | ✗ | ✗ | ✓ | ✓ | STILL-UNFIXED (S4) |
| `src/components/report/SlideNavControls.tsx:434` | ✗ | ✗ | ✓ | ✓ | STILL-UNFIXED (S3) |

All ten handle Escape, so nothing is a keyboard trap; the failure is 2.4.3 focus order — keyboard users Tab straight out into a page that is still fully operable, and on `ShortcutHintOverlay` `aria-modal="true"` tells AT the background is inert when it is not.
**Fix:** the trap in `ShareModal.tsx:151-196`, `OTSSheetModal.tsx:308-353` and `WhatsNewModal.tsx:90-106` is **three near-identical copies**. Extract one `src/hooks/useFocusTrap.ts` (alongside `useMotionSafe.ts`, which is the proven precedent for exactly this shape of fix) and apply it at all nine call sites. ⚠ IN-FLIGHT: `ShareModal.tsx`, `SlideNavControls.tsx`.

### B-5 — Two of four tablists still have no arrow-key navigation · **STILL-UNFIXED** (S8) · SERIOUS

`src/components/report/SlideNavControls.tsx:185-210` (`role="tablist" aria-label="Report sections"`) and `src/components/report/MatchupPlanSlide.tsx:357-370` (`"Game plan tabs"`) render `role="tab"` buttons with **no `onKeyDown`** and no roving `tabIndex`. The slide-dot tablist at `SlideNavControls.tsx:490-528` is correct, and **`ChangelogContent.tsx:188-205` is now a clean reference implementation** (`tabListRef` + `querySelectorAll('[role="tab"]')` + arrow handling) that did not exist on 14 Dec.
**Fix:** copy the `ChangelogContent.tsx:200` handler into the two gaps. ⚠ IN-FLIGHT: `SlideNavControls.tsx`, `MatchupPlanSlide.tsx`, `ChangelogContent.tsx`.

### B-6 — Every form-field boundary is 1.17–1.44:1 against 1.4.11's 3:1 · **STILL-UNFIXED** (S2) · SERIOUS

`--border` and `--border-subtle` are the *only* visual boundary on every input, select and textarea in the app:

| | on `--surface` | on `--background` |
|---|---|---|
| light `--border #E0DDD5` (`globals.css:27`) | **1.36** | 1.29 |
| light `--border-subtle #F0EDE6` (`:28`) | **1.17** | — |
| dark `--border #2A2A52` (`:300`) | **1.34** | 1.44 |
| dark `--border-subtle #222244` (`:301`) | **1.19** | — |

**Fix:** add a `--border-control` token at ≥3:1 (light ≈ `#8E8A80`, dark ≈ `#5A5A8C`) and swap it in on form controls only — `--border` must stay as-is for decorative card edges, or the whole UI turns boxy.

### B-7 — `--warning` / `--success` as text in light mode · **STILL-UNFIXED** = VGC-424 · MODERATE

3.03:1 and 3.13:1 on `#FAF9F6` (table at the top). Blast radius is small — 4 usages — but `src/components/layout/Navbar.tsx:157` is a **12 px bold underlined interactive link** using `text-warning`, which is both a 1.4.3 and a 1.4.1 problem. `CommentSection.tsx:306` (hover state), `Navbar.tsx:166`, `CopyShowdownButton.tsx:62`. Also `--cell-immune-text #71717A` on `--cell-immune #E4E4E7` measures **3.81:1** (`globals.css:51-52`) — the one heatmap pair under the bar; the other four are 5.30–7.30. ⚠ IN-FLIGHT: `CopyShowdownButton` is not, `Navbar.tsx` is not, but `PageNavbar.tsx` is — check which navbar is live.

### B-8 — `/embed/[id]` ships its own hardcoded palette with a 3.87:1 badge and a retired accent hex · **NEW** · MODERATE

`src/app/embed/[id]/page.tsx:24-50` renders a **standalone `<html>` document** with an inline `<style>` and five hardcoded colours, bypassing every token in `globals.css`. Measured:
- `.placement` — `#E11D48` on `rgba(225,29,72,0.12)` over `#0B0B1A` = **3.87:1** at 12 px bold → fails 1.4.3 (bold 12 px is not "large text"; that needs ≥18.66 px).
- `#E11D48` is the **pre-VGC-315 accent**, retired to `#DF1D47` everywhere else. A stale literal in the one surface that renders on *third-party* sites.
- `.creator #8A8AA3` = 5.80:1 ✓, body `#F0EDE6` = 16.68:1 ✓.
- The document is dark-only: it ignores `prefers-color-scheme`, so it is a dark rectangle on a light host page.
**Fix:** raise the badge ink to `#FB7185` (7.24:1 on `#0B0B1A`) or drop the tint and use `--accent-foreground` on a solid fill. The route was never in scope for R8 — worth a first pass.

### B-9 — `SpeedTierChart`'s remaining hardcoded literals · **STILL-UNFIXED, much narrowed** (B3) · MODERATE

The dark-tuned palette is mostly gone; five literals remain. Two fail 1.4.11's 3:1 for graphical objects in light mode: the speed-boost marker `#f59e0b` (`SpeedTierChart.tsx:684`) = **2.04:1** on `#FAF9F6`, and `--stat-spe #FA92B2` (`globals.css:66`) = **2.03:1**. `#a855f7` (`:682,754`) = 3.76 ✓ as a graphic, and `#64748b` (`:494,685`) = 4.52 light / 3.80 on dark surface ✓.
**Fix:** two values, or route both through per-mode tokens.

### B-10 — Skip-link target still cannot receive focus · **STILL-UNFIXED** (M2) · MINOR

`src/app/layout.tsx:136` — `<div id="main-content">` with no `tabIndex={-1}`. Modern browsers set the sequential-focus starting point on fragment navigation, so this mostly works; add `tabIndex={-1}` for Safari/AT determinism. One attribute.

### Fixed since 14 Dec (do not re-litigate)

| 14 Dec finding | Status | Evidence |
|---|---|---|
| **B1 / VGC-363** — `bg-accent text-white` at 1.40–2.72:1 in dark mode | ✅ **FIXED** | `grep 'bg-accent[^-]' \| grep text-white` → **0 hits**. All sites now use `text-accent-foreground`. |
| **S9 / M9 / VGC-366** — `prefers-reduced-motion` ignored in `motion/react` | ✅ **FULLY FIXED** | **All 10** files importing `motion/react` now call `useMotionSafe()` (`src/hooks/useMotionSafe.ts`): `WhatsNewModal`, `CreatorProfile`, `ExploreContent`, `ExploreFilters`, `ExploreEmpty`, `ReportCard`, `FeedbackContent`, `MegaLandingContent`, `dashboard/profile`, `ChangelogContent`. |
| **VGC-426** — move-type pills | ✅ **FIXED** | `move-type-style.ts:30-34`, with the reasoning recorded in the docstring. Residual nit, not worth a ticket: move *type* is now conveyed by tint alone with no text or `sr-only` equivalent (1.4.1) — defensible, since the move name is the content. |
| **VGC-427** — `applyAccentTheme` pins the light accent | ✅ **FIXED, uncommitted** | `accent-themes.ts:84-96`. |
| ShareModal / OTSSheetModal / WhatsNewModal / ExportThemePicker dialogs | ✅ Still correct — see B-4. |
| Base focus indicator, icon-only controls, `<img>` alt, shared icon set, slide-change live region, slide-dot tablist, `/tools/ev-to-sp` form semantics, the two data tables, no positive `tabIndex`, zoom allowed | ✅ Re-verified clean, unchanged. |

---

## Ticket candidates — at most 4, genuinely NEW

1. **`text-accent` on `bg-accent-surface` fails 4.5:1 in light mode on 6 of 9 gen themes, including the default** — 31 call sites; 4.33–4.48:1, default gen9 at 4.34:1; `:root` fails out of the box. Fix is six hex nudges of 1–3 % in four files (`layout.tsx:97`, `useTheme.ts:21-98`, `random-accent.ts:3-10`, `accent-themes.ts:14-19`, `globals.css:33`), which also lifts white-on-accent from 4.75–4.83 to 4.85–5.03. Exact replacement values are in B-1. **Priority: High. Confidence: high.** (Not a duplicate of VGC-424/425/426/427/363 — those are different colour pairs; the 14 Dec report verified only the *dark* half of this one.)

2. **`/s/[id]`'s new server-rendered hero is cancelled by `router.replace` to `/?s=<id>`, which self-canonicalises to the homepage** — `redirect.tsx:23-25` + `page.tsx:301` + `app/page.tsx:5`. ~5 000 sitemapped URLs; the body a JS-rendering crawler ends up on declares itself a duplicate of `/`. The hero (`hero.tsx`) shipped after 14 Dec, so this is new surface, and it half-closes VGC-318 while opening a canonical conflict. **Priority: High. Confidence: med-high** (source-level; not confirmed against live Googlebot behaviour).

3. **Extract one `useFocusTrap` hook and apply it to the 6 untrapped `role="dialog"` elements** — `WalkthroughOverlay.tsx:259`, `ShortcutHintOverlay.tsx:66`, `NotificationBell.tsx:126`, `VersionHistoryPanel.tsx:159` are **new** to the audit; `InlinePokemonEditor.tsx:138` and `SlideNavControls.tsx:434` fold in the existing S3/S4. The primitive already exists three times verbatim (`ShareModal.tsx:151-196`, `OTSSheetModal.tsx:308-353`, `WhatsNewModal.tsx:90-106`), so this is a DRY win as well. **Priority: Medium. Confidence: high.**

4. **`/embed/[id]` palette audit** — `src/app/embed/[id]/page.tsx:24-50`: a 3.87:1 placement badge at 12 px bold, the retired `#E11D48` accent, and a dark-only document rendered inside third-party light pages. Never previously in scope. Small, self-contained, and it is the only surface we publish onto other people's sites. **Priority: Low-Medium. Confidence: high.**

**Deliberately NOT filed:** the `/tournaments` orphan, `/privacy`+`/terms` descriptions, `/support` and `/blog` titles, the Mega breadcrumb, sitemap `lastModified`, `/explore`'s `ItemList`, `www`→apex, the duplicate `BreadcrumbJsonLd`/`BreadcrumbListJsonLd` pair, `/glossary`, and the `--border-control` token — all are already on the board or already in a prior report's recommendation list, and the board has 108 unimplemented `auto-research` tickets. **VGC-429 should be re-scoped or closed** rather than re-filed (see A-4). `/dashboard/profile` + `/dashboard/privacy` indexability (S-8) is real but too small to earn a slot.
