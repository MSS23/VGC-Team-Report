# R-SEO/AEO — 7 December 2026

Agent: SEO/AEO specialist (overnight swarm). Site: https://pokemonvgcteamreport.com
Scope: static on-repo audit (Task A) + AEO/GEO web scan (Task B).

**Constraints honoured.** Nothing was submitted to any directory, console, forum or index.
No form, post or email was sent. VGC-148 (submissions) was treated as out of scope.
No repo file outside `.swarm/` was edited; no commit. Every metadata/content item below is a
**recommendation with file:line**, not an applied change.

## Method / evidence basis

Three independent sources of truth were used, so nothing below rests on reading source alone:

1. Source reading of `src/app/**` metadata exports, `sitemap.ts`, `robots.txt`, `public/llms*.txt`.
2. **The committed production build output** in `.next/server/app/**/*.html` (BUILD_ID `xqpRYXtqsbLGhus-Ha1wI`) —
   parsed every prerendered page's `<title>`, `description`, `canonical`, `og:image`, `robots`,
   plus server-rendered `h1`/`h2`/anchor/word counts.
3. **A live production server** (`next start`, port 3977) for the ISR routes that are not
   prerendered — notably `/explore/spreads/[species]`. Needed a browser User-Agent:
   `src/lib/security/bot-detection.ts:18` blocks `/curl/i`, so curl gets a 403 from `src/proxy.ts:41`.

---

# TASK A — on-repo SEO audit

## A0. Verification of the three tickets being implemented tonight

| Ticket | Claim | Verdict | Evidence |
|---|---|---|---|
| VGC-364 | `/champions` declares openGraph without images, so it serves no og image | **FALSE — already working** | `src/app/champions/page.tsx:17-23` has no `images` key, BUT `src/app/champions/opengraph-image.tsx:1-8` exists in the same route segment. Next.js merges a segment's own file-based og image whenever that segment's `openGraph` has no `images` own-property (`node_modules/next/dist/lib/metadata/metadata-resolution-primitives.js:113-122`). Built HTML `.next/server/app/champions.html` emits `og:image = https://pokemonvgcteamreport.com/champions/opengraph-image?eb67b88f1dfd9d1a` + `og:image:type/width/height/alt` and the five `twitter:image*` tags. Confirmed again live on port 3977. **Do not "fix" /champions — adding `images` there would override the purpose-built Champions card with a generic one.** |
| VGC-364 | `/explore/spreads/[species]` declares openGraph without images, so it serves no og image | **TRUE — confirmed** | `src/app/explore/spreads/[species]/page.tsx:76-82` (`openGraph`, no `images`) and `:83` (`twitter`, no `images`). No `opengraph-image.*` file in `src/app/explore/spreads/[species]/`. The ancestor `src/app/explore/opengraph-image.tsx` is **not** inherited, because the child's own `openGraph` key wholly replaces the accumulated one (primitives.js:145-147) and the child segment contributes no static image file of its own (primitives.js:94). Live fetch of `/explore/spreads/incineroar` returns `og:title`, `og:description`, `og:url`, `og:site_name`, `og:type`, `twitter:card/title/description` and **zero `og:image`, `og:image:*` or `twitter:image`** → blank Discord/X card. |
| VGC-365 | Spread-page titles run 60–74 chars | **TRUE, but the range is wrong — it is 57–79** | Title template `src/app/explore/spreads/[species]/page.tsx:59`: `` `${name} EV Spreads — Most Common VGC Builds` `` plus the 18-char `" \| VGC Team Report"` suffix from `src/app/layout.tsx:37`. Length = `len(name) + 54`. Over the 1348-entry catalogue in `src/lib/data/pokemon.ts` (resolved via `speciesDisplayName`, `src/lib/spreads/species-spreads.ts:139-141`): min 57 (`Mew`, `Muk`), max **79** (`Dudunsparce-Three-Segment`, `Urshifu-Rapid-Strike-Gmax`), **1124 of 1348 (83.4%) exceed 60**. Real VGC names: `Incineroar` 64, `Flutter Mane` 66, `Ogerpon-Cornerstone-Tera` 78. |
| VGC-365 | `/faq` defines a `HowToSchema` it never renders | **FALSE as worded — the real defect is the inverse** | `src/app/faq/page.tsx:142` **does** render `<HowToSchema steps={SHARE_VGC_TEAM_HOW_TO_STEPS} />`, and the `HowTo` JSON-LD is present in `.next/server/app/faq.html` (parsed: Organization, WebSite, WebApplication+SoftwareApplication, BreadcrumbList, FAQPage, **HowTo**). The actual problem: the five steps declared at `src/app/faq/page.tsx:109-130` are **never rendered as visible page content**. Step 5's text ("Embed in Discord or any website") does not appear anywhere in the visible body. That is exactly the policy violation VGC-317 removed for FAQPage on the homepage — see the rule written at `src/components/seo/JsonLd.tsx:198-204` and `src/components/home/HomePageServer.tsx:12-15`. Secondary: Google retired HowTo rich results for all surfaces (Aug 2023 / Sep 2023), so the markup has no SERP upside; its only remaining value is as AI-retrievable structured text, which is lost anyway while the steps are invisible. |
| VGC-369 | Homepage ships 92 characters of HTML with 0 anchors and 0 h1 | **TRUE — exact** | `.next/server/app/index.html`, `<div id="main-content">` contains precisely `<p role="status" class="p-8 text-center text-text-secondary">Loading team builder...</p>` and nothing else. Whole-body counts (scripts stripped): **0 `<h1>`, 0 `<h2>`, 1 `<a>` (the "Skip to content" link from `src/app/layout.tsx:99`), 6 words of text.** Cause chain: `src/app/page.tsx:9` → `src/components/home/HomePageServer.tsx:17` wraps everything in one `<Suspense>` whose only child is the client component `HomePageClient`, which calls `useSearchParams()` via `src/hooks/useHomePage.ts:66`. `useSearchParams` in a client component forces its nearest Suspense boundary to render the **fallback** during a static prerender, so the three server-rendered slots passed as props at `HomePageServer.tsx:18` (`<LandingSprites/>` :23, `<LandingSteps/>` :47, `<LandingFeedback/>` :69) are inside the bailed-out boundary and never reach the HTML. |
| VGC-372 | `llms-full.txt` states a blanket SP formula that is wrong at the 248-EV boundary | **TRUE — and already fixed in the working tree tonight** | See §A1 below for the quoted line and the fix check. |

## A1. VGC-372 — the offending line, quoted

**As committed (git HEAD), `public/llms-full.txt:92`,** the offending clause:

