# R5 — Mobile Share→View UX: patterns + audit of our flow

**Date:** 2026-12-14
**Agent:** R5 (UX Researcher), overnight swarm
**Scope:** share→view recipient conversion mechanics (Strava, Pinterest, Behance, Figma Community, Spotify, Goodreads) + read-only audit of our `/s/[id]` flow
**Mode:** READ-ONLY. No source edits, no git state changes.

---

## 0. Evidence quality for this run — read before trusting any number here

Three limits, stated up front rather than papered over:

1. **No analytics.** PostHog credentials are absent from this container. There is **no funnel, no route-popularity, no `share_native_used` / `team_card_download_clicked` / `report_created` event volume** to cross-reference. Every prioritisation below is argued from mechanism and code, not from our own measured conversion. **Do not quote a conversion number from this report — there isn't one.** The events we'd need already exist in code (`share_link_copied`, `share_native_used`, `team_card_download_clicked`, `report_created`, and the `onAnonymousIntent` hook in `ShareViewCTA`), so the funnel is instrumented; it just isn't readable from here.
2. **WebFetch is DNS-blocked in this container for every external host tried** — `web.dev`, `developer.mozilla.org`, `developers.google.com`, `communityhub.strava.com` all failed with `getaddrinfo ENOTFOUND`. Only **WebSearch** worked. So external evidence below is *search-summary grade*: vendor help-centre text, forum threads and secondary blogs, quoted via search results rather than read first-hand. Where that matters I mark confidence `med` or `low`. I did not retry any failing URL more than once.
3. **Prior R5 reports are all ~7 months stale** (see §1). Much of what they recommended has shipped. This report deliberately spends most of its length on what is *still* broken.

---

## 1. Prior R5 reports: what has shipped, what is stale

`ls .swarm | grep -i r5` → five reports, dated **2026-05-13, 05-20, 05-24, 05-25, 05-28**. Nothing since. I read the two newest (`r5-mobile-ux-patterns.md`, 05-28; `r5-mobile-share-ux.md`, 05-24) plus the gap tables of the others.

**Their recommendation list is now mostly DONE. Treat these as stale findings — do not re-file them:**

| May 2026 recommendation | Status now | Evidence |
|---|---|---|
| "Dynamic OG images disabled — highest-impact gap" (P0) | **Shipped, different architecture.** Cards are pre-rendered at save time into Vercel Blob and `og:image` points at a static Blob URL. | `src/lib/sharing/og-image.ts` (whole file), `src/app/s/[id]/page.tsx` lines ~140–200 |
| "No downloadable share card image" (P1) | **Shipped.** 1080×1920 "wrapped" PNG via `/api/team-graphic?style=wrapped`. | `src/components/report/TeamCardCTA.tsx`, `src/lib/sharing/team-graphic-image.tsx` |
| "No post-scroll contextual CTA" (P1) | **Shipped** as `EndOfReportCta`, gated on `isLast`. | `src/components/home/SharedReportSocial.tsx:160`, `HomePageClient.tsx:1119` |
| "Share modal shows a URL string, not the team — move the card preview to the top" | **Shipped.** `TeamCardExport compact` now renders first in the sheet. | `src/components/ui/ShareModal.tsx` ~line 396 |
| "`/s/[id]` is a contentless spinner" | **Shipped** as the server-rendered `ShareHero` (VGC-318). | `src/app/s/[id]/hero.tsx` |
| "Add view count / social proof to the CTA" | **Partly shipped** — `ViewCount` exists but sits in `SharedReportActions`, *not* in the `ShareViewCTA` copy, which is where May argued it belonged. | `src/components/home/SharedReportSocial.tsx:60` |
| "QR code for tournament use" (P2) | **Not in the share flow.** `qrcode` is a dep and is used in `OTSSheetModal.tsx:254` and `TeamOverview.tsx:402`, but `ShareModal.tsx` has no QR path. | grep: zero `qrcode` hits in `ShareModal.tsx` |
| "Anonymous micro-commitment" (P2) | **Not shipped.** Still exactly one gated action (duplicate/fork). | `ShareViewCTA.tsx`, `SharedReportSocial.tsx` |
| "PWA install prompt timing" (P3, "Low") | **Not shipped, and I think May under-rated it.** See §4.2 — it is now a direct competitor to the signup CTA. | `src/components/ui/InstallPrompt.tsx` |

**Net:** the May reports' framing ("gate actions, never content"; "the image is the advertisement") is still the right framing and is now largely implemented. The remaining value is in **(a) tuning what already exists for its destination, and (b) the collisions created by shipping four CTAs independently.**

---

## 2. Reference-app mechanics worth copying

### 2.1 The convergent pattern: gate the *action*, never the *content*

