# SEO + A11y + Commit review — 30 Nov 2026

Branch `swarm-nightly-2026-11-30`, read-only. No web egress: everything measured from
repo source and the **existing `.next` build** (98 prerendered HTML files) — no live-site checks.

Prior reports skimmed to avoid duplication: `.swarm/r6-seo-16-11-26.md`,
`.swarm/r8-a11y-16-11-26.md`, `.swarm/c5-commit-review-23-11-26.md`. Items already
covered there are reported only as **status**, not re-argued.

Contrast ratios below are computed from the WCAG 2.1 relative-luminance formula
against the real token values in `src/app/globals.css`.

---

# PART A — SEO

## A1. VGC-349 — verdict: **1 of 3 claims true, 1 mis-stated, 1 stale**

### (a) "4 over-budget page titles" — **STALE for static pages, TRUE for 3 dynamic routes**

Measured every `<title>` in the existing build (98 files). **Zero exceed 60 rendered
characters.** The worst is `/champions` at 63 *bytes* only because `&` is serialised as
`&amp;`; rendered length is **59**. The 81 mega guides are now 56–60 (`page.tsx:66`
shortened the string, and the comment there documents the 18-char template).
`/tournaments` 48, `/explore` 58, `/tools/ev-to-sp` 59.

So the four titles the ticket names no longer exist. What *is* over budget is the three
routes that are **not** in the build and so were never measured:

| Route | Title template | Rendered length |
|---|---|---|
| `src/app/explore/spreads/[species]/page.tsx:58` | `` `${name} EV Spreads — Most Common VGC Builds` `` | **54 + species name** → `Chi-Yu` 60, `Rillaboom` 63, `Incineroar` 64, `Raging Bolt` 65, `Flutter Mane` 66, `Calyrex-Shadow` 68, `Ogerpon-Wellspring` 72, `Urshifu-Rapid-Strike` 74 |
| `src/app/s/[id]/page.tsx:86–100` | `` `${speciesLine} — VGC Team by ${creatorName}` `` where `speciesLine` is up to 6 species joined with `" / "` | routinely **70–110** |
| `src/app/creator/[name]/page.tsx:13` | `` `${creator}'s VGC Team Reports` `` | 37 + name; over at ≥24-char names |

`/explore/spreads/[species]` is the one that matters for ranking (it is sitemapped and
indexable above `MIN_INDEXABLE_REPORTS`): **the suffix alone is 36 chars**, so almost no
species fits. Fix: shorten to `` `${name} EV Spreads` `` (adds 18 → fits every species) or
drop the template on this route with `title: { absolute: … }`.

`/s/[id]` and `/creator/[name]` are `noindex`-or-thin cases where SERP truncation costs
little; `/s/[id]` titles are also the social-card titles, where length is fine.

### (b) "stale /tools/ev-to-sp page" — **TRUE, 3 exact places**

The page handles M-A/M-B/M-C correctly in two places (`:107` FAQ answer, `:214` body) and
is stale in three:

- `src/app/tools/ev-to-sp/page.tsx:20` — `DESCRIPTION`: *"…for Pokémon Champions **Regulation M-A**."* This is the served `<meta name="description">` and the OG/Twitter description. Confirmed in `.next/server/app/tools/ev-to-sp.html`.
- `src/app/tools/ev-to-sp/page.tsx:34` — keyword `"Regulation M-A SP spread"`.
- `src/app/tools/ev-to-sp/page.tsx:345` — visible CTA copy: *"checks the whole team against **Regulation M-A** legality."* False as written: `champions-legality.ts` validates M-A/M-B/M-C via `getChampionsDex(reg)`.

The SP numbers themselves (66 / 32) are imported from `stat-calculator.ts`, so no numeric
drift. XS fix, 3 lines, free files.

### (c) "FAQ structured-data markup on a page without the FAQ" — **mis-stated; the real defect is HowTo**

