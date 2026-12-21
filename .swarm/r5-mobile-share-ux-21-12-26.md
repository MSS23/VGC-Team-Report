# R5 — Mobile share→view UX research (21 Dec 2026)

**Agent:** R5 (UX Researcher), overnight swarm
**Scope:** How Strava / Pinterest / Behance / Figma Community convert a *recipient* of a shared link into a user, measured against our actual `/s/[id]` flow.
**Method:** `WebSearch` for external patterns (egress blocked for curl/WebFetch); direct source reading for our flow.

> **PostHog was unavailable this run** (credentials absent in the container). There is **no funnel, drop-off, or route-popularity data** behind anything below. Every statement about *our* flow is read off the source; every statement about *conversion impact* is a hypothesis, not a measurement. Nothing here is inferred from analytics.

---

## 1. Pattern catalogue

Seven patterns recur across apps that convert link recipients. Evidence quality varies a lot and is flagged per pattern — the specific products are tight-lipped about numbers, so several of these are mechanism-only.

### P1 — Server-rendered content before any auth or JS decision
The shared object itself is the landing page. Strava renders a reduced but real activity page to logged-out visitors (map, distance, time) rather than a gate; Behance and Figma Community file pages render the artefact to anonymous visitors. The recipient sees the thing they were promised in the chat message before anything asks them for anything.
*For:* trust and bounce. A recipient arriving from Discord/WhatsApp has zero relationship with the brand; an empty screen reads as broken, not as loading.
*Evidence:* Strava's own community hub confirms logged-out visitors get a stripped-down activity page gated on the owner's privacy settings. Mechanism, no numbers. `[unverified]` for the conversion claim.

### P2 — "Related/next" rail on the shared-object page
This is the single best-evidenced pattern found. Pinterest's growth team treated the Pin page — a landing page for inbound clicks from other sites, one of their highest-trafficked pages — as a conversion problem because *it converted worse than their other landing pages*. The winning variant put a swipeable carousel of Related Pins at the top, then shrank the main Pin to the same size as the related ones and gave the related grid more real estate. Reported outcome: Pin page conversions doubled and SEO traffic rose.
*For:* turning a single-object visit into a session. One object is a curiosity; a grid of objects is a product.
*Caveat that matters to us:* the same account records that they ran an SEO experiment alongside the conversion experiment, it showed a **10% traffic drop**, and they did not ship immediately. Their stated rule is that a conversion experiment on a page with meaningful search traffic must be paired with an SEO experiment. Our `/s/[id]` pages are in `src/app/sitemap.ts` (line 80) and are explicitly SEO-critical, so this caveat transfers directly.
*Evidence:* the detailed version is a third-party repost of a Pinterest Engineering post, not the original. The "doubled" figure is `[unverified]`; the mechanism and the SEO-pairing rule are well attested across Pinterest's own SEO-experiments posts.

### P3 — Zero-auth value action first, account action second
Pinterest's reimagined logged-out experience added *Save* and *Follow* to logged-out landing pages — actions that normally require an account — and these were later credited with ~5% signup growth. The pattern is: let the recipient do the useful thing, then convert on the attempt to keep it.
*For:* the recipient's actual job. They came to look at a thing, not to join a service.
*Evidence:* secondhand (a growth-design newsletter summarising a case study). `[unverified]`.
*Contrast:* Figma Community goes the other way — **Duplicate hard-requires an account** and lands the copy in your drafts. A community feature request asks for view-only open "so you can poke around or just copy the parts you need", which suggests the gate is felt as friction even in a product where it works. Figma can afford the hard gate because the artefact is unusable outside Figma; a VGC team paste is *usable outside our app*, so the Figma model is the wrong one for us.

### P4 — Gradual / lazy registration
Defer the account ask until the user must register to progress. Luke Wroblewski's Twitter case reported a 29% signup lift from a redesigned, staged sign-up. Widely repeated, primary source not verified — treat the number as `[unverified]`. The IxDF guidance that sign-in should happen *in place* (modal/overlay) rather than by redirect to a separate page is better-founded and is what we already do via Clerk `mode="modal"`.
*Counter-evidence worth respecting:* Buffer reported that adding social proof to its signup page **lost**. "Add social proof" is not a safe default.