> In formula terms, SP = ceil(EVs / 8), with a floor of 1 SP for any non-zero investment, giving the ladder 4 EVs = 1 SP, 12 EVs = 2 SP, 20 EVs = 3 SP … 248 EVs = 32 SP (the per-stat cap, which a maxed 252-EV stat also hits).

Why it is wrong: `ceil(248 / 8) = 31`, so the stated formula contradicts the ladder value stated in
the same sentence, and contradicts the implementation. `src/lib/analysis/stat-calculator.ts:139-143`:

```ts
export function evToChampionsSp(ev: number): number {
  if (ev <= 0) return 0;
  if (ev >= 248) return CHAMPIONS_MAX_SP_PER_STAT;          // ← the special case the doc omitted
  return Math.min(CHAMPIONS_MAX_SP_PER_STAT, Math.max(1, Math.ceil(ev / 8)));
}
```

`ceil(EV/8)` is correct for every rung of the real ladder (4, 12, 20 … 244 → 1…31) because those are
all `8k+4`; it diverges only at the capped top rung, `EV = 248`, where the code returns 32 and the
formula returns 31. Correct single-expression form: `EV >= 248 ? 32 : min(32, max(1, ceil(EV/8)))`.

**Status: already implemented tonight by another agent.** `public/llms-full.txt` and
`public/llms.txt` are both modified in the working tree (`git status`: ` M public/llms-full.txt`,
` M public/llms.txt`). The new `llms-full.txt:92` text states the formula "holds for every rung up to
31 SP (244 EVs) … any stat holding 248 EVs or more is worth the full 32 SP even though
ceil(248 / 8) on its own would say 31", and `llms.txt:29` was corrected in the same pass.
**I checked both against `evToChampionsSp` and they are now exactly right.** No further change needed;
the implementing agent should not re-edit these two lines. Note `public/llms.txt:29` never carried the
blanket formula, so only `llms-full.txt` was ever wrong.

## A2. Titles outside 30–60 chars

Lengths are the rendered `<title>`, i.e. including the 18-char `" | VGC Team Report"` template
(`src/app/layout.tsx:37`). Measured from built HTML except where noted.

| Route | file:line | Len | Issue | Recommendation |
|---|---|---|---|---|
| `/explore/spreads/[species]` | `src/app/explore/spreads/[species]/page.tsx:59` | 57–**79** (83.4% > 60) | too long (VGC-365) | Drop the em-dash tail: `` `${name} EV Spreads — Top VGC Builds` `` → `len+46` (max 71, still long for Ogerpon forms), or better `` `${name} EV Spreads` `` + `title: { absolute: ... }` to skip the suffix → `len+11`, max 36, min 14. Safest: `` title: { absolute: `${name} EV Spreads — VGC Builds \| VGC Team Report` } `` only for short names and a truncating helper for the rest. A per-name `.slice()` is wrong (it cuts mid-word); prefer dropping the suffix with `title: { absolute }`. |
| `/champions` | `src/app/champions/page.tsx:14` | 63 | 3 over, despite the `<= 60` comment at `:13` | `"Pokemon Champions Reg M-C Megas & Z Megas"` is 41 + 18 = 59 in plain chars; the build renders 63 because `&` becomes `&amp;`. Entity-escaped length is what Google measures in the rendered document but SERP truncation is by pixel width of the decoded text, so this is **cosmetic only** — the comment at `:13` is right. No change needed; optionally replace `&` with `and` to make the `<= 60` audit pass. |
| `/blog` | `src/app/blog/page.tsx` (`title: "Blog"`) | 22 | too short, and indexable + sitemapped (`src/lib/data/blog-posts.ts:275-284`) | `"VGC Guides & Champions Format Blog"` → 52. Currently the title carries zero keyword. |
| `/changelog` | `src/app/changelog/page.tsx` | 27 | too short | `"Changelog — What's New"` → 40. Low priority (sitemap priority 0.3). |
| `/feedback` | `src/app/feedback/page.tsx` | 26 | too short | **No action** — `robots: noindex, follow`, correctly absent from sitemap. |
| `/dashboard` | `src/app/dashboard/page.tsx` | 27 | too short | **No action** — `noindex, nofollow`. |
| `/dashboard/privacy`, `/dashboard/profile` | `src/app/dashboard/{privacy,profile}/layout.tsx` | 51 | **no own title at all** — both render the root default `"VGC Team Report - Build and Share Pokemon VGC Teams"` | `noindex, nofollow`, so SEO-irrelevant; still worth a real title for browser tabs/history. |
| `/_global-error` | `src/app/global-error.tsx` | 28 | short, no description, no canonical | **No action** — error boundary. |

**Clean:** all 81 `/champions/mega-*` pages (51–58, generated at `src/app/champions/[pokemon]/page.tsx:66` with an explicit length budget comment at `:62-65`), `/faq` 49, `/explore` 56, `/explore/spreads` 59, `/tools/ev-to-sp` 58, `/tournaments` 48, `/support` 41, `/privacy` 32, `/terms` 34, `/blog/[slug]` 53, `/compare` 35.

## A3. Descriptions outside 70–160 chars

| Route | file:line | Len | Issue |
|---|---|---|---|
| `/` (and inherited by `/privacy`, `/terms`, `/_not-found`, `/dashboard/*`) | `src/app/layout.tsx:39` | **202** | 42 chars over. Google truncates ~155–160. Trim to ~155: the clause "Supports Pokemon Champions 2026, Mega Evolution, and all VGC formats." is the expendable tail. |
| `/privacy` | `src/app/privacy/page.tsx` | 202 | **has no own description** — inherits the root 202-char one, which describes the product, not the policy. Add a 90–140-char page-specific description. |
| `/terms` | `src/app/terms/page.tsx` | 202 | same as `/privacy`. |
| `/champions` | `src/app/champions/page.tsx:9-10` (`HUB_DESCRIPTION`) | **209** | 49 over. The dynamic `${getRegMCMegas().length}` (81) is fine; cut "and team breakdowns from the competitive community." |
| `/explore` | `src/app/explore/page.tsx` | 194 | 34 over. |
| `/tools/ev-to-sp` | `src/app/tools/ev-to-sp/page.tsx` | 185 | 25 over. |
| `/tournaments` | `src/app/tournaments/page.tsx` | 175 | 15 over. |
| `/explore/spreads` | `src/app/explore/spreads/page.tsx:29-30` | 163 | 3 over — ignore. |
| All 81 `/champions/mega-*` | `src/app/champions/[pokemon]/page.tsx:68` | **164–187, all 81 over 160** | Template is `` `Complete ${displayName} VGC guide for Pokemon Champions ${reg.legalIn}: best SP spreads, movesets, damage calcs, and top competitive teams. ${ability} with ${megaStone}.` ``. `reg.legalIn` ("Regulation M-A, M-B and M-C") is the biggest cost. Drop the trailing `${ability} with ${megaStone}.` sentence (~30–45 chars) → lands 125–150. These are the SEO-critical pages; worth doing. |
| `/explore/spreads/[species]` | `src/app/explore/spreads/[species]/page.tsx:62` (with data) | **~230–250** | Far over. The no-data variant at `:63` is ~150–175. Shorten the with-data branch: `` `The ${n} most common ${name} EV spreads in VGC, from ${t} public team reports — natures, items and the reports behind each.` `` |
| `/creator/[name]` | `src/app/creator/[name]/page.tsx:14` | `157 + 2×len(creator)` → **over 160 for any name ≥ 2 chars** | Drop the second `${creator}` mention: "Browse all public Pokemon VGC 2026 team builds they have shared." |
| `/dashboard` | `src/app/dashboard/page.tsx` | 55 | under 70; `noindex` → no action. |
| `/_global-error` | `src/app/global-error.tsx` | 0 | **no description**; error boundary → no action. |