Both `FAQPageJsonLd` call sites render their Q&A visibly:
`src/app/faq/page.tsx:141` → rendered at `:169`; `src/app/tools/ev-to-sp/page.tsx:128` →
rendered at `:322–330`. The homepage case (VGC-317) is genuinely fixed — see the comment
at `src/components/home/HomePageServer.tsx:12`. **No orphan FAQPage markup exists.**

But one orphan *does*:

> **`src/app/faq/page.tsx:142` emits `<HowToSchema steps={SHARE_VGC_TEAM_HOW_TO_STEPS} />`
> for 5 steps defined at `:109` that are never rendered anywhere on the page.**

The page body is breadcrumb → `h1` → 13 FAQ `h2`s → CTA. `SHARE_VGC_TEAM_HOW_TO_STEPS` is
referenced exactly twice in the repo (definition + schema). This is the same
visible-content policy violation that VGC-317 fixed for FAQPage, one component over. Fix:
delete `:142` and `:109–…` (Google retired HowTo rich results in Sept 2023, so there is
nothing to lose), or render the steps.

**Recommendation:** VGC-349 is implementable but should be rewritten. (a) retarget at
`/explore/spreads/[species]`, (b) as written, (c) retarget at the HowTo block.

## A2. VGC-346 — verdict: **TRUE, with one correction that changes the fix**

Measured against the build: no `<a href="/blog…">` outside `blog.html` itself, and no
`<a>` to any `/explore/spreads/*` anywhere in the repo (`grep` over `src/**`: only
`sitemap.ts:64` and doc comments).

- `/blog` and `/blog/[slug]` **exist** (`src/app/blog/page.tsx`, `src/app/blog/[slug]/page.tsx`, both `force-static`), are sitemapped (`sitemap.ts:47` → `blogSitemapEntries()`), and have **zero inbound sitewide links**. 1 published post.
- **Correction: there is no `/explore/spreads` route.** The directory contains only `[species]/page.tsx`. A footer link to `/explore/spreads` would 404. The per-species pages are reachable only from the sitemap.

**Where the link belongs:** `src/components/layout/PageFooter.tsx:10–23` (`NAV_LINKS`) —
this is the sitewide link graph; it already carries the comment explaining that
`/champions` was added for exactly this reason. Add `{ href: "/blog", label: "Blog" }`
there. `src/components/layout/PageNavbar.tsx:15–20` is the secondary option but is
space-constrained (6 items + an overflow menu).

For spreads, a footer link is not possible. The implementable options are, cheapest first:
1. link the species page from the species chips on `/explore` (`ExploreFilters` species filter) or from `TypeBadge`/`PokemonCard` on a public report;
2. add an `src/app/explore/spreads/page.tsx` index listing `getSpeciesWithSpreadData()` and footer-link that.

**Also still orphaned (unchanged from 16-11):** `/tournaments` — 0 inbound links in 98
built files, and it is not in `PageFooter.NAV_LINKS`. Same one-line fix as `/blog`; do both
in one edit.

## A3. Sitemap / robots / canonicals / cards / JSON-LD

**Correct and should not be touched:** `public/robots.txt` (single `User-agent: *` group —
the VGC-272 comment is load-bearing); no `robots.ts` (intentional);
`sitemap.ts` `revalidate = 3600`; the `/compare` + `/feedback` noindex-and-unsitemapped
pairing; `getRegMCMegasWithSprites()` agreeing exactly across `generateStaticParams`,
`ItemList` and the sitemap (81); the spread-page `MIN_INDEXABLE_REPORTS` gate matching the
`robots` decision; self-referencing canonicals on every indexable route; no site-wide
canonical in the root layout. `Disallow: /api/` is harmless for `/api/sprite` — it is only
used for print/canvas capture (`PokemonSprite.tsx:141`, `FallbackSprite.tsx:41`), never for
rendered page sprites.

**New findings:**

