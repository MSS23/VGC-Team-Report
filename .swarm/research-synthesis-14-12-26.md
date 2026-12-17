# Research synthesis — swarm run 14 Dec 2026

13 Wave 1 agents, all returned. Full reports under `.swarm/*-14-12-26.md`.
Container egress is blocked for every external host (confirms open ticket
**VGC-255**), so all web research ran through the WebSearch/WebFetch tooling
rather than direct fetches; `github.com` was the only host that resolved, which
is why R1's PokePaste findings are unusually solid — it read the actual source.
PostHog credentials are absent (**VGC-220**, third run blocked by it), so nothing
below is inferred from analytics and no numbers were invented.

## Top 5 highest-leverage opportunities

1. **The homepage ships no content at all.** `.next/server/app/index.html` holds
   **91 visible characters, 0 `<h1>`, 0 `<h2>`** — just "Loading team builder…".
   Every static slot sits inside the Suspense boundary. R7 notes this is the
   **third** attempt at the problem: an earlier `HomePageServer` refactor was
   believed to have fixed it and did not. This is the page engines and AI
   crawlers fetch for every brand and category query, and our exact-name query
   returns none of our URLs. **Orchestrator verified the measurement directly
   and dispatched a fix this run**, with a prerender assertion so a fourth
   regression becomes a test failure.
2. **`motion` costs 261.8 KB gz across 7 route groups, and one line removes a
   seventh of it.** C3 measured chunk `1mxaa4b3t089_.js` at 114.6 KB raw /
   **37.4 KB gz**, loaded by 7 route groups. Converting the single `motion.a` at
   `explore/ReportCard.tsx:147` to CSS drops `motion` from `/dashboard`
   entirely (318.8 → 281.4 KB gz). `optimizePackageImports` is already enabled
   and does not help. This is open ticket **VGC-393**, now confirmed to the byte.
3. **We are the richest share object on the market and the only unreadable one.**
   R1 read PokePaste's source: it ships a keyless, `Access-Control-Allow-Origin: *`
   JSON API, and that — not Showdown integration — is why an ecosystem of MCP
   servers, Python libraries and browser extensions grew around it. Our `cors.ts`
   pins our own origin and `robots.txt` disallows `/api/`. Exposing
   `/s/[id]/raw` and `/s/[id]/json` would make us integrable.
4. **`html2canvas-pro` is deployed twice, for 43.6 KB gz of pure waste.** C3 found
   two async chunks each holding a full copy. The `getHtml2Canvas()` singleton
   dedupes only at runtime and its docstring still says "webpack chunk" —
   Turbopack no longer honours it. Cause is two dynamic roots in
   `HomePageClient` (lines 69 and 506). Entirely new finding.
5. **Three duplicate Pokémon-type colour maps put 13 of 18 type badges below
   AA.** R8 measured **1.32–3.15:1**. `src/lib/utils/type-colors.ts` was fixed and
   guard-tested, but `src/components/champions/type-colors.ts` and
   `InlinePokemonEditor.tsx` bypass it. The canonical map exists; the copies are
   the bug. Worst single value is `text-white/70` at `ChampionsContent.tsx:260`
   (**1.32:1**).

## Top 5 quick-win defects

1. **Raw `localStorage` in mount effects with no try/catch — a real crash path.**
   Found independently by C2 and C5. `PasteInput.tsx:132`, `WhatsNewModal.tsx:63`,
   `SwipeHint.tsx:17`, `session-id.ts:5`, `i18n/index.ts:53`. Blocked storage
   throws `SecurityError`, the effect throws, and the **landing page's paste box
   does not render**. 12 other hooks guard correctly and `safe-storage.ts` already
   exists. Folded into **VGC-395**, whose scope was 38 call sites across 15 files,
   not the 10 the ticket claimed.
2. **`focus:outline-none` at 67 sites, 62 of them replaced with alpha rings
   measuring 1.32–2.99:1 against a 3:1 requirement** (R8). Two replace the
   outline with nothing at all; the landing-page textarea has only a 2.32:1
   border recolour.