**Clean:** `/faq` 141, `/blog` 136, `/blog/[slug]` 149, `/support` 91, `/changelog` 84, `/compare` 104.

## A4. Canonicals

**No broken canonicals, and no hardcoded `localhost` or `vercel.app` anywhere in a URL that ships
to crawlers.** `metadataBase` is the production origin (`src/app/layout.tsx:40`); every canonical,
`og:url` and sitemap URL is built from the literal `https://pokemonvgcteamreport.com` or the shared
`BASE`/`SITE` constants (`src/app/sitemap.ts:8`, `src/app/explore/spreads/[species]/page.tsx:17`,
`src/app/explore/spreads/page.tsx:10-11`). The only `localhost`/`vercel.app` strings in `src/` are
legitimately non-SEO: `src/proxy.ts:59-67` (the canonical-host redirect that sends
`vgc-team-report.vercel.app` → `pokemonvgcteamreport.com`), `src/lib/security/cors.ts:8-28`
(origin allowlist), `src/components/ui/ServiceWorkerRegistration.tsx:35` (local-preview guard), and
one prose mention in `src/app/changelog/data.ts:308`.

Routes with **no** canonical: `/_global-error`, `/_not-found`, `/compare`, `/dashboard`,
`/dashboard/privacy`, `/dashboard/profile`. All are `noindex` or error boundaries except
`/_global-error`, so this is correct as designed — and the comment at `src/app/layout.tsx:81-84`
documents why a site-wide canonical was deliberately removed. **No change recommended.**

One genuine risk, not a bug: `src/app/sitemap.ts:93-97` emits creator URLs as
`encodeURIComponent(name)` and `src/app/creator/[name]/page.tsx:29` sets the canonical the same way,
so they match. Good. But a creator name differing only in case produces two distinct sitemap URLs
pointing at the same content with two different canonicals; `src/app/api/creator/[name]/__tests__/case-collision.test.ts`
shows the API already treats this as one creator. **Recommendation:** lower-case or otherwise
normalise the creator slug in `sitemap.ts:86-97` and in the canonical, so case variants collapse to
one indexable URL.

## A5. openGraph blocks declaring no image

Cross-checked every file that exports `openGraph` against the presence of an `images:` key and of a
sibling `opengraph-image.*` file:

| file | has `images:` | sibling og-image file | og:image served? |
|---|---|---|---|
| `src/app/layout.tsx:47-50` | yes | `src/app/opengraph-image.tsx` | yes |
| `src/app/champions/page.tsx:17-23` | **no** | `src/app/champions/opengraph-image.tsx` | **yes** (file convention fills it) |
| `src/app/explore/spreads/[species]/page.tsx:76-83` | **no** | **none** | **NO — this is the only broken one** |
| `src/app/champions/[pokemon]/page.tsx:82,88` | yes | `src/app/champions/[pokemon]/opengraph-image.tsx` | yes |
| `src/app/explore/page.tsx` | yes | `src/app/explore/opengraph-image.tsx` | yes |
| `src/app/explore/spreads/page.tsx:31-36,48,50` | yes | none | yes (`/explore/opengraph-image`) |
| `src/app/faq/page.tsx:18,25` | yes | none | yes |
| `src/app/blog/page.tsx`, `src/app/blog/[slug]/page.tsx` | yes | none | yes |
| `src/app/tournaments/page.tsx`, `src/app/compare/page.tsx`, `src/app/support/page.tsx`, `src/app/changelog/page.tsx`, `src/app/feedback/page.tsx`, `src/app/tools/ev-to-sp/page.tsx`, `src/app/creator/[name]/page.tsx:37,43` | yes | none | yes |
| `src/app/s/[id]/page.tsx:156-158,168,195` | yes (`[]` when no Blob card) | none | deliberately empty → text-only unfurl; see the comment at `:141-150`. Correct as designed. |
| `src/app/privacy/page.tsx`, `src/app/terms/page.tsx`, `src/app/q/[id]/page.tsx`, `src/app/notifications/page.tsx`, `src/app/dashboard/**` | no `openGraph` at all | — | yes — they inherit the root `openGraph` wholesale, images included. Verified `og:image` present in `.next/server/app/{privacy,terms}.html`. |

**Single fix:** add `images` to both `openGraph` and `twitter` at
`src/app/explore/spreads/[species]/page.tsx:76-83`. Two equally good options:
(a) point at the existing hub card — `images: [{ url: "/explore/opengraph-image", width: 1200, height: 630, alt: \`${name} EV spreads\` }]`
(one line each, zero new render cost, matches what `src/app/explore/spreads/page.tsx:31-36` already does); or
(b) add `src/app/explore/spreads/[species]/opengraph-image.tsx` rendering the species name + top spread,
which is higher value but must go through `resolveOgSprite` (`src/lib/sharing/og-sprite.ts`) for the
sprite and must never pass a raw Showdown URL to `ImageResponse` (CLAUDE.md). **Recommend (a) tonight.**

## A6. JSON-LD inventory

**Defined in `src/components/seo/JsonLd.tsx` and rendered:**