1. **`/champions` has no `og:image`.** `src/app/champions/page.tsx:17–30` declares
   `openGraph` and `twitter` with **no `images`**. Next.js shallow-merges metadata, so a
   child `openGraph` object *replaces* the root layout's entirely — the root's
   `/opengraph-image` + `/og-default.png` are dropped. Verified in
   `.next/server/app/champions.html`: no `og:image`. Every other page passes
   `images: [{ url: "/opengraph-image", … }]` explicitly. The hub of the 81-page
   SEO cluster unfurls as a bare text card. One-line fix.

2. **`/explore/spreads/[species]` claims a large image card and ships none.**
   `page.tsx:76–83`: `openGraph` without `images`, plus
   `twitter: { card: "summary_large_image", … }`. Same shallow-merge loss, and
   `summary_large_image` with no image degrades to an untitled blank card on
   Twitter/Discord. Add the `/opengraph-image` entry as every other route does.

3. **Over-long titles on `/explore/spreads/[species]`** — see A1(a).

4. **`/support` has `openGraph` but no `twitter`** (so its Twitter card advertises the
   homepage) and its title self-duplicates the brand:
   `"Support VGC Team Report | VGC Team Report"`. Carried from 16-11, still open,
   `src/app/support/page.tsx:6,10`.

5. **`JsonLd.tsx` still exports two byte-identical breadcrumb components** —
   `BreadcrumbJsonLd` (`:153`) and `BreadcrumbListJsonLd` (`:173`). Both are in use
   (`creator/[name]` uses the first, everything else the second). Pure copy-paste; one
   should be deleted. Hand to `/dead-code`.

**JSON-LD validity:** all blocks are structurally valid (`@context` + `@type` present,
`itemListElement`/`mainEntity`/`step` arrays well-formed). The only policy problem is the
orphan HowTo in A1(c). The duplicate `WebSite`/`Offer` nodes on `/tools/ev-to-sp` noted on
16-11 are unchanged — harmless, still a smell.

**Status of the 16-11 crawl-graph findings:**

| 16-11 finding | Status today |
|---|---|
| F2 — navbar missing from all prerendered pages (`PersistentNavbar` `useSearchParams` bailout) | **FIXED.** 12 crawlable nav anchors now in every prerendered page except `/`. |
| `index.html` = 0 anchors, 0 headings, body `"Loading team builder..."` | **STILL OPEN, unchanged.** 92 chars of text in a 31 KB file. `src/app/page.tsx` → `HomePageServer` wraps the whole page in one `Suspense`, and `useHomePage.ts:66` / `useShareUrl.ts:122` call `useSearchParams()`, which bails the boundary to its fallback at build time. The site's priority-1.0 URL serves correct `<title>`, canonical and 10 JSON-LD blocks and no content and no links — to GPTBot/ClaudeBot/PerplexityBot, which do not run JS and are allow-listed in `bot-detection.ts`. **Candidate fix worth testing: `export const dynamic = "force-static"` in `src/app/page.tsx`** — that is exactly what makes `/tools/ev-to-sp` the one page whose `useSearchParams` resolves statically. Needs a build check that nothing in the tree reads the request. |
| `/tournaments` 0 inbound links | **STILL OPEN** — now joined by `/blog` and the spread pages (A2). |
| `/explore` `h1` only, `CollectionPage` naming nothing | **STILL OPEN** (reports are client-fetched). |
| Descriptions 175–209 chars | **STILL OPEN**, low harm. |

**Heading order on the marketing pages is sound** (re-measured from the build):
`/faq` h1 + 13×h2; `/tools/ev-to-sp` h1 + 6×h2 + 7×h3; `/tournaments` h1 + 6×h2;
`/blog` h1 + h2; mega guides h1 → h2 → h3. `/champions` still jumps h2 → h4 for the 81
cards (semantics nit). `index.html` and `feedback.html` still have **no `h1` at all**.

---

# PART B — Accessibility (WCAG 2.1 AA)

## B1. VGC-344 — verdict: **TRUE and fully implementable**

Three Pokémon-type colour maps exist in the UI (two more are Discord embed integers —
`src/lib/discord-bot.ts:36`, `src/app/api/feedback/route.ts:22` — and are not a contrast
surface):