Figma's help centre is explicit that **an account is required to duplicate a Community file**, while a Figma staffer in the forums states that a logged-out viewer "can still view a prototype as expected, but they are encouraged to make an account or log in." That is the whole pattern in one sentence: content free, `Duplicate` gated, persistent encouragement in between.

Strava is the counter-example that teaches the limit. Its support docs say a logged-out visitor opening a "Followers"-only activity **is redirected to a sign-in / create-account page**, and — the detail most people miss — an activity set to "Everyone" on a profile set to "Followers" *still* shows the logged-out wall. So Strava's open-content behaviour is conditional on *two* independent privacy switches both being open. Confidence `med` (undated support pages, read via search summary).

A notable 2025–26 datapoint on how badly link-sharing friction converts: Strava banned outbound links, got a public backlash across cycling press, and **reversed it**. Share-link friction is a reputational risk, not just a funnel one.

> **Mechanic to copy:** we already do this correctly (public/unlisted content renders for anonymous viewers; `fork` is gated). Our failure mode is the opposite of Strava's — not too much gating, but **too many simultaneous asks** (§4.1).

### 2.2 Behance / Goodreads / Discourse: contextual beats generic, sticky beats modal

I could not find Behance or Goodreads product material. The nearest *mechanistic* evidence I found is a Discourse Meta thread on lurker conversion, where the team targeted **only logged-out visitors** with a Join CTA and reported that a CTA **tailored to the specific topic the visitor landed on** "resonates with the visitor's intent, as opposed to just a general 'Join the Community!'". One participant claimed roughly an order-of-magnitude improvement over the default CTA — **an anecdotal forum claim, not a controlled result; confidence `low`, cited for the mechanism only.**

> **Mechanic to copy:** personalise the anonymous-viewer CTA with the *thing they are looking at*. Our CTA currently says "Like this team? Duplicate it to your account" — generic. The share row already has `creatorName`, `placement`, `record`, `tournamentName`, and species, and `ViewCount` is already fetched. "Duplicate Mohsin's 7-2 Worlds team" is the Discourse/Strava pattern; "Like this team?" is the generic one they beat.

### 2.3 Spotify / Strava: the share *card* is the product, and it is cut per destination

Spotify's newsroom describes **destination-specific** artefacts, not one card: a WhatsApp Status share becomes a visual card with title, cover art and an "Open on Spotify" link; a Facebook Story gets a tappable visual card; Threads gets a drafted post with cover art plus link; Instagram Stories gets an audio snippet plus a music sticker. One non-official guide gives the familiar numbers (1080×1920 Stories, 1080×1080 square) — confidence `low` on that specific source, but the *principle* (one artefact per destination, not one artefact for all) is vendor-documented.

On link-preview geometry the search results were consistent enough to act on: **1200×630 (~1.91:1) is the common safe default for X and Discord**; X's `summary_large_image` is variously documented at 1.91:1 and 2:1, X **downgrades to the small `summary` card below 300×157**, and **off-ratio images are centre-cropped, so keep key content central.** Confidence `med` (secondary sources; Discord had exactly one source and no official doc).

> **This is the finding that cashes out immediately for us.** Our `og:image` is **1200×400 = 3:1** (`OG_IMAGE_SIZE` in `src/lib/sharing/og-image.ts:25`, `isWide` branch in `team-graphic-image.tsx:111`). That is outside the documented range for every major destination, so on X it is centre-cropped toward 2:1 — **we lose roughly a third of the card's width**, i.e. the outer sprites and whichever edge carries the branding bar. See §4.3.

### 2.4 Web Share API: files are the unused half

Level 2 added file sharing via the `files` member of `ShareData`, and `navigator.canShare()` is the feature test you must call before passing files. Safari's history is rocky — file sharing unsupported on iOS 14.x, working from iOS 15 per developer-forum reports, with intermittent "Save to Photos" bugs reported as late as iOS 16. I could not confirm whether Instagram Stories accepts a `navigator.share` image on current iOS Safari; **that needs a real-device check before anyone builds on it.** Confidence `med` for `canShare`+files generally, `low` for Instagram specifically. (I could not read `web.dev`'s or MDN's canonical page — both DNS-blocked — so treat the API details as search-summary grade.)

> **Mechanic to copy:** `TeamCardCTA` currently does `fetch` → `blob` → synthesise an `<a download>` and click it. On mobile that is the *worst* ending: iOS Safari drops the PNG into Files/Downloads with no onward path, and the user must leave the browser, open Photos/Files, find it, then open Instagram. Spotify's and Strava's equivalent is a share sheet. `navigator.canShare({files:[png]})` → `navigator.share({files, title, text, url})` turns a dead-end download into one tap to Stories/Discord/iMessage. Keep the download as the desktop/fallback path.