| Component | Defined | Rendered at |
|---|---|---|
| `JsonLd` (raw) | `:1-12` | 14 call sites |
| `WebSiteSchema` (WebSite + SearchAction) | `:15-34` | `src/app/layout.tsx:104` — site-wide |
| `OrganizationJsonLd` | `:60-81` | `src/app/layout.tsx:103` — site-wide |
| `HowToSchema` | `:41-58` | `src/app/faq/page.tsx:142` (steps invisible — see A0) |
| `FAQPageJsonLd` | `:205-222` | `src/app/faq/page.tsx:141` (13 Q&A, **all 13 verified visible** in `faq.html`), `src/app/tools/ev-to-sp/page.tsx:128` (7 Q&A, **all 7 verified visible**) |
| `SportsEventJsonLd` | `:92-140` | `src/app/tournaments/page.tsx:66`, `src/app/tournaments/TournamentsContent.tsx:228` |
| `BreadcrumbListJsonLd` | `:175-191` | 7 pages: champions, faq, blog, changelog, tournaments, tools/ev-to-sp, explore/spreads(+[species]) |
| `BreadcrumbJsonLd` | `:153-169` | `src/app/creator/[name]/page.tsx:57` only |

**Ad-hoc schema rendered inline:** `WebApplication`+`SoftwareApplication` (`layout.tsx:105-130`, site-wide),
`ItemList` (`champions/page.tsx:73`, `explore/spreads/page.tsx:77`, `explore/page.tsx:49`,
`champions/ChampionsContent.tsx:100`), `Dataset` (`explore/spreads/[species]/page.tsx:258`, gated on
real data at `:257` — good), `WebPage`+nested `BreadcrumbList` (`champions/[pokemon]/page.tsx:162-175`),
`CreativeWork`+`Person` (`s/[id]/page.tsx:259-283`), `ProfilePage`+`Person` (`creator/[name]/page.tsx:67`),
`Article`+`Person`+`Organization`+`Blog`, and a second `BreadcrumbList` (`blog/[slug]/page.tsx:90,125`),
`Blog`/`CollectionPage` (`blog/page.tsx:59`).

**Defined but never rendered: none.** Every exported component in `JsonLd.tsx` has at least one call
site. (Contrast the historical VGC-317 finding; that has been cleaned up.)

**Dead duplication (cleanup, not SEO):** `BreadcrumbJsonLd` (`:153-169`) and `BreadcrumbListJsonLd`
(`:175-191`) are byte-for-byte identical — same `@type: BreadcrumbList`, same mapping, same guard.
Recommend deleting `BreadcrumbJsonLd` and switching `src/app/creator/[name]/page.tsx:3,57` to
`BreadcrumbListJsonLd`.

**Genuinely missing / weak:**

1. **`Article.image` is absent** — `src/app/blog/[slug]/page.tsx:90-124` emits `Article` with no
   `image` property. Google lists `image` as required for Article rich results; without it the post
   can't earn an image-bearing result. Add `image: [{ "@type": "ImageObject", url: \`${SITE}/opengraph-image\`, width: 1200, height: 630 }]`.
2. **No `image` on the Mega-guide `WebPage`** (`champions/[pokemon]/page.tsx:162-173`) — these are the
   SEO-critical pages and each already has a dedicated `opengraph-image`; wire it in as
   `primaryImageOfPage`.
3. **`Organization.sameAs` lists only GitHub** (`JsonLd.tsx:75-77`). An entity with one `sameAs` and no
   `Person`/`founder` is a thin knowledge-graph signal. Add the project's X/Twitter, Discord invite and
   Reddit presence if they exist. (Recommendation only — I did not look up or verify any account.)
4. **`WebSite.potentialAction` SearchAction** (`JsonLd.tsx:23-30`) targets `/explore?q=`. Harmless, but
   Google **retired the sitelinks searchbox** (Nov 2023), so this earns nothing today. Keep it (it is
   still read by some AI retrievers) but do not count it as a Google win.
5. **`HowTo` has no SERP value** (retired Aug/Sep 2023). See A0 for the visibility defect.
6. **No `BreadcrumbList` on `/explore`, `/s/[id]`, `/support`, `/privacy`, `/terms`.** `/s/[id]` is the
   highest-volume indexable template on the site (5000 sitemap entries, `sitemap.ts:73-84`) and has
   **no breadcrumb at all** — adding `Home › Explore › <team>` is a cheap SERP-presentation win.
7. **No `Person` schema for creators beyond `ProfilePage.mainEntity`** — fine as is.
8. **No `aggregateRating`/`Review` anywhere.** Correct: there is no review data, and fabricating it
   would be structured-data spam. **Do not add.**

## A7. Sitemap coverage

`src/app/sitemap.ts`. Routes present: `/` , `/explore`, `/explore/spreads`, `/champions`, `/faq`,
`/tools/ev-to-sp`, `/tournaments`, `/changelog`, `/support`, `/privacy`, `/terms`, `/llms.txt`,
`/llms-full.txt`, 81 × `/champions/mega-*` (`:39-43`), blog index + posts (`:46`),
`/explore/spreads/[species]` above `MIN_INDEXABLE_REPORTS` (`:63-69`), ≤5000 public `/s/[id]` (`:73-84`),
≤5000 `/creator/[name]` (`:85-98`).

**Indexable routes absent from the sitemap: none found.** Every `page.tsx` under `src/app` is either
sitemapped or explicitly `noindex`:

| Route | robots | In sitemap | Correct? |
|---|---|---|---|
| `/compare` | `noindex, follow` | no | yes — and `sitemap.ts:24-26` documents why |
| `/feedback` | `noindex, follow` | no | yes |
| `/q/[id]` | `index:false, follow:false` (`src/app/q/[id]/page.tsx:13`) | no | yes |
| `/embed/[id]` | `noindex, nofollow` via inline meta (`src/app/embed/[id]/page.tsx:29`) | no | yes |
| `/notifications` | `index:false` (`src/app/notifications/page.tsx:9`) | no | yes |
| `/dashboard`, `/dashboard/{profile,privacy,notifications}` | `noindex, nofollow` | no | yes |
| `/explore/spreads/[species]` below threshold | `index:false, follow:true` (`[species]/page.tsx:72-75`) | no (gated by `getSpeciesWithSpreadData`) | yes — threshold and sitemap agree |

**Sitemapped but not a page: `/llms.txt`, `/llms-full.txt`** (`sitemap.ts:34-35`). Legal per the sitemap
protocol and the comment at `:31-33` gives a real reason (nothing links to them). Low risk; leave.

**Real gaps, all about signal quality rather than coverage:**