### P5 — Intent preservation across the auth boundary
The recipient's click ("duplicate this") must survive sign-up and complete itself on return. Strava's documented approach to the adjacent problem is deferred deep linking — the link's context is kept through install so the user lands where they intended. Branch's Strava case study reports a click-to-install lift of up to 75% from Facebook Ads and higher app engagement when email clicks routed into the app rather than mobile web.
*Evidence:* vendor-published, so the numbers are `[unverified]`. The mechanism — never make the user re-form an intent they already expressed — is the part to copy.

### P6 — Native share sheet as the primary re-share action on mobile
Recipients who become sharers are the growth loop. On mobile the OS sheet beats a copy-link row because it removes the "copy, switch app, find thread, paste" sequence. We already implement this correctly.

### P7 — Rich link preview as the first impression
The unfurl in the Discord/WhatsApp thread is the real top of funnel; the page is step two. Strava's community reports a bug class of *missing share images on shared activity links*, which indicates how much attention mature products pay here. Our OG card pipeline is good (see §2) — the gap is consistency with what the landing page then delivers.

---

## 2. Our current flow, as it exists in the code

A recipient taps `pokemonvgcteamreport.com/s/ab12cd34` from a Discord thread on a phone.

**Step 0 — the unfurl.** Discord/X hit `generateMetadata` in `src/app/s/[id]/page.tsx` (lines 41–202). Title is composed with a sensible priority (tournament+placement → tournament → species core), description falls back to an auto-composed ~220-char line, and `og:image` points at a **pre-rendered static Blob URL** (`getShareOgCard`, line 152) rather than a live render — a deliberate fix for unfurl timeouts, documented at lines 141–150. The card is written at save time by `schedulePublishShareOgImage` from `src/app/api/share/route.ts:9`, and `publishShareOgImage` (`src/lib/sharing/og-image.ts:124`) covers **unlisted as well as public** rows. oEmbed discovery is advertised for public shares only (lines 178–189). Private rows leak nothing — `generateMetadata` returns a bare title + noindex at line 68.
*This step is in good shape.* One residual race: the card render runs in `after()`, so a creator who copies the link and pastes it within a second or two of saving could get a text-only unfurl on first paste. `[unverified]` — no instrumentation.

**Step 1 — the HTML.** `SharePage` (line 204) calls the request-scoped `loadShare` (line 24, `react.cache`, shared with `generateMetadata` so the Neon pair runs once), emits JSON-LD, and renders `<ShareHero>` from `src/app/s/[id]/hero.tsx`. The hero is real server markup — heading, placement/record/creator byline, regulation badge, six sprites with species names, truncated team summary, and one no-JS CTA link to `/?s=<id>`. It is privacy-correct: `buildShareHeroProps` re-checks visibility itself (`hero.tsx:76`) and passes the paste through `applyPrivateFieldRedaction` before extracting species.

**The first fork in the road.** `buildShareHeroProps` returns `null` unless `row.is_public === true` (`hero.tsx:76`). **An unlisted report therefore server-renders no content at all.** The recipient of an unlisted link gets `redirect.tsx` with `silent={false}` — a centred spinner and "Loading shared team..." — and nothing else.

**Step 2 — the redirect hop.** `ShareRedirectClient` (`src/app/s/[id]/redirect.tsx:23`) runs `router.replace("/?s=<id>")` on hydration. This is a client navigation to the **home route**, which mounts `HomePageClient` (1383 lines) and tears down the hero markup.

**Step 3 — the second fetch.** `useShareUrl` (`src/hooks/useShareUrl.ts:214`) reads `?s=`, fires `fetch('/api/share/<id>')`, and at line 321 runs `history.replaceState(null, "", "/s/<id>")` to put the pretty URL back. The abort timeout is **15 seconds**, with the comment at line 243 that "5s was too aggressive for Neon cold start + edge miss on slow networks" — i.e. the team already knows this path is slow on mobile. `detectPathnameShareId` (line 50) exists purely to keep the view alive after that URL rewrite.

