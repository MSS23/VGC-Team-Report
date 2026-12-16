# Board reconciliation — 07-12-26

The swarm does **not** change these tickets' status: Done is the human's signal. This is a
worksheet so the reconciliation can be done in a few minutes instead of ticket by ticket.

**77 tickets sit In Review.** They break into three groups.

## Group 1 — shipped on `main`, safe to close (25 tickets)

A commit on `origin/main` names each of these by identifier, so the code is merged and live
(or at least merged and awaiting a Vercel promote). These are the bulk-close candidates.

| Ticket | Pri | Title |
|---|---|---|
| VGC-243 | P1 | Speed-Tiers not adapting to "Mega" selection (e.g., Floette's speed stats kept the same) |
| VGC-253 | P1 | [INFRA] creator_profiles has no user_id column — creator identity is keyed on display na |
| VGC-256 | P2 | Perf: lazy-load zod out of the client bundle (223.9 kB raw / 50.4 kB gzip) |
| VGC-261 | P3 | TypeScript: enable 4 strict flags that are already clean (0 errors each) |
| VGC-262 | P2 | [SEO] Standalone EV to SP converter page — documented community confusion, no competitor |
| VGC-266 | P1 | [SEO] llms.txt teaches AI crawlers the wrong SP definition (says 1 SP = 1 EV) |
| VGC-273 | P3 | [Chore] Grouped cleanup: reverted sitemap lastModified, non-blocking CI lint with 35 err |
| VGC-274 | P3 | [Security] Decide on CORS Allow-Credentials, and add replay protection to the Linear web |
| VGC-288 | P1 | [Security] Account deletion leaves the user's rows behind — GDPR + Neon storage |
| VGC-291 | P2 | Carry the stat unit explicitly (statForm: 'ev' / 'sp') on ParsedPokemon |
| VGC-292 | P2 | Three components compute Champions stats with the EV formula (Dragapult 182 vs 213 Speed |
| VGC-293 | P3 | Compare page shows the base-form ability for Mega Evolutions |
| VGC-294 | P3 | Parser drops Tera Type: Stellar |
| VGC-295 | P3 | Explore keyset pagination can skip or duplicate rows at same-millisecond boundaries |
| VGC-296 | P3 | Three measured bundle wins (~154 KB gz total) |
| VGC-298 | P3 | Hidden structured data still on /faq, and llms-full.txt carries the same staleness |
| VGC-300 | P2 | Security: clear 4 high-severity production-reachable npm advisories (axios, sharp, undic |
| VGC-315 | P1 | [A11y] Dark mode primary CTA fails WCAG AA — bg-accent/text-white at 1.40–1.89:1 across  |
| VGC-316 | P1 | [A11y] globals.css declares no @custom-variant dark — 132 Tailwind dark: utilities desyn |
| VGC-317 | P2 | [SEO] Homepage and navbar server-render nothing, while the homepage emits FAQPage JSON-L |
| VGC-318 | P2 | [SEO] /s/[id] is a client-redirect shell — ~5,000 sitemapped share URLs have no crawlabl |
| VGC-343 | P1 | A malformed #data= share link white-screens the report (calcs:[null]) |
| VGC-347 | P3 | Delete the dead-code batch (~558 LOC, mostly orphaned i18n keys) once #91/#92 land |
| VGC-350 | P3 | The hardcoded-secret guard test does not cover VAPID_PRIVATE_KEY |
| VGC-361 | P3 | Coverage charts and the comment section are English-only in all 6 non-English locales |

*Caveat: evidence is "a merged commit names this ticket". That is strong but not proof the
whole ticket was satisfied — skim any you care about before closing.*

## Group 2 — DONE BUT UNMERGED, sitting in draft PR #99 (12 tickets) ⚠️

**This is the single biggest thing on the board.** Draft PR #99
(`swarm-nightly-2026-11-30` → `main`) has **17 commits** of finished, gate-passed work that
has been open for 7 days. These 12 tickets are implemented *in that branch only* —
nothing is on `main`. Until it merges they are neither shipped nor available, and every later
swarm run has to route around the 56 source files it touches.

| Ticket | Pri | Title |
|---|---|---|
| VGC-344 | P2 | Type colours are duplicated in two more places, both failing contrast |
| VGC-345 | P3 | Collaborators get a redacted fork of a report they can already see in full |
| VGC-346 | P2 | /blog and /explore/spreads have no sitewide link — sitemap-only until #91 merges |
| VGC-349 | P2 | SEO: 4 over-budget titles, a stale /tools/ev-to-sp, and FAQ markup on a page without the |
| VGC-353 | P3 | SpeedTierChart has no test harness — the Trick Room badge fix shipped untested |
| VGC-355 | P2 | Clerk webhook answers a permanent misconfiguration with a retryable 500 — forever retry  |
| VGC-357 | P3 | Clerk webhook logs a registered user's email address |
| VGC-358 | P2 | Promote applyPrivateFieldRedaction to one call site — three share-data readers, the thir |
| VGC-374 | P2 | A soft-deleted report still showed its collaborator list, and user search confirmed whet |
| VGC-375 | P3 | Signed Discord interactions could be replayed forever, and the session id travelled in U |
| VGC-376 | P2 | A stored "null" blanked a report on reopen; PostHog webhook body was untyped `any` |
| VGC-377 | P4 | discord-webhook tests were not hermetic — green in CI, red anywhere DISCORD_BUILDS_WEBHO |

Four of them (VGC-374, 375, 376, 377) are matched by commit *subject* rather than identifier —
their commits are the `fix:`-prefixed ones on that branch.

**Recommended action: review and merge PR #99 before tonight's PR.** Then these 12 move
to Done with the rest.

## Group 3 — In Review with no commit anywhere (40 tickets)

No commit on `main` or on the 30-11 branch references these. They are a mix of: older feature
epics that were probably moved to In Review by hand without code (VGC-38/40/41/43/50 look like
this), user-reported issues awaiting triage, and findings from runs whose branches were never
pushed or were deleted. **These most likely do not belong In Review at all** and are the
reason the column is misleading.

Suggested triage: anything that is really an epic or an idea goes back to Backlog; anything
genuinely fixed gets closed; the rest get a real status.

| Ticket | Pri | Title |
|---|---|---|
| VGC-38 | P2 | Inline damage calculator in reports |
| VGC-40 | P2 | Import tournament results from Limitless VGC |
| VGC-41 | P1 | Full Pokemon Champions format support |
| VGC-43 | P2 | 6v6 threat analysis and coverage matrix |
| VGC-48 | P3 | Real-time collaborative team building |
| VGC-50 | P2 | EV spread builder with survival and speed benchmarks |
| VGC-64 | P1 | Google Search Console setup + sitemap optimization |
| VGC-129 | P3 | Retention: Browser push notifications via service worker |
| VGC-158 | P3 | Decompose PokemonDetailSlide — 962-line component into focused sub-components |
| VGC-162 | P3 | Root page.tsx Server Component refactor — reduce client JS by ~200KB |
| VGC-181 | P2 | Update Indianapolis Regionals top-cut table with real post-event data |
| VGC-187 | P3 | PWA: capture real screenshots for /public/screenshots/ to activate Chrome enhanced insta |
| VGC-200 | P2 | Dashboard notifications preferences: persist to DB instead of localStorage |
| VGC-207 | P2 | Anonymous quick-share: paste-to-URL without login |
| VGC-219 | P3 | Remaining a11y findings: h1 on no-name shared reports, Export Theme modal focus trap, sl |
| VGC-224 | P3 | Decide Cypress: install missing types + re-include in tsconfig, or delete the cypress/ t |
| VGC-225 | P2 | PokePaste URL import — paste-to-report migration path |
| VGC-228 | P3 | Server-render /s/[id] without app shell — TikTok-style "content is the welcome" |
| VGC-242 | P1 | The Manage Access for Collaboration seemed buggy with several "visual flashes" |
| VGC-245 | P1 | The information in the Modes' section seems not to be saving |
| VGC-246 | P2 | Enforce true private reports + visibility-toggle hardening |
| VGC-247 | P2 | Update PostHog SDKs (clear Critical outdated-version alerts) |
| VGC-251 | P1 | Champions Paste Not Working |
| VGC-254 | P1 | [Privacy] Privacy policy does not disclose Microsoft Clarity session recording |
| VGC-257 | P2 | Perf: dex-subset.json (330.3 kB) is eagerly bundled into the homepage |
| VGC-258 | P2 | [SEO] /champions index grid still built from Reg M-A megas — the 14 new M-B pages aren't |
| VGC-259 | P2 | [a11y] Report viewer renders no <h1> on any slide except the first |
| VGC-260 | P3 | Bug: version-diff emits pokemon:<index> but parses it as a species name |
| VGC-264 | P1 | [Security] Three API routes still parse x-forwarded-for left-most, bypassing the hardene |
| VGC-267 | P2 | [Bug] keepalive:true on ALL draft saves — 64 KiB browser cap can silently break autosave |
| VGC-268 | P2 | [Perf] motion eager on 7 routes (37.8 kB gz) and move-names eager on / (45.8 kB gz) |
| VGC-269 | P2 | [Tooling] No bundle-size visibility since Next 16 + Turbopack dropped the First Load JS  |
| VGC-270 | P3 | [a11y] Edit-mode slide 0 renders no h1 (TeamOverview gates both headings on isReadOnly) |
| VGC-271 | P2 | [Perf] Lazy-load the dex-subset fallback (VGC-257 follow-up: chunk is smaller but still  |
| VGC-272 | P2 | [SEO] robots.txt per-bot groups don't inherit Disallow /api/, and /compare is noindex ye |
| VGC-275 | P1 | [SEO] /s/[id] serves a client redirect, not the report — ~5,000 sitemapped share URLs ar |
| VGC-297 | P3 | Accessibility backlog: remaining WCAG findings + a light-mode contrast design call |
| VGC-299 | P4 | Two smaller findings: webhook catch-all hides crashes, detect-archetype mixed-scale fall |
| VGC-302 | P2 | Explore: shares.created_at has no index, so sort=newest Seq Scans every public share |
| VGC-303 | P3 | Bundle wins 1 and 3 from VGC-296: /compare lazy-load (70.3 KB gz) + gate MOVE_NAMES (46. |

## Why this keeps happening

Tickets VGC-265 and VGC-342 already describe this exact failure mode, and both are still open.
The loop is: the swarm implements, moves to In Review, opens a draft PR, and nothing merges — so
the next run sees stale state, re-audits the same code, and files more tickets. The board grew to
87 Backlog / 77 In Review this way. The fix is not more swarm runs; it is merging PR #99 and
clearing Group 1.