| # | Location | Shape | Status |
|---|---|---|---|
| 1 | `src/lib/utils/type-colors.ts:8` `TYPE_COLORS` | `{bg, text, border}` ×19 incl. Stellar | **CANONICAL — already fixed.** 13 pastels now carry `text: "#1A1A2E"` (5.42–11.38:1). Guarded by `src/lib/utils/__tests__/type-colors.a11y.test.ts`, which computes the ratio rather than snapshotting it. |
| 2 | `src/components/champions/type-colors.ts:6` `CHAMPIONS_TYPE_COLORS` | bg string ×18, Gen-3-era palette | **DUPLICATE — 13/18 fail AA** |
| 3 | `src/components/report/InlinePokemonEditor.tsx:75` `TYPE_BG` | bg string ×18, **byte-identical bg values to #1** | **DUPLICATE — 13/18 fail AA** |

Neither duplicate carries a `text` field, so every consumer hardcodes `text-white`. The
a11y guard test imports only `@/lib/utils/type-colors`, so both duplicates sit outside it.

**Measured ratios — white `#FFFFFF` on each background. Badges are 10–11px bold, i.e.
small text, so the bar is 4.5:1.**

`CHAMPIONS_TYPE_COLORS` — rendered `text-white` at
`MegaLandingContent.tsx:107–108` (the `h1`-adjacent type badges on all 81 SEO pages),
`MegaLandingContent.tsx:216–218`, `ChampionsContent.tsx:231–233`:

| Type | bg | white | `#1A1A2E` would give |
|---|---|---|---|
| Electric | `#F8D030` | **1.49:1** | 11.42:1 |
| Ice | `#98D8D8` | **1.60:1** | 10.68:1 |
| Ground | `#E0C068` | **1.76:1** | 9.67:1 |
| Steel | `#B8B8D0` | **1.94:1** | 8.78:1 |
| Grass | `#78C850` | **2.06:1** | 8.27:1 |
| Fairy | `#EE99AC` | **2.15:1** | 7.95:1 |
| Bug | `#A8B820` | **2.20:1** | 7.75:1 |
| Normal | `#A8A878` | **2.46:1** | 6.93:1 |
| Rock | `#B8A038` | **2.59:1** | 6.60:1 |
| Flying | `#A890F0` | **2.65:1** | 6.43:1 |
| Fire | `#F08030` | **2.68:1** | 6.36:1 |
| Water | `#6890F0` | **3.07:1** | 5.55:1 |
| Psychic | `#F85888` | **3.11:1** | 5.48:1 |
| Fighting / Poison / Ghost / Dragon / Dark | — | 5.62–6.61:1 pass | would fail |

`InlinePokemonEditor.TYPE_BG` — rendered `text-white` at `:199–205`, same 13 types:
Electric `#F7D02C` **1.50:1**, Ice `#96D9D6` **1.59:1**, Ground `#E2BF65` **1.77:1**,
Steel `#B7B7CE` **1.97:1**, Grass `#7AC74C` **2.08:1**, Bug `#A6B91A` **2.19:1**,
Normal `#A8A77A` **2.48:1**, Rock `#B6A136` **2.58:1**, Flying `#A98FF0` **2.67:1**,
Fire `#EE8130` **2.69:1**, Fairy `#D685AD` **2.69:1**, Water `#6390F0` **3.10:1**,
Psychic `#F95587` **3.15:1**. (Same 5 pass.)

**Worse case — the "Coming Soon" cards.** `ChampionsContent.tsx:258–261` uses
`text-white/70` inside a container with `opacity-60`. Composited against its own badge
background that is **1.32–2.00:1** (Electric 1.32, Ice 1.39, Ground 1.50, Steel 1.62,
Grass 1.68, Fairy 1.72, Rock 2.00) — before the parent 0.6 opacity is applied at all.