1. **No `lastModified` on any static entry** (`sitemap.ts:16-35` and the 81 Mega entries at `:39-43`).
   Google ignores `changefreq` and `priority` entirely and reads only `<lastmod>`, so 95 of the
   non-DB URLs carry **zero** freshness signal. The blog entries do it right
   (`src/lib/data/blog-posts.ts:279-289`). **Recommendation:** give the Mega pages a `lastModified`
   derived from the Mega data module's own revision, and the static pages a build-time or
   hand-maintained date. This is the highest-value sitemap change available.
2. `priority` is set on every entry (`:16-46`) and is ignored by every major engine. Harmless.
3. `/s/[id]` and `/creator/[name]` are capped at `LIMIT 5000` each (`:77`, `:91`) with no pagination
   or sitemap index. Once either passes 5000 rows the oldest URLs silently drop out. Not yet a
   problem, but add a `sitemap.xml` index with `generateSitemaps()` before the share count approaches
   5000.

## A8. robots.txt

`public/robots.txt` — one `User-agent: *` group, `Allow: /`, `Disallow: /api/`, plus the sitemap line.
The comment correctly explains why per-bot groups were removed (VGC-272): a named group replaces the
`*` group with no inheritance. **This file is correct; do not add per-bot groups.**

**But the middleware contradicts it.** `src/lib/security/bot-detection.ts:32` blocks `/ccbot/i` at
`src/proxy.ts:41` with a 403, while `robots.txt` says `Allow: /`. Two consequences:
- Common Crawl (`CCBot`) is the corpus behind a large share of open LLM pretraining **and** several
  retrieval indexes. The comment at `:31` ("AI training-only scrapers (no citation benefit)") is out
  of date for 2026. **Recommendation: un-block `CCBot`** — or, if the intent really is to opt out of
  training, express it in `robots.txt` where it belongs, not as a 403.
- `isBlockedBot` returns `true` for an **empty** User-Agent (`:86`). Several link unfurlers and
  feed readers send none. Low impact, worth knowing.

**Allowed AI agents today** (`bot-detection.ts:73-79`): `gptbot`, `oai-searchbot`, `anthropic-ai`,
`claude-web`, `claudebot`, `perplexitybot`, `amazonbot`. **Missing and worth adding:**
`ClaudeBot/1.0` variants are covered by `/claudebot/i`; not covered are `Google-Extended`
(a robots token, not a UA — belongs in `robots.txt`), `Applebot-Extended`, `meta-externalagent`,
`FacebookBot`, `Bingbot`'s `BingPreview`, `DuckAssistBot`, `YouBot`, `Diffbot`, `cohere-ai`,
`Mistralai-User`, `Bravebot`/`Brave-Search`. Since `isBlockedBot` only blocks on an explicit
`BLOCKED_BOT_PATTERNS` match, most of these pass anyway — the exception is anything matching
`/go-http-client/i` or `/python-requests/i`, which some AI agents still use as their UA.

## A9. Server-rendered content per page (crawlability)

Counts from the built HTML, scripts stripped. This is what a non-JS crawler and most AI retrievers see.

| Route | h1 | h2 | anchors | words |
|---|---|---|---|---|
| `/` | **0** | **0** | **1** | **6** |
| `/explore` | 1 | 0 | 25 | 93 |
| `/explore/spreads` | 1 | 1 | 26 | 112 |
| `/champions` | 1 | 9 | 122 | 1330 |
| `/faq` | 1 | 13 | 26 | 1276 |
| `/tools/ev-to-sp` | 1 | 6 | 38 | 1586 |
| `/tournaments` | 1 | 6 | 31 | 243 |
| `/blog` | 1 | 1 | 37 | 134 |
| `/changelog` | 1 | 49 | 25 | 13848 |
| `/support` | 1 | 2 | 25 | 214 |
| `/champions/mega-kangaskhan` | 1 | 4 | 37 | 182 |

The homepage is the **only** page with no `h1` and no content. Everything else has exactly one `h1`.

### VGC-369 — what is actually lost, and the minimum fix

What is lost, specifically:

1. **No `h1` on the site's highest-authority URL.** The root is the one page every external link,
   every brand query and every AI crawl lands on first, and it offers no heading, so there is no
   on-page topical signal to pair with the title tag. Query-to-page relevance for the head terms
   ("VGC team report", "VGC team builder", "share a VGC team") rests entirely on `<title>` and
   `<meta description>`.
2. **Zero internal links out of the root.** `src/components/home/HomePageServer.tsx:69-96`
   (`LandingFeedback`) and the whole of `HomePageClient`'s nav are client-rendered, so the crawler
   sees 1 anchor — the skip link. The homepage is the strongest PageRank source on the site and it
   currently distributes **none** of it. `/champions`, `/explore`, `/faq`, `/tools/ev-to-sp` and the
   81 Mega guides get their internal links only from each other and the sitemap, which is why the
   whole cluster is under-crawled. This is the single biggest cost.
3. **6 words of indexable text.** Google will render JS and eventually see the real page, but
   (a) render-queue delay is days-to-weeks for a low-authority domain, and (b) **AI retrievers mostly
   do not execute JS**: GPTBot, ClaudeBot, PerplexityBot and CCBot fetch raw HTML. So to every AI
   assistant the homepage of this site literally reads "Loading team builder…". That alone explains a
   large part of the Task B absence.
4. **"Loading team builder…" is the first text in the document**, so it is a candidate for an
   auto-generated SERP snippet and for an AI assistant's one-line description of the site.
5. The three server-rendered slots the code already builds — `LandingSprites` (`:23`),
   `LandingSteps` (`:47`, the three "Paste your team / Add your notes / Share with anyone" steps) and
   `LandingFeedback` (`:69`) — are written as server components specifically so they'd be in the first
   byte (see the comment at `:9-10`), and all three are thrown away by the Suspense bailout.

**Minimum server-rendered content that fixes it** — no redesign, no new copy, no change to the
interactive builder:

> **Move the static slots out of the Suspense boundary.** In
> `src/components/home/HomePageServer.tsx:16-20`, render a server-only `<header>` *as a sibling of*
> the `<Suspense>` rather than as props passed into its child, so the bailout can no longer swallow it:
>
> - one `<h1>` with the head term, e.g. `VGC Team Report — build and share a Pokémon VGC team report`;
> - one `<p>` of 2–3 sentences (~40–60 words) saying what the tool does — the `description` at
>   `src/app/layout.tsx:39` is already written and can be reused verbatim;
> - `<LandingSteps />` as visible `<h2>`/`<p>` content (it is already server-rendered markup at `:47-68`
>   and already describes the three steps);
> - **6–10 real `<a href>` links** to `/explore`, `/explore/spreads`, `/champions`, `/faq`,
>   `/tools/ev-to-sp`, `/tournaments`, `/blog` — plain anchors, not router pushes;
> - keep the `<Suspense fallback>` for `HomePageClient` exactly as it is; the paste box can stay
>   client-only.
>
> That is roughly 120–200 words, one `h1`, three `h2` and ~8 anchors in the static HTML — enough to
> carry the head terms and, more importantly, to make the homepage an internal-link hub again.
>
> **Bonus once the steps are visible on `/`:** the three steps are the first three of the five
> `SHARE_VGC_TEAM_HOW_TO_STEPS` at `src/app/faq/page.tsx:109-130`. Do **not** move `HowToSchema` to the
> homepage unless all five steps are rendered there — that is precisely what VGC-317 removed.
>
> **Verification for the implementer:** after the change, `node scripts/check.mjs` then
> `python3 -c` over `.next/server/app/index.html` should show `h1 >= 1`, `a >= 6`, `words >= 100`.
> A `grep` for `Loading team builder` should no longer be the only text in `#main-content`.

**Companion fix (same root cause, cheap):** the Suspense bailout happens because
`src/hooks/useHomePage.ts:66` calls `useSearchParams()`. If the search-param read were moved into a
smaller leaf component, the rest of `HomePageClient` would SSR normally. That is a larger change than
VGC-369 needs — flagging it as the structural fix, not tonight's.

## A10. Other findings (not ticketed)

1. **`public/llms.txt:3` says `Updated: 2026-05-23`; `llms-full.txt:3` says `2026-10-26`.** Both are
   stamped stale relative to their own content. Any AI reading the stamp will discount the document.
   Bump on every edit.
2. **`llms.txt` "Main URLs" (`:18-24`) is missing the site's best pages.** It lists 7 URLs and omits
   `/explore/spreads` (the usage hub), `/explore/spreads/[species]` (the EV-spread pattern),
   `/tools/ev-to-sp`, `/blog`, `/creator/[name]` and the whole `/champions/[mega]` guide cluster —
   81 pages of exactly the entity-level content AI assistants cite. `llms-full.txt:18-58` has the same
   omissions. **This is the highest-value llms.txt change available.** Add one line per pattern plus
   3–5 representative Mega URLs.
3. **One published blog post.** `src/lib/data/blog-posts.ts` has 4 slugs but only
   `welcome-to-the-vgc-team-report-blog` has `status: "published"` (`:101`); only that one appears in
   `.next/server/app/blog/`. A one-post blog earns neither topical authority nor AI citations.
4. **`/explore` ships 93 words and 0 `h2`.** The main discovery surface is effectively client-rendered.
   Lower priority than the homepage but the same class of problem.
5. **`/champions/mega-*` pages ship only ~182 words** of server-rendered text —
   `src/app/champions/[pokemon]/MegaLandingContent.tsx:1` is `"use client"`, so the bulk of each
   Mega guide is client-rendered. These are described in CLAUDE.md as SEO-critical and they are the
   pages competitors beat on "`<Mega> best build`" queries (Task B). Moving the static prose (stats
   table, legality line, "how it plays" copy) into a server component would roughly triple the
   indexable text on 81 pages for one change.

## A11. 🔴 URGENT, blocked by policy — the whole site says the wrong regulation is current

Independent of every ticket above, and the single most damaging SEO/AEO fact I found:

**Regulation M-D went live on 2 December 2026 and is the current Pokémon Champions format today
(7 December 2026).** Bulbapedia dates M-D as 2 Dec 2026 → 3 Mar 2027. Pikalytics already serves
indexed `gen9championsvgc2026regmd` pages. Insider Gaming, Vandal, Game8, dittobase, pokemon-zone,
metavgc and wikidex all have M-D coverage live.