3. **`SpeedTierChart` hardcodes a dark-tuned palette**, giving 1.63–2.89:1 in
   light mode across 9 literals; the TIE badge is 1.85:1 (R8).
4. **`pokepaste.ts:23` launders a `res.json()` `any` into a declared
   `paste: string`** (C2). Four call sites feed it to `parseShowdownTeam`, so a
   malformed upstream response reaches `.split` of undefined. Its own sibling
   `createPokePaste:48` already does the `typeof` check.
5. **Three public per-share GETs set no `Cache-Control`** despite firing on every
   shared-report view, and **11 queries in 9 list routes `SELECT data`** (the whole
   JSONB blob) to build a 5-field summary — C3 names this the main Neon
   free-tier egress cost. `reportSummaryFields` already exists for exactly this.

## Board corrections — tickets that were wrong, not just unfinished

This is the most valuable output of the run. Six open tickets do not match the code:

| Ticket | Verdict |
|---|---|
| **VGC-362** | **Invalid.** `shares.species` was deliberately dropped under VGC-218 as pure write amplification; `db.ts:16-18` documents the absence; the share INSERT never writes it. Implementing it would have re-added the cost. Confirmed independently by C1, C3 and A3. |
| **VGC-354** | **Stale.** `next` is 16.4.6, out of the advisory range and gone from `npm audit`; the affected routes are Node runtime now. |
| **VGC-379 item 1** | **Mis-scoped.** The cited `collaborations/route.ts:72` is a `request.json()` call, not an access check, and that route's pending-invite query must *not* use `hasEditorAccess` or every pending invite disappears. |
| **VGC-365 item 2** | **Stale.** `<HowToSchema>` *is* rendered at `faq:142`; `git log -S` dates it to `637989f` (26 Oct), before the audit that filed it. |
| **VGC-400 item 2** | **Stale.** `@pkmn/dex` has been in `devDependencies` since `b49e0c6`; the ticket misread the line. |
| **VGC-397** | **Accurate but over-rated.** A global `nosniff` in `next.config.ts` already covers `/api/*`, confirmed in the routes manifest. |

Also: `.swarm/new-tickets-23-11-26/09-species-column.md` rests on the same false
premise as VGC-362 and should not be acted on.

## Blockers for Wave 2 (and for the next run)

- **Egress (VGC-255, P1).** No external host resolves. R3 lost Reddit entirely
  (Reddit blocks the crawler; mirrors are dead), so community sentiment is
  snippet-level only. R6 could not measure keyword volume and refused to invent
  figures. Mobile measurement and any prod verification are impossible from here.
- **PostHog (VGC-220, P3).** Third consecutive run without analytics.
- **82 tickets parked In Review** behind two unmerged nightly PRs (#99, #102).
  **VGC-401 item 1 is literally blocked on #99**, which already contains the
  byte-identical fix. This is **VGC-265** coming true, and it is now the board's
  main bottleneck — not a shortage of work.
- **Reg M-D went live 2 Dec** and the validator models only M-A/B/C, so a legal
  M-D team (Mega Heatran, Mega Tatsugiri) fails legality checks. Flagged by R1,
  R3, R6 and R7 independently. **Held per CLAUDE.md** — needs Manraj's decision.
  Published copy was corrected this run so we stop *advertising* M-C as current.

## High-conflict-risk recommendations

Files that audits want changed AND that appear in `.swarm/main-changed-files.md`:
`src/components/explore/ReportCard.tsx`, `src/app/HomePageClient.tsx`,
`src/components/input/PasteInput.tsx`, `src/hooks/useShareUrl.ts`,
`src/lib/sharing/url-codec.schemas.ts`, `src/lib/db.ts`,
`src/app/api/webhooks/posthog/route.ts`, `src/app/api/share/route.ts`,
`.github/workflows/ci.yml`. 280 of the repo's paths changed on `main` in the last
30 days, so `conflict_risk: true` is the norm here rather than a red flag — but
the three bundle wins (C3 1–3) all land in hot files and should go in one focused
run rather than piecemeal.