### 2.5 PWA install prompting: the one piece of genuinely authoritative guidance I got

web.dev's install-promotion guidance (via search summary) is unusually direct and maps straight onto a bug we have:

- "Only show the promotion after the `beforeinstallprompt` event has fired."
- **"Keep promotions outside of the flow of your user journeys."**
- "New users to your site may not be ready to install your PWA. Therefore, it's best to wait until you have strong interest signals" — repeat visits, a sign-in, a completed conversion.
- `prompt()` can be called **only once** per deferred event.
- Chrome/Edge on iOS can never fire the event, so iOS needs manual Add-to-Home-Screen copy.

Our `InstallPrompt.tsx` satisfies the first and last points and violates the middle two in the worst possible place. See §4.2.

---

## 3. Our share→view flow, as a recipient actually experiences it

Traced read-only. The path for *a first-time anonymous visitor who taps a `/s/<id>` link in Discord on a phone*:

1. **Unfurl in Discord/X.** `generateMetadata` in `src/app/s/[id]/page.tsx` builds a genuinely good title/description cascade (placement → tournament → species core → fallback; description leads with the placement/record hook, bullet-separates the six species, names the author, ~220-char budget). `og:image` is a static Blob URL **if a card exists**, else `images: []` — deliberately empty so Next doesn't fall back to the site-wide `src/app/opengraph-image.tsx`, and `twitter.card` correctly degrades `summary_large_image` → `summary`. oEmbed discovery is advertised for public shares only. This is strong work; the two problems are the card's aspect ratio (§4.3) and the first-paste race (§4.4).
2. **`/s/<id>` server response.** `loadShare` is a `react.cache` shared between `generateMetadata` and the page, so the pair of Neon queries runs once rather than four round-trips. `ShareHero` (`hero.tsx`) renders real markup in the first byte: `<h1>`, a `placement · record · tournament · by creator` byline, a regulation pill, the six species with HOME sprites and names, the creator's summary, and **one** CTA ("Open the full report", `min-h-[44px]`). Privacy is handled properly — `buildShareHeroProps` returns `null` for anything not `is_public = TRUE`, and the paste goes through `redactPasteFields` first.
3. **Hydration → hard handoff.** `ShareRedirectClient` fires `router.replace("/?s=<id>")`. The hero is **thrown away** and the homepage route (`src/app/page.tsx` → `HomePageServer` → `HomePageClient`, 1354 lines) takes over behind a `Suspense` fallback of `"Loading team builder..."`. `useShareUrl.ts:321` then does `history.replaceState(null, "", "/s/{id}")`, so the address bar is cleaned back to the canonical share URL — **good, and it closes the "recipient re-shares the wrong URL" hole**.
4. **The report.** Slide-based: `SlideNavControls` (553 lines, pinned bottom tab bar, `autoHide={false}` with a good comment explaining why hover-to-reveal was unusable on touch), `useSwipeNavigation` (55px threshold, 30px `EDGE_GUARD` to avoid fighting the OS back-gesture, disabled in standalone PWA, interactive-element exclusion list, deliberate double-tap to advance). `PokemonDetailSlide` → `pokemon-detail/` panels. This is a well-built mobile reading surface and I have no complaint about it.
5. **The asks.** Below the slides, for `isSharedView && !isOwner`: `SharedReportActions` (creator link, `ViewCount`, a **Fork** button), `CommentSection`, **`TeamCardCTA`** ("Download card", accent button), and — on `isLast` — **`EndOfReportCta`** ("Sign up free", accent button). Simultaneously, fixed at `z-30`, **`ShareViewCTA`** ("Duplicate", accent button). And at `z-[60]/z-[61]` with a full-screen scrim, **`InstallPrompt`** may fire at any moment.

---

## 4. Gaps, ranked

### 4.1 Four competing primary CTAs on one mobile screen — and the two conversion asks use different verbs

On the last slide a signed-out mobile recipient can simultaneously see:

| CTA | Component | Styling | Ask |
|---|---|---|---|
| **Duplicate** | `ShareViewCTA.tsx` (fixed, `z-30`) | `bg-accent` + `shadow-accent/30` | sign in, then fork |
| **Sign up free** | `EndOfReportCta` (`SharedReportSocial.tsx:160`) | `bg-accent` + `shadow-accent/30` | sign up |
| **Download card** | `TeamCardCTA.tsx` | `bg-accent` + `shadow-accent/30` | no account |
| **Fork** | `SharedReportActions` (`SharedReportSocial.tsx`) | bordered secondary | sign in, then fork |
| plus **Build your own** text link (`ShareViewCTA`, mobile-only) and the navbar **Build Your Own** | | | |