**Fix (small, mechanical, and the pattern already exists):** give both duplicates the
`{bg, text}` shape and copy the canonical map's ink decision — `#1A1A2E` for the 13
pastels, `#FFFFFF` for the 5 dark types — then extend
`__tests__/type-colors.a11y.test.ts` to iterate all three maps so a fourth copy cannot
regress. Best outcome is deleting both duplicates in favour of `@/lib/utils/type-colors`;
`CHAMPIONS_TYPE_COLORS` is only ~1–3 hex steps away from canonical per type and has no
Stellar entry. **Note the blocker in the source:** the docblock added at
`src/components/champions/type-colors.ts:1–5` says *"Deliberately not the canonical map:
the values differ, and swapping them would change what these SEO pages render"* — that
comment will be read as "do not fix this" and should be replaced as part of the ticket.

## B2. `bg-accent` + `text-white` — 6 remaining sites, 1.40–1.90:1 in dark mode

Prior report's B1 is **mostly fixed**: the `--accent-foreground` token now exists
(`globals.css:45` `#FFFFFF` light, `:308` `#0B0B1A` dark, with print/mode overrides at
`:366,396,785`) and almost every call site uses `text-accent-foreground`. Six did not get
converted:

- `src/components/report/SpeedTierChart.tsx:143` (modifier chips, active state)
- `src/components/report/SpeedTierChart.tsx:530` (Trick Room toggle, active state)
- `src/app/champions/[pokemon]/MegaLandingContent.tsx:177` — **primary CTA on all 81 SEO pages**
- `src/app/champions/[pokemon]/MegaLandingContent.tsx:242` — second CTA, same pages
- `src/app/champions/ChampionsContent.tsx:307`
- `src/app/explore/spreads/[species]/page.tsx:222`

White on the dark-mode accent, all nine gen themes:
gen3 `#86efac` **1.40:1**, gen2 `#fcd34d` **1.44:1**, gen8 `#67e8f9` **1.45:1**,
gen5 `#7dd3fc` **1.67:1**, gen7 `#fdba74` **1.69:1**, gen4 `#93c5fd` **1.80:1**,
gen1 `#c4b5fd` **1.85:1**, gen9 `#fda4af` **1.89:1**, gen6 `#fca5a5` **1.90:1**.
(Light mode is 4.75–4.83:1, i.e. the token was tuned to just clear AA — which is why only
dark mode breaks.) **Fix: `text-white` → `text-accent-foreground`, 6 lines.**

## B3. Status of the other 16-11 findings (re-verified, not re-argued)

| 16-11 | Status |
|---|---|
| **B2** `dark:` wired to the OS not the theme attr | **FIXED.** `globals.css:5–12` now declares a `dark` custom variant off `data-dark-mode` with `:where()`; 135 `dark:` utilities now follow the toggle. |
| **B3** canonical `TYPE_COLORS` white-on-pastel | **FIXED** (see B1). |
| **B4** mega pages duplicate the palette | **STILL OPEN** = VGC-344 copy #2. |
| **S1** `SpeedTierChart` hardcoded dark-tuned colours | **STILL OPEN**, line numbers unchanged. |
| **S3** `focus:outline-none` with no adequate replacement | **STILL OPEN**, 53 occurrences (was 57). Two have **no replacement ring at all**: `src/components/explore/ExploreFilters.tsx:657` (a text input) and `src/components/ui/NotificationBell.tsx:129`. |
| **S4** slide-options sheet has no focus management | **STILL OPEN** (`SlideNavControls.tsx`). |
| **M1** section tablist has no arrow-key nav | **STILL OPEN**. |
| **M2** control borders below 3:1 | **STILL OPEN** — recomputed: `#E0DDD5` on `#FAF9F6` = **1.29:1**, `#2A2A52` on `#0B0B1A` = **1.44:1**. No `--border-control` token. |
| **M5** heading-order breaks in the editor | **STILL OPEN**; the public marketing pages are clean (Part A). |
| **M6** touch targets under 44px | **MOSTLY FIXED**; remaining: `CalcInput.tsx:327,342` (32px), `CalcInput.tsx:377` + `SlideNavControls.tsx:395` (40px), `SlideNavControls.tsx:511` (`pointer-coarse:w-7` = 28px wide), **new:** `MatchTracker.tsx:471,484` (`min-h-[32px]`). |
| **N2** reduced motion not honoured by `motion/react` | **STILL OPEN, unchanged.** The CSS `@media (prefers-reduced-motion: reduce)` block at `globals.css:877–884` does not reach JS-driven motion. 10 files import `motion/react`; only `ExploreFilters.tsx:112` calls `useReducedMotion()`; no `MotionConfig` anywhere. One `<MotionConfig reducedMotion="user">` in the root layout fixes all 10. |