So the data is fetched twice (server `loadShare`, then client `/api/share/[id]`), and the visual sequence for a **public** share is: `loading.tsx` skeleton → hero with the real team → home bundle mounts, hero disappears → client fetch (up to 15s) → interactive report. For an **unlisted** share it is: skeleton → spinner → spinner → report.

**Step 4 — what the recipient can do.** Report state lands in `HomePageClient`; `isSharedView && !isEditingUnlocked` is the viewer path. They get:
- The slide deck via `TeamReport`. `useSlideSystem.ts:44–66` composes the keys: `overview`, `common-modes`, one slide **per Pokémon** (6), `speed-tiers`, `offensive-coverage`, `defensive-coverage`, one per matchup plan, `matchup-sheet` — **≈12 slides minimum**, navigated by swipe on mobile.
- A fixed bottom CTA bar, `src/components/ui/ShareViewCTA.tsx`, mounted at `HomePageClient.tsx:1312`. Copy: *"Like this team? Duplicate it to your account."* One primary button (Duplicate), a mobile-only "Build your own" text link, a dismiss that persists per-share-id via `STORAGE_KEY_BUILDERS.shareCtaDismissed`.
- A social block (`HomePageClient.tsx:1111`): `SharedReportActions` (creator link, view count, Fork button for public non-owners — `SharedReportSocial.tsx:110`), `CommentSection`, `TeamCardCTA`, and `EndOfReportCta`.
- `DoubleTapLikeOverlay` (line 1305) for the like gesture.
- Viewer "Share" in the navbar (`Navbar.tsx:545`) opening `ShareModal`, whose mobile layout correctly puts **native share first and full-width** (`ShareModal.tsx:478–489`, gated on `canNativeShare` set at line 114), then Discord/X/Reddit/copy rows.

**Step 5 — the conversion attempt.** Signed-out Duplicate wraps the button in Clerk `SignInButton mode="modal"` and fires `onAnonymousIntent` → `posthog.capture("share_view_duplicate_anonymous")`. `handleForkReport` (`HomePageClient.tsx:759`) early-returns for signed-out users with the comment, verbatim: *"After sign-in the user can click Fork again."* `src/components/report/CopyShowdownButton.tsx` (no auth needed) and `TeamCardCTA` (no auth needed) exist but neither is in the persistent CTA bar.

---

## 3. Gap analysis (ranked)

**G1 — Unlisted shares server-render nothing. `src/app/s/[id]/hero.tsx:76`**
The `is_public === true` gate was written for a privacy reason that applies to *crawlers*, and it is correct that unlisted content must not be indexed — but it is enforced by withholding **HTML from the human recipient**, when `robots: { index: false, follow: false }` (already set at `page.tsx:137–139`) is the mechanism that actually handles crawlers. Unlisted is the "send this to my teammate" visibility — the dominant 1:1 mobile share case — and it is the case that gets a bare spinner for up to 15s on a cold Neon connection. Worse, it is *inconsistent with the unfurl*: `publishShareOgImage` renders the card for unlisted rows, so the Discord preview shows the team, and the tap then shows a spinner. Severity: highest, because it is a one-line gate guarding the worst experience in the flow.

**G2 — The hero is thrown away two frames after it paints. `src/app/s/[id]/redirect.tsx:23`, `src/hooks/useShareUrl.ts:321`**
VGC-318 spent server work to put real content in the first byte, then `router.replace("/?s=<id>")` unmounts it to boot the home bundle, which rewrites the URL back to `/s/<id>`. The recipient sees content → nothing → content, the data is fetched twice, and `silent={true}` means no spinner covers the gap. This is a content-flash on the exact screen where a stranger decides whether the site works.

**G3 — Duplicate intent dies at the sign-in boundary. `src/components/home/HomePageClient.tsx:759–783`, `src/components/ui/ShareViewCTA.tsx:84–92`**
The code comment is explicit that the user must click Fork again after signing in. A recipient who completes a Clerk sign-up — the single highest-cost action in the funnel — returns to the report with their stated intent discarded and no acknowledgement. This is P5 inverted. It is also the cheapest fix of the top three.