Three identically-styled accent buttons is a direct breach of our own standard in `CLAUDE.md` → `.claude/skills/ui-ux-pro-max/SKILL.md`: **"one primary CTA per screen."** Worse, `ShareViewCTA` and `SharedReportActions` offer the *same* action under two names ("Duplicate" / "Fork") within one viewport, and `ShareViewCTA` ("Duplicate") and `EndOfReportCta` ("Sign up free") ask for the same outcome with two different verbs and two different mental models. Each component is individually well-built; nobody ever looked at them together. This is classic independent-shipping drift, and the reference apps are unanimous against it — Strava, Pinterest and Behance each run exactly **one** persistent nudge.

Concrete fix: make `ShareViewCTA` the single persistent primary, with personalised copy (§2.2 — pull in `creatorName`/`placement`/`viewCount`, all already available in `HomePageClient`). Demote `EndOfReportCta` to a quiet inline link *or* suppress `ShareViewCTA` once `isLast && !endOfReportCtaDismissed` so only one accent button is ever on screen. Demote `TeamCardCTA`'s button to secondary styling (it is not the conversion ask — it's the free micro-commitment, and §2.4 says it should become a share, not a download). Drop the duplicate `Fork` button from `SharedReportActions` for non-owners, since `ShareViewCTA` already owns that action.

Files a fix touches: `src/components/ui/ShareViewCTA.tsx`, `src/components/home/SharedReportSocial.tsx`, `src/components/report/TeamCardCTA.tsx`, `src/components/home/HomePageClient.tsx` (lines ~1089–1125 and ~1282), `src/components/ui/__tests__/ShareViewCTA.test.tsx`.

`TICKET: Share view: collapse four competing CTAs into one personalised primary ask | priority: High | confidence: high`

### 4.2 The PWA install sheet ambushes anonymous recipients and covers the signup CTA

`src/components/ui/InstallPrompt.tsx` mounts globally from `DeferredLayoutExtras.tsx`, which is in the root layout. It has **no notion of which page it is on**. Its gates are a 60-second dwell **AND** 200px of scroll (whichever lands last), with a 14-day dismissal cooldown.

A recipient reading someone else's shared team report trips both gates trivially — a six-Pokémon slide report takes well over 60s and 200px to read. They then get a **full-screen `bg-black/30 backdrop-blur` scrim at `z-[60]` plus a modal bottom sheet at `z-[61]`**, asking a first-time visitor who has no account and no reason to care to *install our app*. `ShareViewCTA` lives at `z-30`, so **the install sheet physically covers the one thing we actually want them to tap.**

This is precisely web.dev's "keep promotions outside of the flow of your user journeys" and "wait until you have strong interest signals from the user" (§2.5). A first-ever visit to someone else's content is the weakest interest signal in the product. It is also the shape Google's intrusive-interstitial guidance warns about — the 2016/17 guidance exempted login dialogs on non-indexable content, but `/s/[id]` public shares *are* indexable and sitemapped, so a scrim-backed sheet over that content is the penalised pattern rather than the exempt one. Confidence `med`: the ranking effect was described by Google as "softer", reported impact was minimal, and I could not read Google's current doc (DNS-blocked), so treat the SEO angle as secondary to the plain conversion argument.

Two further defects in the same file:
- It calls **`localStorage.getItem`/`setItem` directly** (`DISMISS_KEY = "vgc-install-dismissed"`), bypassing `src/lib/utils/safe-storage.ts`. `CLAUDE.md` is explicit: *"Use for all localStorage access."* The key **already exists** as `STORAGE_KEYS.installDismissed` (`safe-storage.ts:31`) — so there is a declared key that the owning component doesn't use. An unguarded `localStorage` read also throws in a private window / blocked-site-data, and that throw is inside the mount effect.
- iOS Safari gets `promptReady = true` unconditionally, so iOS users see the manual Add-to-Home-Screen sheet with a scrim even though there is nothing to install — on a stranger's shared report.

Fix: suppress `InstallPrompt` entirely while `isSharedView && !isOwner` (or simply while the path is `/s/` or the URL carries `?s=`), require a stronger signal (second session, or signed-in, or a *completed own report*), drop the blocking scrim in favour of a dismissible non-modal bar, and route the dismissal through `writeStorage(STORAGE_KEYS.installDismissed, …)`.

Files: `src/components/ui/InstallPrompt.tsx`, `src/components/ui/DeferredLayoutExtras.tsx`, `src/lib/utils/safe-storage.ts` (read-only use of the existing key), likely a new `src/components/ui/__tests__/InstallPrompt.test.tsx`.

`TICKET: Suppress PWA install sheet on shared-report views and gate it behind a real engagement signal | priority: High | confidence: high`