**Verified clean (re-checked tonight, do not re-ticket):** every one of the 22 `<img>` in
`src/**` has an `alt` (decorative ones correctly `alt=""`); no `div`/`span` with `onClick`
lacks `role="button"` + `tabIndex` + an Enter/Space `onKeyDown` (`ShareModal.tsx:413,646`,
`WalkthroughOverlay.tsx:225`, `OTSSheetModal.tsx:356` backdrop all correct — the only
`<span onClick>` match in the repo is a comment at `MatchupPlanSlide.tsx:509` describing
the bug that was fixed); text tokens pass comfortably in both modes
(`--text-tertiary`, the weakest, is **5.49–6.25:1** light and **5.91–6.98:1** dark);
`/explore/spreads/[species]` sections use `aria-labelledby` pointing at real `h2` ids.

**New (minor):** the random accent re-roll — `useRandomAccent(posthog)` at
`ExploreContent.tsx:31`, `ChampionsContent.tsx:93`, `TournamentsContent.tsx:206`,
`CreatorProfile.tsx:45` — changes the whole page's accent a second time when the deferred
posthog import resolves. See C4; it is an a11y problem too, since it re-rolls contrast
after the user has started reading.

---

# PART C — Last 20 commits on `main`

Window: `7df8396 … e936efc`. **The clone is NOT shallow** — no `.git/shallow`, 894
commits reachable, every diff in the window read in full. (Earlier swarm notes about
missing history do not apply tonight.)