**G4 — No "next thing" anywhere on the share view. `src/components/home/HomePageClient.tsx:1111–1146`**
Grep finds no related-teams, more-from-this-creator, or similar-core rail on the shared report. Every exit from `/s/[id]` is `href="/"` with a full page load that discards the team (`ShareViewCTA.tsx:51`, `Navbar.tsx:580`, `Navbar.tsx:604`, `SharedReportSocial.tsx:182`). This is precisely the Pin-page problem Pinterest found converted worse than their other landing pages, and the data layer to fix it already exists: `src/app/api/explore/route.ts` accepts `species`, `regulation`, `sort` and `limit` (lines 26–37), and `src/components/explore/ReportCard.tsx` already renders the card with sprites, placement, creator and counts.

**G5 — The persistent mobile ask is an account ask, not a value action. `src/components/ui/ShareViewCTA.tsx:36–40`**
"Duplicate it to your account" is the only primary CTA a mobile recipient sees for the whole visit. The highest-value no-auth action for a VGC recipient — *copy this paste into Showdown* — is implemented (`src/components/report/CopyShowdownButton.tsx`) but is not in the bar; so is the no-auth team-card download (`src/components/report/TeamCardCTA.tsx`), which sits in the social block below ~12 slides of deck. Per P3, the sequence should be: let them take the paste, then convert on "keep this / change it".

**G6 — The strongest CTA is gated behind ~12 mobile swipes. `src/components/home/HomePageClient.tsx:1143`**
`EndOfReportCta` renders only on `isLast && !isOwner`. The slide list in `useSlideSystem.ts:46–57` is overview + common-modes + 6 species + 3 chart slides + N matchup plans + matchup-sheet. Gating the best-worded CTA in the app ("You've reached the end!" → *Sign up free*) on reaching slide 12+ by swipe means most mobile recipients never see it. The *reasoning* in the comment (fire after the value has been consumed) is sound; the *proxy* for consumption is too strict. Note this one is genuinely unmeasurable without PostHog — do not assume the direction of the fix without instrumenting it.

**G7 — Fixed-bottom element stacking on a first-visit mobile share. `src/components/ui/ShareViewCTA.tsx:32`, `src/components/ui/DeferredLayoutExtras.tsx:34`**
`ShareViewCTA` pins itself at `bottom-[calc(3.5rem+env(safe-area-inset-bottom))]` above the 3.5rem bottom nav. A first-time recipient from Discord also gets `CookieBanner`, and potentially `ConnectivityStatus` and `InstallPrompt`, all mounted globally from `src/app/layout.tsx:139`. The CTA's offset is hard-coded against the bottom nav only. `[unverified]` — this needs a 390px visual check, which I could not run (no browser in this container).

**G8 — `InstallPrompt` is the wrong ask for a recipient. `src/components/ui/InstallPrompt.tsx:29–60`**
Its engagement gates (60s dwell **and** 200px scroll) are well designed for an owner, but on a share view the recipient's first conversion ask should be about the team, not about installing a PWA for a product they have not yet decided to use. Low severity; it is at least gated and dismissal-cooled for 14 days.

**G9 — No sender attribution.** The page says who *built* the team (`creatorName`), never who *sent* it. Pure upside, no evidence, low priority. `[unverified]`.

---

## 4. Recommendations

Each is self-contained and sized for a Linear Backlog ticket. Confidence reflects both the external evidence and how much of the claim rests on reading our code versus guessing at behaviour.