### 4.3 The og:image is 3:1 — every destination centre-crops a third of it away

`OG_IMAGE_SIZE = { width: 1200, height: 400 }` (`src/lib/sharing/og-image.ts:25`), rendered by the `isWide` branch at `src/lib/sharing/team-graphic-image.tsx:111`. That ratio is declared to unfurlers via `openGraph.images` and `twitter.images` in `src/app/s/[id]/page.tsx`.

Per §2.3, the documented safe default for X and Discord is **1200×630 (~1.91:1)**, X's `summary_large_image` is documented at 1.91:1–2:1, and **off-ratio images are centre-cropped**. A 3:1 card cropped toward 2:1 loses roughly the outer sixth on each side. On a card whose content is "six sprites in a row plus a branded bottom bar", the cropped-away thirds are **the first and sixth Pokémon and part of the branding** — i.e. exactly the identity payload §2.3 says the card exists to deliver, and the watermark that makes the share free distribution.

This is the cheapest high-value change in this report: it is one constant plus the layout constants in the `isWide` branch, and it needs **no new infrastructure** — the Blob pipeline, the fingerprint (`ogCardFingerprint`), the `?v=` cache-bust and the backfill all already work. Note the fingerprint hashes only the *data* fields, not the renderer version, so a geometry change will **not** invalidate existing cards; the 90-day `OG_TTL_SECONDS` expiry will eventually re-render them, but a deliberate one-off cache purge (or adding a renderer-version constant into `ogCardFingerprint`'s input) is the honest way to roll it out. Flag that to Wave 2 — it is the easy thing to get wrong.

Confidence on the geometry is `med` (secondary sources only; Discord had a single unofficial source). Worth one real paste into Discord + X before merging.

Files: `src/lib/sharing/og-image.ts` (`OG_IMAGE_SIZE`, and `ogCardFingerprint` if a renderer-version bump is wanted), `src/lib/sharing/team-graphic-image.tsx` (the `isWide` branch, ~lines 106–112 and its `isWide ?` typography sizes), `src/lib/sharing/__tests__/og-image.test.ts`, `src/app/s/[id]/__tests__/metadata.test.ts`.

`TICKET: Re-cut the share og:image from 3:1 to 1.91:1 so X and Discord stop cropping the team | priority: High | confidence: med`

### 4.4 The first paste into Discord races the card render — and Discord caches the miss

`schedulePublishShareOgImage` wraps `publishShareOgImage` in Next's `after()`, so the card renders **after the response is sent** (`src/app/api/share/route.ts:576` on create, `:426` on update, `src/app/api/user/reports/[shareId]/route.ts:108` on a visibility change).

The actual creator flow is: tap Share → `POST /api/share` → `ShareModal` opens with the link → copy → paste into Discord. That paste can easily happen within a second or two of the response, while the Blob render is still in flight. And `publishShareOgImage` **early-returns for a report that is neither public nor unlisted** — so for a report created private and flipped to unlisted afterwards, the clock on the card only starts at the `PATCH`, which is often *after* the modal is already open and the link already copied.

If the unfurler wins that race it caches a **text-only embed**, and Discord/X embed caches persist for hours. The single highest-value unfurl we will ever serve for a given report — the creator's own first paste into their team's Discord — is the one most likely to miss. The `scheduleOgImageBackfill` in `generateMetadata` repairs the *next* visitor's experience, not the one that mattered.

Fix (preferred, low-risk): warm the card from the client before the share affordances go live. `ShareModal` already renders a `TeamCardExport compact` preview at the top of the sheet; have it instead `await` a small `GET /api/share/[id]/og-warm` that calls `publishShareOgImage` synchronously and returns the Blob URL, then **display the real Blob card** — which both wins the race and shows the creator exactly what their unfurl will look like, Spotify-style, before they paste. Copy/native-share stay enabled throughout; only the preview swaps in.

Fix (alternative, riskier): `await` the render inside `generateMetadata` when `ogCard` is missing, bounded to ~2s. The file's own comment records that *serving* the image on demand timed out unfurlers — awaiting a Blob upload is not the same thing, but it still puts render latency on the unfurler's clock, so I'd take the client-warm option first.

Files: `src/lib/sharing/og-image.ts` (export a synchronous warm path), a new `src/app/api/share/[id]/og-warm/route.ts`, `src/components/ui/ShareModal.tsx` (preview + warm call), `src/app/api/share/route.ts` (unchanged `after()` kept as the backstop), tests beside each.

`TICKET: Warm the share og:image before the creator can paste the link, and preview the real card in the share sheet | priority: High | confidence: med`

### 4.5 "Download card" is a dead end on mobile — it should open the share sheet

`src/components/report/TeamCardCTA.tsx` fetches the 1080×1920 PNG, makes an object URL, synthesises an `<a download>` and clicks it. On iOS Safari that lands in Files with no onward path; the user must leave the browser to do anything with it. Every reference app ends this flow in a share sheet instead (§2.3, §2.4).

Fix: feature-test with `navigator.canShare({ files: [file] })`; on success call `navigator.share({ files, title, text, url })` with the share URL in `url` so the artefact carries its own link back; keep the current download as the fallback and the desktop path. Also: the failure path is a bare `alert("Couldn't generate the team card…")` — `alert` is not an acceptable error surface under our UI standards and should be an inline message. Needs a real-device check that the destination apps accept the PNG (§2.4, confidence `low` on Instagram specifically).

While in this file, `ShareModal.handleNativeShare` passes only `{ title, url }` (`ShareModal.tsx:308`). Adding `text` — the species line plus placement/record, both already computed there as `achievementHeadline` — makes the message self-describing in destinations that don't unfurl (SMS, plain-text pastes). One-line change, and `navigator.canShare` should be adopted there too since `canNativeShare` currently only tests `"share" in navigator`.

Files: `src/components/report/TeamCardCTA.tsx`, `src/components/ui/ShareModal.tsx` (lines ~109–115 and ~303–313), new test beside `TeamCardCTA`.

`TICKET: Share the team card through the native share sheet instead of downloading it, and add share text | priority: Medium | confidence: med`

### 4.6 No QR path in the share flow, although `qrcode` is already in use elsewhere

`qrcode` is a dependency and is already lazily imported in `src/components/ui/OTSSheetModal.tsx:254` and `src/components/report/TeamOverview.tsx:402`. `ShareModal.tsx` has no QR affordance at all.

VGC is unusual among our reference apps in having a **genuine in-person distribution moment**: a player at a regional showing a teammate their team report across a table, where typing a URL is the friction and AirDrop/Discord is not always available. Pinterest shipped Pincodes and Pinterest documents **QR-code login on web**; Pokémon's own ecosystem trains players on QR/rental codes. This is the one mechanic where we can plausibly beat the reference apps rather than copy them, and the implementation is a lazy import of a module we already ship plus a disclosure in a sheet we already have — and we already surface rental codes prominently in the same modal (`ShareModal.tsx` ~line 442), so the in-person framing is established.

Scope it tightly: a "Show at tournament" disclosure inside `ShareModal` that renders the `/s/<id>` URL as a QR at a size readable across a table, with the species line underneath. Not a new screen.

Files: `src/components/ui/ShareModal.tsx`, possibly a small `src/components/ui/ShareQrCode.tsx` modelled on the existing lazy-import pattern in `OTSSheetModal.tsx`.

`TICKET: Add a "Show at tournament" QR code to the share sheet | priority: Medium | confidence: med`

### 4.7 The anonymous viewer has no free micro-commitment

Still exactly one action available to a signed-out recipient that creates any investment, and it is the gated one (duplicate/fork). Behance's documented pattern is to allow a free "Appreciate" and gate only attribution/follow; Pinterest allows a phantom board before the account; Figma lets you view and inspect freely and gates only `Duplicate`.

The cheapest honest version for us: let an anonymous viewer **save a report locally** ("Keep this for later") via `safe-storage.ts` + `STORAGE_KEY_BUILDERS`, show it in a "Saved" strip, and offer to migrate those saves into the account at sign-up. That is a real micro-commitment with no DB cost — relevant because `CLAUDE.md` warns Neon is on the 512MB free tier and `share_versions` snapshots already burned 447MB once, so **this must not become a DB write.** Keep it browser-local, and keep every read/write inside `safe-storage`'s try/catch contract.

I rate this Medium and `low` confidence on impact specifically because **I cannot see the funnel** (§0). If PostHog is readable in a later run, check `onAnonymousIntent` (`ShareViewCTA.tsx`) → sign-in → fork completion before anyone builds this; if anonymous→duplicate intent is already converting well, this is wasted work.

Files: `src/components/ui/ShareViewCTA.tsx`, `src/lib/utils/safe-storage.ts` (new key in `STORAGE_KEYS`/`STORAGE_KEY_BUILDERS`), `src/components/home/HomePageClient.tsx`, tests beside.

`TICKET: Give anonymous share viewers a local "save for later" micro-commitment that migrates on sign-up | priority: Medium | confidence: low`

### 4.8 The hero's sprites are a raw `<img>` with no fallback chain — in the only above-the-fold server-rendered element a recipient sees

`src/app/s/[id]/hero.tsx` renders each species as a bare `<img src="https://play.pokemonshowdown.com/sprites/home/${resolveSlug(name)}.png">` with an `eslint-disable` for `@next/next/no-img-element`. `CLAUDE.md` is explicit: *"`FallbackSprite` (own file, so it never loads `useTheme`) is the theme-independent sprite with the URL fallback chain… Use one of these, not a local `<img>` fallback copy."*

A single missing HOME sprite — a new Reg M-C form, an unusual Mega slug — renders a broken-image glyph in the **first and most important impression** of the share flow, with no dex/gen5 fallback. `FallbackSprite` exists precisely to walk that chain. The tension is real and should be stated in the ticket: `hero.tsx` is a server component chosen specifically so the content lands in the first byte, and `FallbackSprite` is `"use client"`, so adopting it adds a hydration island to a component whose entire purpose is to need none. Either accept that small island for six sprites, or keep the raw `<img>` and document the deliberate deviation in the file's comment block so the next audit doesn't re-file it. Both are defensible; silently diverging from `CLAUDE.md` is not.

Files: `src/app/s/[id]/hero.tsx`, `src/components/report/FallbackSprite.tsx` (read-only), `src/app/s/[id]/__tests__/share-hero.test.tsx`.

`TICKET: Give the /s/[id] hero sprites a fallback chain or document the deliberate raw-img deviation | priority: Low | confidence: high`

### 4.9 The hero is rendered and then thrown away

`ShareHero` paints real content in the first byte, then `ShareRedirectClient` hydrates and `router.replace("/?s=<id>")` discards it for the 1354-line `HomePageClient` behind a `"Loading team builder..."` Suspense fallback. The recipient's sequence on a cold mobile connection is **content → fallback text → report**: a content flash, which is a worse perceived-performance shape than skeleton → content, and it undoes some of what VGC-318 bought.

I am flagging this rather than recommending a rewrite. Making `/s/[id]` render the report directly instead of bouncing through the homepage route is a large architectural change (the whole report renderer, its edit/fork/collaboration state and `useShareUrl`'s URL reconciliation all assume the homepage route), it is squarely **C3/perf territory rather than UX**, and the cheap half of the win is already banked. The cheap mitigation worth considering on its own: make the `Suspense` fallback in `HomePageServer.tsx` **visually continuous with the hero** (same skeleton shape as `src/app/s/[id]/loading.tsx`, which already deliberately echoes the hero layout) instead of the words "Loading team builder…", which is both wrong for a recipient — they are not building a team — and a visual discontinuity.

Files: `src/components/home/HomePageServer.tsx` (the `Suspense` fallback), `src/app/s/[id]/loading.tsx` (reference shape), `src/app/s/[id]/redirect.tsx`.

`TICKET: Replace the "Loading team builder" fallback on shared-report handoff with a hero-matching skeleton | priority: Low | confidence: med`

---

## 5. What is genuinely good and should not be touched

Flagging these so Wave 2 doesn't "improve" them:

- **`generateMetadata` in `src/app/s/[id]/page.tsx`** — the title/description cascade, the ~220-char budget, `images: []` as a load-bearing guard against the site-wide OG fallback, the `summary_large_image`→`summary` degradation, oEmbed advertised for public rows only, `?key=` forcing noindex, private rows leaking nothing into `<head>`, and the `react.cache` that collapses 4 Neon round-trips to 2. Change only `OG_IMAGE_SIZE`'s consequences here, nothing else.
- **Privacy layering** — `buildShareHeroProps` re-checking `is_public` independently, and `redactPasteFields` applied *before* species extraction. Do not "simplify" either.
- **`useSwipeNavigation`** — the 30px `EDGE_GUARD`, the standalone-PWA exception, the interactive-element exclusion list and the callback-ref rationale are all correct and well-documented.
- **`SlideNavControls` `autoHide={false}`** — the comment explains that hover-to-reveal was unusable on touch. Leave it pinned.
- **The Blob-based OG pipeline** — fingerprint, `?v=` cache-bust, `cacheSetIfAbsent` render lock, deleting the Blob by constructed path when the Redis pointer is gone. The architecture is right; only the geometry and the timing are wrong.
- **44×44px targets** — spot-checked across `ShareViewCTA`, `EndOfReportCta`, `hero.tsx`, `ShareModal` and they are consistently honoured (`min-w-[44px] min-h-[44px]` / `min-h-11`). No gap found.

---

## 6. Suggested order for Wave 2

1. **4.3** og:image 3:1 → 1.91:1 — smallest diff, highest reach, affects every share link already in the wild. Mind the fingerprint/cache-invalidation note.
2. **4.2** PWA install sheet off the shared-report view — removes an active blocker sitting on top of our only conversion CTA, and fixes a `CLAUDE.md` `safe-storage` breach in the same file.
3. **4.1** CTA consolidation — needs a design decision, so give it `ui-checklist-reviewer` time; it is the one item where "ship it fast" is the wrong instinct.
4. **4.4** card warm-up, **4.5** native file share, **4.6** QR.
5. **4.7** micro-commitment — only after someone can read the funnel.
6. **4.8**, **4.9** — small, or deliberately deferred.

## 7. Blockers for this run

- **WebFetch cannot resolve any external host** (`web.dev`, MDN, `developers.google.com`, `communityhub.strava.com` → `getaddrinfo ENOTFOUND`). WebSearch worked. All external evidence here is search-summary grade; the canonical Web Share, PWA-install and Google-interstitial docs could not be read first-hand. If a later run has those domains allowed, re-verify §2.3 (og geometry), §2.4 (Web Share files on iOS) and §2.5 before building on them.
- **No PostHog** → no funnel, no route popularity, no event volumes. §4.7's priority in particular is unverifiable from here, and nothing in this report should be cited as a measured conversion figure.
- Reference-app conversion *mechanics* are documented in vendor help centres; reference-app conversion *rates* are not public. Nobody should expect numbers from a follow-up either.

---

## Sources

- [How do your profile and activities appear when logged out? — Strava Community Hub](https://communityhub.strava.com/insider-journal-9/how-do-your-profile-and-activities-appear-when-logged-out-1525)
- [Activity Privacy Controls — Strava Support](https://support.strava.com/hc/en-us/articles/360034758331-Activity-Privacy-Controls)
- [Strava restores old URL links after backlash — road.cc](https://road.cc/content/news/strava-restores-old-url-links-after-backlash-314943)
- [Strava backtracks on links ban — BikeRadar](https://www.bikeradar.com/news/strava-backtracks-on-links-ban)
- [Sharing a prototype without requiring sign-in — Figma Forum](https://forum.figma.com/ask-the-community-7/sharing-a-prototype-without-having-user-required-to-sign-in-to-figma-4274/index2.html)
- [Figma Community files / duplicating — Figma Help Center](https://help.figma.com/hc/en-us/articles/360038510873)
- ["Duplicate" as an action for design system files — Figma Forum](https://forum.figma.com/archive-21/remove-or-replace-duplicate-as-an-action-for-design-system-files-in-figma-community-10799)
- [Trying to hyper-target our lurkers and incentivize sign-ups — Discourse Meta](https://meta.discourse.org/t/trying-to-hyper-target-our-lurkers-and-incentivize-sign-ups-and-run-a-js-on-login/70074)
- [Social sharing — Spotify Newsroom](https://newsroom.spotify.com/tag/social-sharing/)
- [Share from Spotify — Spotify Support](https://support.spotify.com/tv/article/share-from-spotify/)
- [Web Share API — W3C](https://www.w3.org/TR/web-share/)
- [Intent to Implement: Web Share Level 2 — blink-dev](https://groups.google.com/a/chromium.org/d/msg/blink-dev/AiKgWvv3cq0/xAsjfSfMDQAJ)
- [Integrate with the OS sharing UI with the Web Share API — web.dev](https://web.dev/articles/web-share) *(not readable this run — DNS-blocked)*
- [Patterns for promoting PWA installation — web.dev](https://web.dev/articles/promote-install)
- [Installation prompt — web.dev Learn PWA](https://web.dev/learn/pwa/installation-prompt)
- [Avoid intrusive interstitials and dialogs — Google Search Central](https://developers.google.com/search/docs/appearance/avoid-intrusive-interstitials) *(not readable this run — DNS-blocked)*
- [Interstitials and dialogs guide — Search Engine Land](https://searchengineland.com/guide/interstitials-and-dialogs)
- [Intrusive Interstitials: Guidelines To Avoiding Google's Penalty — Smashing Magazine](https://www.smashingmagazine.com/2017/05/intrusive-interstitials-guidelines-avoid-google-penalty/)
- [OG Image Size in 2026: 1200×630 + Every Platform's Dimensions — Screenhance](https://screenhance.com/blog/og-image-size-guide)
- [Twitter/X Card Dimensions 2026 — Screenhance](https://screenhance.com/blog/twitter-card-dimensions-2026)
- [Twitter Cards and X sharing — The SEO Framework KB](https://kb.theseoframework.com/kb/twitter-cards-and-x-sharing/)
- [Open Graph image sizes and dimensions: the complete 2026 guide — DEV](https://dev.to/grabbit/open-graph-image-sizes-and-dimensions-the-complete-2026-guide-1k16)
- [Link your social media (QR code login on web) — Pinterest Help](https://help.pinterest.com/en-gb/article/link-your-social-media)