Shape: 3 merges (#95–#98), one `cleanup/2026-11` adoption wave of 7 `chore:` refactors
(~4,000 lines moved), 5 `fix(security)`/`fix` commits on the sprite proxy and id
validation, 1 test-only commit (+1,605 lines, 113 tests), 1 docs commit, 1 deps bump,
1 Vercel config change.

**Generally healthy:** 1 `console.log` in non-test source (an intentional cron summary,
`weekly-digest/route.ts:398`); 1 empty `catch {}` (`useDarkMode.ts:23`); zero
`TODO`/`FIXME`/`HACK`/`@ts-ignore`/`debugger`; every `eslint-disable` carries a `--`
justification except one; the new tests average 3–4 assertions each with no
`skip`/`only`. The pre-commit gate is visibly being run.

### C1. #96 shipped a change that contradicted the comment it deleted; #97 fixed it — `98961e0` → `cc951d2`

`98961e0` deleted a 40-line slug map from
`src/app/champions/[pokemon]/opengraph-image.tsx` whose comment read *"duplicated here
because the **edge runtime cannot import from `@/lib`** (no Node.js modules, and the
import chain may pull in neon…)"*, replaced it with
`import { megaGuideSpriteUrl } from "./og-sprite"` → `@/lib/utils/sprite-slug` →
`@/lib/data/mega-pokemon`, **and left `export const runtime = "edge"` in place.** The
dedup is right; doing it under `runtime = "edge"` is the thing the deleted comment warned
about. `cc951d2`, the next commit and a separate PR, flips both that route and
`/api/sprite` to `runtime = "nodejs"`.

Worth a follow-up because it says something about the gate: a change that invalidated its
own documented constraint got through review and the build, and needed a second PR hours
later. Nothing to fix in the tree now; the current state is correct.

### C2. Sprite proxy: a content-type default that defeats the allowlist — `18f4e44`

`src/app/api/sprite/route.ts:131`:

```ts
const contentType = upstream.headers.get("content-type") ?? "image/png";
if (!ALLOWED_TYPES.has(contentType.split(";")[0].trim().toLowerCase())) { … 502 }
```

The commit's stated goal is *"allows only png/gif/webp"* and the comment above
`ALLOWED_TYPES` is explicit: *"Not `image/*`: an SVG can carry script, and these bytes are
served from our own origin."* But a response with **no** `Content-Type` is **defaulted to
`image/png` and then passed the allowlist** — arbitrary bytes re-served same-origin as
`image/png`. The host allowlist makes this low severity, but the default inverts the
check's own intent; a missing header should be a 502. Second nit: the `Content-Type`
response header echoes the raw upstream string including parameters rather than the
validated bare type.

Everything else in these two commits is solid — per-IP rate limiting via `apiGuard`
(600/min, correctly per-IP: `api-guard.ts:31–33`), manual redirect following with
`rejectTarget` re-applied to **every** hop, `%2f`/`%5c` rejection, explicit-port
rejection, streamed 5 MB cap that cancels the reader, 3 s abort. 125 lines of tests. This
is good work with one loose default.

### C3. A "docs:" commit that deletes a behaviour claim — `31d72c4` (checked out, claim is TRUE)

A commit titled `docs: bring README, WIKI, CLAUDE.md and AGENTS.md in line with the code`
also rewrote `src/lib/explore/chronological-cursor.ts:1–29`, deleting a boxed
**"VGC-295 IS ONLY HALF-FIXED. DO NOT ASSUME THE BUG IS GONE"** warning and replacing it
with "fixed in two halves".

I verified the claim rather than trusting it: `src/app/api/explore/route.ts:197,201`
(popular), `:215,219` (views) and `:234,238` (chronological) now have WHERE and ORDER BY
both on `date_trunc('milliseconds', …)` with an `s.id` tiebreaker. **The SQL half is
genuinely done; the comment removal is accurate.** Two residual notes: the legacy
no-`id` cursor branches (`:199,217,236`) still do the 2-tuple compare and so retain the
tie bug for cursors already in caches (documented tolerance, not a regression); and a
`docs:`-labelled commit is the wrong place to retire a load-bearing warning — per
CLAUDE.md's Ignored Build Step rule, commit-type accuracy on this repo is not cosmetic.

### C4. A behaviour-preserving refactor preserved a bug that is now trivially removable — `7cb3c4f`

The wave extracted the inline `useEffect(() => { applyRandomAccent(); posthog?.capture(…) }, [posthog])`
into `useRandomAccent(...deps)` and called it `useRandomAccent(posthog)` at
`ExploreContent.tsx:31`, `ChampionsContent.tsx:93`, `TournamentsContent.tsx:206`,
`CreatorProfile.tsx:45`. The `[posthog]` dependency only ever existed because the
`capture` call shared the effect. Now that the two are split, `posthog` — which starts
`null` and becomes non-null when the idle-deferred posthog-js import resolves (per
CLAUDE.md) — **re-rolls the page's accent palette a second time, after first paint.** A
visible colour flash on four public pages. The extraction was faithful; the dependency is
now meaningless. Drop the argument (`useRandomAccent()`), as the other six call sites do.

### C5. The same commit entrenched the VGC-344 a11y failure behind a "don't change this" comment — `7cb3c4f`

`7cb3c4f` consolidated two byte-identical copies of the Gen-3 palette
(`ChampionsContent.tsx`, `MegaLandingContent.tsx`) into the new
`src/components/champions/type-colors.ts`. Good dedup — but it copied the values forward
untouched while all the `text-white` consumers stayed, and added a docblock asserting the
map is *"deliberately not the canonical"* and that *"swapping them would change what these
SEO pages render"*. Factually true and beside the point: the issue is the **ink**, not the
backgrounds, and the canonical map had already been fixed the same way. A future reader
will take that comment as a decision not to fix. See B1.

### C6. Two halves of one security commit disagree on the fix — `87b9ae3`

The commit's own message says the risk is *"an object or array"* reaching SQL.
`src/app/api/user/drafts/route.ts:155` types the field honestly —
`json.body as { draftId?: unknown }` — then `ShareIdSchema.safeParse`s it.
`src/app/api/user/collections/route.ts:80` keeps
`json.body as { action?: string; collectionId?: string }`, i.e. **still asserts the type
the commit exists to stop trusting**, before `CollectionIdSchema.safeParse` at `:147`.
The runtime behaviour is correct in both; only the collections half still lies to the
type-checker about the very input it is validating. One-word fix (`string` → `unknown`).
Also cosmetic: the redundant `if (!raw.collectionId)` pre-check makes bad input return
two different messages ("Missing collectionId" vs "Invalid body"), both 400.

### C7. One unexplained eslint-disable in a 4,000-line refactor wave

`src/components/home/HomePageClient.tsx:329` —
`// eslint-disable-next-line react-hooks/exhaustive-deps` with no `--` reason. Every other
disable in `src/**` (20+) states why. Trivial, but `HomePageClient` is the file the wave
split, so the deps list there is exactly what a reader will want justified.

### Checked and clean

`6634512` (Vercel `ignoreCommand` for agent branches) — correct and directly serves the
cost guardrails. `2a5cacd` — 19 route test files, healthy assertion density, no skips, no
weakened assertions, no application code touched. `bb965c4` — `FallbackSprite` into its own
file so it never pulls `useTheme`; matches the CLAUDE.md architecture note exactly.
`de9539c` — deps bump only. `645263d`, `c174280`, `7df8396`, `51bab0d`, `d5ec80f` — pure
extraction/adoption; no logic drift found in the hunks I read.

---

## Ranked, cheapest-first

| # | Fix | Files | Size |
|---|---|---|---|
| 1 | `text-white` → `text-accent-foreground` (6 sites, dark mode 1.40–1.90:1) | B2 list | XS |
| 2 | Add `/blog` **and** `/tournaments` to `PageFooter.NAV_LINKS` | `PageFooter.tsx:10–23` | XS |
| 3 | Delete the orphan `HowToSchema` + its unrendered steps | `faq/page.tsx:109,142` | XS |
| 4 | M-A → M-A/M-B/M-C in the description, keyword and CTA copy | `tools/ev-to-sp/page.tsx:20,34,345` | XS |
| 5 | Add `images: [{ url: "/opengraph-image", … }]` to `/champions` and the spread pages | `champions/page.tsx:17`, `spreads/[species]/page.tsx:76` | XS |
| 6 | Drop the stale `posthog` arg from 4 `useRandomAccent` calls | C4 list | XS |
| 7 | 502 on a missing upstream `Content-Type` in the sprite proxy | `api/sprite/route.ts:131` | XS |
| 8 | Shorten the spread-page title to `{name} EV Spreads` | `spreads/[species]/page.tsx:58` | XS |
| 9 | Give both duplicate type maps the `{bg,text}` shape with `#1A1A2E` ink; extend the a11y test to all three maps; rewrite the misleading docblock | `champions/type-colors.ts`, `InlinePokemonEditor.tsx:75`, 5 render sites, `type-colors.a11y.test.ts` | S |
| 10 | `<MotionConfig reducedMotion="user">` in the root layout | `app/layout.tsx` | S |
| 11 | Delete one of the two identical breadcrumb JSON-LD components | `seo/JsonLd.tsx:153` or `:173` | S |
| 12 | Try `dynamic = "force-static"` on the homepage so `/` prerenders real HTML | `app/page.tsx` | S, needs a build check |
| 13 | Surface the per-species spread pages in the UI (chip link on `/explore`, or an index page) | `ExploreFilters`/new `spreads/page.tsx` | M |