### R1 — Server-render the hero for unlisted shares (keep noindex)
Change the gate in `buildShareHeroProps` from `row.is_public !== true` to "public **or** unlisted", leaving `applyPrivateFieldRedaction` and the private-row exclusion exactly as they are. `generateMetadata` already emits `robots: { index: false, follow: false }` for every non-public row (`page.tsx:137–139`), which is the correct and sufficient crawler control; withholding HTML from the human is doing privacy work that the robots meta already does. Private rows keep rendering nothing. Add a test beside the existing `src/app/s/[id]/__tests__/share-hero.test.tsx` asserting: unlisted → hero renders, private → still null, redaction still applied.
**Effort:** S · **Confidence:** High (the privacy invariant is explicit in the code and unaffected) · **Files:** `src/app/s/[id]/hero.tsx`, `src/app/s/[id]/page.tsx`, `src/app/s/[id]/__tests__/share-hero.test.tsx`
**Watch:** `page.tsx:230` currently builds the hero inside a `visibleForLd` branch that already admits unlisted, so no change is needed there — verify, don't assume.

### R2 — Carry Duplicate intent through sign-in
Persist a pending-fork intent when a signed-out viewer taps Duplicate (a new `STORAGE_KEY_BUILDERS` entry in `src/lib/utils/safe-storage.ts`, keyed by share id, with a short TTL), and have `HomePageClient` complete the fork automatically once Clerk reports `isSignedIn` with a matching pending id — then clear the key. Replace the "user can click Fork again" early-return at `HomePageClient.tsx:762` with that resume path. Keep the `fork_attempted_signed_out` capture and add a `fork_resumed_after_signin` one so the step becomes measurable the moment PostHog is back. Guard against a resume firing on a *different* share than the one the intent was recorded for, and against double-firing on auth re-renders.
**Effort:** M · **Confidence:** High on the gap (the code comment states it), Medium on the size of the lift (P5's numbers are vendor-sourced) · **Files:** `src/components/home/HomePageClient.tsx`, `src/components/ui/ShareViewCTA.tsx`, `src/lib/utils/safe-storage.ts`

### R3 — Give the mobile CTA bar a zero-auth primary action
Add "Copy Showdown paste" to `ShareViewCTA` as a first-class action beside Duplicate, reusing `src/components/report/CopyShowdownButton.tsx` rather than a new clipboard copy, and surface the rental code the same way when `rentalCode` is present (the rental-code copy already exists in `TeamOverview.tsx:417` and `ShareModal.tsx:292`). Keep **Duplicate as the single primary CTA** per our UI standards — the paste action is secondary styling, not a second primary. Then convert on the follow-up: after a successful paste copy, swap the bar's copy to "Want to change the spreads? Duplicate it."
**Effort:** S–M · **Confidence:** Medium-High (P3's mechanism is sound and the VGC-specific logic is strong — a paste is usable outside our app, unlike a Figma file; the 5% figure behind P3 is `[unverified]`) · **Files:** `src/components/ui/ShareViewCTA.tsx`, `src/components/report/CopyShowdownButton.tsx`, `src/components/home/HomePageClient.tsx`
**Also:** run `ui-checklist-reviewer` — this touches a fixed bottom bar with 44px targets and the one-primary-CTA rule.

### R4 — "More teams like this" rail on the share view
Add a `RelatedTeams` component to the social block in `HomePageClient.tsx:1111`, fed by the existing `/api/explore` with `species=<1–2 from this team>&regulation=<this tag>&limit=6`, rendering `src/components/explore/ReportCard.tsx`. Exclude the current share id and fall back to "recent in this regulation" when species matching returns nothing. This is the one recommendation with real external evidence behind it (P2).
**Two conditions, both non-negotiable:**
1. **Do not** adopt Pinterest's "shrink the main object" step. Their own SEO experiment on that change showed a **10% traffic drop**, our `/s/[id]` pages are sitemapped (`src/app/sitemap.ts:80`) and SEO-critical, and the hero is deliberately the first paint. Add the rail *below* the report; leave the hero alone.
2. Load it lazily, below the fold. `/api/explore` is a cached Neon query, but Neon is on the 512MB free tier and this would add a query to the most-visited share route — do not make it part of the initial render.
**Effort:** M · **Confidence:** Medium-High on direction, Medium on magnitude (the "doubled" number is a third-party repost, `[unverified]`) · **Files:** new `src/components/report/RelatedTeams.tsx`, `src/components/home/HomePageClient.tsx`, reuses `src/app/api/explore/route.ts` and `src/components/explore/ReportCard.tsx`

### R5 — Loosen the `isLast` gate on `EndOfReportCta`, and instrument it
Replace `isLast` at `HomePageClient.tsx:1143` with a consumption proxy that a mobile recipient can actually reach — e.g. *N distinct slides viewed* (the slide system already tracks `visibleIndices` and `physicalSlide`) or last-slide-reached, whichever comes first. Keep the dismiss behaviour. **Ship this behind an event, not a guess:** add captures for CTA-shown and CTA-clicked so the threshold can be tuned against data when PostHog returns. The existing comment's logic — don't ask before the value has landed — is right; only the proxy is wrong.
**Effort:** S · **Confidence:** Medium (the gap is certain from the slide list; the right threshold is unknowable without analytics, and P4's counter-evidence shows conversion changes can lose) · **Files:** `src/components/home/HomePageClient.tsx`, `src/components/home/SharedReportSocial.tsx`, `src/hooks/useSlideSystem.ts`

### R6 — Collapse the hero→redirect hop
Make `/s/[id]` render the report in place instead of bouncing through `/?s=<id>`. The full version is large: `HomePageClient` is 1383 lines coupled to `useSearchParams`, and `useShareUrl`'s pathname fallback (`useShareUrl.ts:50`) and URL-rewrite (line 321) exist to paper over exactly this hop. A smaller first step with most of the benefit: have `/s/[id]` pass the already-loaded share row to the client as initial state so step 3's `fetch('/api/share/<id>')` is skipped on first paint and the hero is replaced by content rather than by a gap. Respect the privacy gate — the server must hand down the *redacted* viewable data, i.e. the `applyPrivateFieldRedaction` output, never the raw row.
**Effort:** L · **Confidence:** Medium (the gap is certain; the refactor surface is wide and touches the collaboration/conflict baseline logic in `useShareUrl`, which is subtle and well-commented for good reasons) · **Files:** `src/app/s/[id]/page.tsx`, `src/app/s/[id]/redirect.tsx`, `src/hooks/useShareUrl.ts`, `src/components/home/HomePageClient.tsx`
**Sequencing:** do R1 first. R1 delivers most of the perceived-speed win for a fraction of the risk, and makes R6 easier to judge.

### Not recommended
- **Any kind of signup wall or content gate on `/s/[id]`.** It would contradict P1/P3, break the unfurl→content promise, and damage the SEO value of sitemapped share pages.
- **Adding social proof to the signup prompt** on the strength of P4's lift numbers. Buffer reported that exact change losing; our view count already provides proof passively via `ViewCount`.
- **Shrinking the hero** to make room for the related rail (see R4, condition 1).

---

## 5. Sources

External (all via `WebSearch`; direct fetches are blocked in this container, so these are search-result snippets rather than full-page reads — a caveat that applies to every figure below):

- [Pinterest Engineering — Lessons in growth and increasing signups](https://medium.com/@Pinterest_Engineering/lessons-in-growth-and-increasing-signups-d6e7d8fef479) — Pin-page conversion work. Primary source; the detailed carousel/SEO account surfaced via a third-party repost ([juejin.cn](https://juejin.cn/post/6844903430721372168)), so the "doubled conversions" and "10% traffic drop" figures are `[unverified]`.
- [Pinterest Engineering — Demystifying SEO with experiments](https://medium.com/pinterest-engineering/demystifying-seo-with-experiments-a183b325cf4c) — the rule that layout changes, heading changes, new signup modals and JS-rendered content must be SEO-tested.
- [Growth Designers — Creating a growth vision (Nov/Dec 2021)](https://growth-designers.beehiiv.com/p/creating-a-growth-vision-growth-design-monthly) — Pinterest's logged-out Save/Follow credited with ~5% signup growth. Secondhand, `[unverified]`.
- [Strava Community Hub — How do your profile and activities appear when logged out?](https://communityhub.strava.com/insider-journal-9/how-do-your-profile-and-activities-appear-when-logged-out-1525) — logged-out activity pages render a stripped-down view.
- [Strava Community Hub — Shared activity link from app missing share image](https://communityhub.strava.com/developers-api-7/shared-activity-link-from-app-missing-share-image-1904) — link-preview failures as a tracked bug class.
- [Branch — Strava drives results with mobile-optimized linking](https://www.branch.io/resources/case-study/strava-drives-results-with-mobile-optimized-linking/) and [How Strava unifies in-app experiences with deep links](https://www.branch.io/resources/blog/how-strava-unifies-in-app-experiences-with-deep-links-mobile-user-acquisition-engagement/) — deferred deep linking, context preserved through install, up-to-75% click-to-install lift. Vendor-published, `[unverified]`.
- [Figma Help — Community licenses / duplicating Community files](https://help.figma.com/hc/en-us/articles/360038510873-Community-Licenses) and [Open Community files with 1 click (forum)](https://forum.figma.com/t/open-community-files-with-1-click/85303) — Duplicate requires an account; users request view-only browsing before duplicating.
- [Behance Help](https://help.behance.net/hc/en-us/articles/360034434453-Guide-Sign-In-Your-Adobe-ID) — signup runs through an Adobe ID; logged-out visitors re-enter passwords on protected projects. No logged-out-project-page or conversion material was findable.
- [Luke Wroblewski via Center Centre — Gradual Engagement Boosts Twitter Sign-Ups by 29%](https://articles.centercentre.com/?p=223) and [UI Patterns — Lazy Registration](https://ui-patterns.com/pattern/LazyRegistration) — gradual engagement. The 29% figure is widely repeated; primary source not verified, `[unverified]`.
- [IxDF — Use Sign-in Reminders to Support Extended Functionalities](https://ixdf.org/literature/article/use-sign-in-reminders-to-support-extended-functionalities) — prefer in-place sign-in over redirect.
- [DoWhatWorks — Buffer got a 17% conversion lift by fixing their signup flow](https://dowhatworks.substack.com/p/buffer-got-a-17-conversion-lift-by) — social proof on the signup page *lost*. Counter-evidence.
- [NN/g — Login Walls](https://www.nngroup.com/videos/login-walls/) and [Reciprocation: Why Login Walls Aren't Always "Better"](https://www.nngroup.com/videos/reciprocation-vs-reward/) — listed for completeness; search returned presenter bios only, so **no NN/g finding is relied on** anywhere above.

Searches that returned nothing usable, recorded so the next researcher does not repeat them: Strava shared-link signup conversion numbers; Behance logged-out project-page conversion; Figma Community logged-out signup funnel; "X people viewed" social-proof lift on mobile link recipients.

Internal (read directly, this repo at `/home/user/VGC-Team-Report`):

`src/app/s/[id]/page.tsx` · `src/app/s/[id]/hero.tsx` · `src/app/s/[id]/redirect.tsx` · `src/app/s/[id]/loading.tsx` · `src/app/s/[id]/__tests__/share-hero.test.tsx` · `src/hooks/useShareUrl.ts` · `src/hooks/share-path.ts` · `src/hooks/useSlideSystem.ts` · `src/components/home/HomePageClient.tsx` · `src/components/home/HomePageServer.tsx` · `src/components/home/SharedReportSocial.tsx` · `src/components/home/ReportNotices.tsx` · `src/components/ui/ShareViewCTA.tsx` · `src/components/ui/ShareModal.tsx` · `src/components/ui/InstallPrompt.tsx` · `src/components/ui/DeferredLayoutExtras.tsx` · `src/components/report/TeamCardCTA.tsx` · `src/components/report/CopyShowdownButton.tsx` · `src/components/explore/ReportCard.tsx` · `src/components/layout/Navbar.tsx` · `src/lib/sharing/og-image.ts` · `src/lib/sharing/og-sprite.ts` · `src/app/api/share/route.ts` · `src/app/api/share/[id]/route.ts` · `src/app/api/explore/route.ts` · `src/app/api/comments/[shareId]/route.ts` · `src/app/q/[id]/page.tsx` · `src/app/embed/[id]/page.tsx` · `src/app/sitemap.ts`

**Read-only run.** This file is the only thing written.