The site states M-C is current in at least:
`CLAUDE.md:5`; `src/app/champions/page.tsx:9-10,14,46-53` ("Reg M-C is the current Champions
regulation"); `src/app/faq/page.tsx:58,96-98` ("Regulation M-C is the current competitive ruleset …
September 9 – December 2, 2026"); `public/llms.txt:12,21,30`; `public/llms-full.txt:29,46,72,76,115`;
`src/lib/validation/champions-legality.ts` and `src/app/sitemap.ts:36-43` (which prerenders and
sitemaps **only** M-C Megas, so the four new M-D Megas have no page at all).

Consequences: every "current regulation" claim on the site is now false; the `/faq` answer names a
window that ended five days ago; `/champions` and all 81 Mega guides are pinned to a superseded
format while competitors rank for "Reg M-D"; and an AI assistant that reads `llms.txt` will state
M-C is current and be wrong.

**CLAUDE.md:57 holds all Reg M-D work until Manraj says ship**, so this is **reported, not
implemented, and not drafted as a change**. But the two parts that are *not* M-D feature work and
could ship tonight under the existing policy are:

- Stop asserting a *current* regulation where it isn't needed. e.g. `src/app/faq/page.tsx:96-98`
  could describe M-C in the past tense without adding M-D support.
- Bump the `Updated:` stamps and soften "current M-C" to "M-C (Sep 9 – Dec 2 2026)" in
  `public/llms.txt:12,21,30` and `public/llms-full.txt:29,46,72,76,115`.

Both are one-line prose edits that stop the site publishing a false claim. **Escalate to Manraj.**

---

# TASK B — AEO/GEO scan

Searched 7 December 2026. **Staleness flags per the brief:** Pikalytics' own pages state their usage
data was last updated **May 2026**; PokeTools' Reg M-C data is stamped **September 2026**;
pokemon-zone's tier list is stamped **4 October 2026 (Reg M-C)**; Bulbapedia's M-D page still carries a
"expected future event" banner. Treat all of those as possibly stale. The M-D start date
(2 Dec 2026) was corroborated by three independent sources and I am treating it as current.
`www.pikalytics.com` could not be fetched directly — it is outside this session's allowed network
domains — so all Pikalytics observations below come from search-result titles, URLs and snippets.

## B1. "best VGC team builder" — who gets cited, and why not this site

Every result on page one was **Pikalytics**: `pikalytics.com/team/championstournamentsregmc`,
`/team/championstournaments`, `/pokedex/championstournaments`
("Best Pokemon, teams, and builds in Pokemon Champions VGC 2026").

Why Pikalytics wins the citation and this site is absent:

1. **Exact-match page titles.** Pikalytics ships a page literally titled "Pokemon Team Builder
   Pokemon Champions Team Builder". VGC Team Report's homepage title is "VGC Team Report - Build and
   Share Pokemon VGC Teams" — it contains "Build" and "Teams" but never the noun phrase
   **"team builder"**, which is the query. No page on the site is titled for it.
2. **One format-scoped URL per regulation.** `/team/championstournamentsregmc`,
   `/team/gen9championsvgc2026regma`, `/team/championspreview`, `/team/gen9championsvgc2026regmd`.
   Each is a separate indexable entity the moment a regulation drops. VGC Team Report has a single
   `/champions` hub that has to be rewritten each rotation (and, per A11, currently says the wrong one
   is current).
3. **The homepage is empty to a non-JS crawler** (A9/VGC-369). The page that *should* win
   "team builder" ships 6 words. This is the direct, mechanical cause of the absence.

## B2. "how do I share a VGC team" — who gets cited

Three distinct interpretations, three different winners, and VGC Team Report — whose entire product
is the third one — appears in none:

- *In-game sharing*: `support.rk9.gg/kb/article/59-submitting-champions-team-list` and article 9;
  the official `pokemon.com` team-list PDF.
- *Publishing a write-up*: **`victoryroad.pro/sv-reports/`** and `victoryroad.pro/pokemon-sword-shield-team-reports/`.
  Victory Road owns the phrase "team report" in AI answers. Its page is a flat, server-rendered list
  of reports with no JS requirement.
- *Shareable link or image*: Pikalytics' team builder ("copy a team, share it with a link, or export
  a team image").

Why this site is absent despite being the best answer:

1. **Victory Road owns "team report" as an entity**, with a decade of inbound links and a static HTML
   archive. VGC Team Report's `/faq` has a dedicated answer ("How do I share a VGC team using VGC
   Team Report?", `src/app/faq/page.tsx:51-53`) and a 5-step HowTo — but the HowTo steps are invisible
   (A0/VGC-365), so the step-by-step text an assistant would quote is only in JSON-LD, which most
   retrievers skip for prose.
2. **There is no `/how-to-share-a-vgc-team` page.** The content exists as one FAQ answer inside a
   13-question page. AI retrievers cite URL-level answers; a buried FAQ entry rarely wins.
   `.swarm/drafts/r7-content-brief-share-vgc-team-howto.md` already briefs this page — it was never built.
3. `/s/[id]` pages, the actual proof the product works, are 5000 sitemap entries with no
   `BreadcrumbList` (A6.6) and a client-rendered body behind a server hero.

## B3. The structural finding — Pikalytics ships a parallel AI-only site

Across every query, a distinct URL family kept appearing in results:

```
pikalytics.com/ai/pokedex/gen9championsvgc2026regmc/Kangaskhan-Mega
pikalytics.com/ai/pokedex/gen9championsvgc2026regmd/Kangaskhan-Mega
pikalytics.com/ai/pokedex/battledataregmbs3/Kangaskhan-Mega
pikalytics.com/ai/pokedex/gen9vgc2026regi/Incineroar
pikalytics.com/ai/team/gen9vgc2025regh
pikalytics.com/ai/damage-calculator
pikalytics.com/ai/speed-tiers
```

Their search-result titles begin with a literal `#` — i.e. **they are served as raw Markdown**, not
HTML: "`# Kangaskhan-Mega - Best Builds, Moves and Teams in Pokemon Champions VGC 2026 Reg M-C`".
One plain-text, JS-free, entity-per-URL, format-scoped document for every Pokémon × every regulation,
plus one per tool. That is an `llms.txt`-style strategy executed at full catalogue scale, and it is
why Pikalytics is cited for essentially every VGC entity query an assistant receives.

VGC Team Report has two hand-written files (`public/llms.txt`, `public/llms-full.txt`) listing 7 URLs.
It has no per-entity machine-readable surface at all — even though it already *computes* exactly the
right per-entity data at `/explore/spreads/[species]` (real aggregated spreads from real reports) and
`/champions/[mega]` (81 guides).

## B4. The five highest-value keyword/question gaps

Ranked by (AI-citation volume × how close the site already is to owning it).

### 1. `EV to SP conversion` / "how do I convert EVs to Stat Points in Champions"

- **Cited today:** `champdex.com/guides/stat-points`, `pokesynergy.app/guides/stat-points`,
  `game8.co`, `switchbladegaming.com/pokemon-champions/sp-system-explained/`,
  `pokemondb.net/pokebase/439193`, `theclick.gg`, `vandal.elespanol.com`.
- **Why this is #1:** the AI answers are **actively contradictory**. Switchblade and the Spanish
  guides state a flat "1 SP ≈ 8 EVs"; ChampDex and PokeBase state the correct 4-then-8 rule; the
  search summary itself says *"the sources disagree on the conversion math"* and *"The 4-then-8
  version is the more detailed of the two, so it's worth checking against in-game results."* On the
  VP cost, two cited sources give 5 VP and 2 VP per point.
- **Why this site should own it:** `src/lib/analysis/stat-calculator.ts:139-143` is the correct,
  tested implementation including the 248-EV cap that *every* competitor's blanket formula gets wrong;
  `/tools/ev-to-sp` is a working converter with 7 visible FAQs and valid `FAQPage` markup (verified in
  A6) and 1586 words of server-rendered text — the single best-optimised page on the site. It is
  simply not being found.
- **Gap to close:** `/tools/ev-to-sp` is not in `llms.txt`'s URL list (A10.2); its description is
  185 chars (A3); and there is no `/guides/ev-to-sp` style long-form explainer with the full
  1–32 SP ↔ EV table as *text*. Competitors rank with a guide, not a calculator.

### 2. `<Mega> best build / SP spread / moveset` (81 pages of existing inventory)

- **Cited today:** `pikalytics.com/ai/pokedex/<format>/<species>`,
  `poketools.com/meta/champions-bss-reg-m-c/kangaskhan-mega`,
  `pokemon-zone.com/champions/pokemon/kangaskhan-mega-kangaskhan/`.
- **The opening:** search explicitly reported *"Pikalytics' Reg M-C page for Mega Kangaskhan has no
  move or spread data … no EV spread or nature data is available for this format"*, and the only
  spread on offer came from PokeTools' **September 2026** data with a Quiet nature on a physical
  attacker that the summary itself flagged as suspect. **The incumbents have no good Reg M-C spread
  data.** VGC Team Report aggregates spreads from real published reports.
- **Gap:** the 81 Mega guides ship ~182 server-rendered words each (A10.5) and none is in `llms.txt`.

### 3. `<species> EV spread` — the `/explore/spreads/[species]` cluster

- **Cited today:** Pikalytics `/pokedex/<format>/<species>`, PokeTools `/meta/<format>/<species>`.
- The search for "Incineroar EV spread" returned **only** those two families, and they **disagree**
  (Pikalytics: Careful 252/4/12/0/164/76 at 9.8%; PokeTools: Impish 244/4/108/140/12 at 35.8%) —
  the summary attributes the gap to "different sampling or how each site groups sets".
- **Why this site is well placed:** `/explore/spreads/[species]` publishes *provenance* — every
  percentage links to the actual public reports behind it (`[species]/page.tsx:186-197`), with EV and
  SP kept in separate buckets and never pooled (`:366-374`). That is the one thing neither incumbent
  offers and exactly what resolves a contradiction for an AI answer.
- **Gaps:** blank og card (VGC-364), 57–79-char titles (VGC-365), ~230–250-char descriptions (A3),
  and the pattern is absent from `llms.txt`.

### 4. `Pokemon Champions speed tiers` (+ by regulation)

- **Cited today:** `pokemon-zone.com/champions/speed-tiers/?reg=m-b` (regulation-switchable),
  `pikalytics.com/ai/speed-tiers`, `pokesynergy.app/speed-tiers`, `champdex.com/guides/speed-tiers`,
  `pokebase.app/pokemon-champions/speed-tiers`, `insider-gaming.com`, `operationsports.com`.
- **The opening:** *"I didn't find a Reg M-D speed tier chart in these results."* Nobody has M-D speed
  tiers yet. Five days into a new regulation, this is wide open.
- **Why this site is well placed:** it already has a `SpeedTierChart` deriving SP via
  `convertToChampionsSp` (per CLAUDE.md's architecture map). The data and the component exist.
- **Gap:** there is **no public `/speed-tiers` route at all** — it exists only inside a report. This is
  the largest "we have the capability, we ship no indexable page" gap on the site.
  (M-D content is held by CLAUDE.md:57; an M-C speed-tier page is not.)

### 5. `how to share a VGC team` / `VGC team report` as a how-to URL

- **Cited today:** Victory Road, RK9, Pikalytics (see B2).
- **Gap:** no dedicated URL; the answer lives in one FAQ row and in invisible HowTo JSON-LD.
  `.swarm/drafts/r7-content-brief-share-vgc-team-howto.md` already specs the page.

### Competitor-set correction

The brief named Pikalytics, PokePaste, Victory Road and Trainer Hill. Observed reality on 7 Dec 2026:

- **Pikalytics** — dominant, and the only one with an AI-specific URL namespace.
- **Victory Road** — still owns "team report" in AI answers.
- **PokePaste** — did not appear in any of my six searches.
- **Trainer Hill** — **did not appear in any search at all.** It appears to have lost its AI-citation
  position entirely.
- **New entrants doing real damage, none of which are in the brief's list:** `champdex.com`
  (guides + Reg M-C damage calc + EV converter), `pokemon-zone.com` (regulation-switchable speed
  tiers, tier list, per-Pokémon pages), `poketools.com` (per-format per-species meta pages),
  `pokesynergy.app`, `pokebase.app`, `metavgc.com` (damage calculator, **notes**, and shareable
  **team pages with a tactical plan** — the closest functional competitor to this product),
  `dittobase.com` (per-regulation reference pages). Also notable: `glama.ai` MCP servers and a
  "pokemon-vgc-coach" skill are being surfaced for team-analysis queries — AI-native competitors
  with no website at all.

`.swarm/r-competitors-26-10-26.md` predates most of these; a refreshed competitive teardown is worth
a slot in the next run.

## B5. AEO recommendations, in priority order (all recommendations — nothing applied)

1. **Fix the homepage SSR (VGC-369, A9).** AI retrievers do not run JS. Until this lands, the
   homepage reads "Loading team builder…" to every assistant. Everything else is downstream of it.
2. **Ship a per-entity machine-readable surface**, mirroring what Pikalytics does: a plain-text or
   Markdown document per `/explore/spreads/[species]` and per `/champions/[mega]`, generated from the
   data already computed for those pages. Start with the ~80 species that clear
   `MIN_INDEXABLE_REPORTS` and the 81 Megas.
3. **Expand `llms.txt` / `llms-full.txt` to list every URL pattern** and bump the `Updated:` stamps
   (A10.1–2). Cheapest high-value change on the list.
4. **Build `/speed-tiers`** — a public, server-rendered, regulation-scoped speed-tier page. The data
   and component exist; nobody has the current regulation covered.
5. **Build the `/guides/ev-to-sp` long-form explainer** and make the 1–32 SP ↔ EV ladder server-rendered
   text, so the site becomes the tiebreaker on a question where AI answers currently contradict
   themselves — and where this repo already has the only implementation that is right at 248 EVs.
6. **Make the five HowTo steps visible on `/faq`** (A0), which both fixes the structured-data policy
   violation and puts quotable step-by-step prose on the page.
7. **Un-block `CCBot`** (A8) and move any training opt-out into `robots.txt`.
8. **Resolve the Reg M-D staleness** (A11) — escalate to Manraj; do not ship format work unasked.

## B6. VGC-148 — explicitly out of scope

VGC-148 asks for directory/index/forum submissions. **Nothing was submitted, posted, emailed or
filled in.** No new draft was produced either: `.swarm/drafts/` already holds the relevant unsent
copy (`aeo-geo-recommendations.md`, `r7-aeo-outreach-drafts.md`, `r7-ai-citation-recs.md`,
`r7-content-brief-share-vgc-team-howto.md`, `r6-seo-metadata-drafts.md`). Any future submission copy
belongs in `.swarm/drafts/<slug>.md` as an UNSENT draft.

---

## Appendix — exact file:line list for tonight's implementer

| What | Where | Action |
|---|---|---|
| VGC-364 | `src/app/explore/spreads/[species]/page.tsx:76-82` and `:83` | add `images: [...]` to **both** `openGraph` and `twitter` |
| VGC-364 | `src/app/champions/page.tsx:17-23` | **leave alone** — `src/app/champions/opengraph-image.tsx` already supplies the card |
| VGC-365a | `src/app/explore/spreads/[species]/page.tsx:59` | shorten title; 1124/1348 names exceed 60 chars, max 79 |
| VGC-365b | `src/app/faq/page.tsx:109-130` + `:142` | render the 5 steps as visible content (the schema at `:142` already emits); do not delete `HowToSchema` |
| VGC-369 | `src/components/home/HomePageServer.tsx:16-20` (cause: `src/hooks/useHomePage.ts:66`) | move static header/steps/links outside the `<Suspense>` |
| VGC-372 | `public/llms-full.txt:92`, `public/llms.txt:29` | **already fixed in the working tree; verified correct against `src/lib/analysis/stat-calculator.ts:139-143`** — do not re-edit |
