# C1 · Dead-code scan — 2026-12-21

**Read-only.** No `src/` file was created, edited or deleted by this agent. The only file written is this report.

Tree: branch `swarm-nightly-2026-12-21`, HEAD `9667a5f` ("fix: preview Mega and battle forms across team report slides").
Sibling agents are editing concurrently — `git status` at hand-off shows 6 modified and 2 new `src/` files that
are not mine. Every line number below was read from the working tree during the scan and may have drifted; see §7.

**Method.** 930 export sites enumerated across `src/**` by AST-ish line scan, then each identifier grepped
word-boundary across `src/ cypress/ scripts/ docs/ public/ .github/` **with comments stripped** (the 14-12 scan
counted prose mentions as usage, which hid two findings — see §2). Separately: module-reachability graph over
every relative and `@/` import (including dynamic `import()` and `require`), App-Router entry-point exclusion,
per-route caller trace for all 59 `route.ts` + 23 `page.tsx`, `vercel.json` cron cross-check, `public/` asset
refs, `package.json` vs real imports, i18n key liveness and locale parity, `STORAGE_KEYS` liveness, a
`Props`/`Options` interface-field scan for declared-but-unconsumed props, and a full
`eslint --report-unused-disable-directives -f json` pass.

> **Headline: the dead-*export* seam is now completely empty — zero exports in the repo have no consumer at all,
> zero orphan modules, zero dead routes, zero unused dependencies, zero dead i18n keys, zero unreferenced
> `public/` assets. Six of the 14-12 findings have landed, including Trap A, which was resolved correctly rather
> than broken. What is left is three *documented* dead-plumbing chains (someone has written "deliberately left
> undestructured" comments on all three rather than deciding ship-or-remove), one genuinely orphaned test-only
> function, and one thing that is not dead code at all but was found by looking for it: the team-photo importer
> still builds its Champions species dictionary from the superseded M-C dex.**

---

## 1 · Previously reported, now resolved

Reconciles `.swarm/c1-dead-code-14-12-26.md`.

| 14-12 finding | Status now | Evidence |
|---|---|---|
| **Trap A · `removeOgImages` in `cleanup/route.ts`** (the dangerous one — eslint false positive that an agent could have "fixed" by deletion) | **RESOLVED CORRECTLY** ✅ | The local arrow function is gone, but **not** by deletion. It was refactored into `removeShareOgImages`, imported from `@/lib/sharing/og-image` at `src/app/api/cleanup/route.ts:5` and awaited **twice** — `:73` (trash purge) and `:99` (stale-anonymous purge), each feeding `ogImagesPurged`/`ogImagesFailed` into the response. The VGC-392 comment blocks at `:39-53` and `:94-96` survive. **VGC-392 behaviour is intact.** The eslint `no-unused-vars` warning is gone with it. |
| VGC-401 item 1 · delete `exportAsPdf` + `getJsPDF` | **DONE** | `src/lib/utils/export-report.ts` now holds only `exportAsImage` (`:77`) and a tombstone comment at `:90-93` recording the removal and why `jspdf` stays (`OTSSheetModal.tsx`). 0 refs repo-wide. |
| Finding 5 + 5b · species column | **DONE** | `src/lib/db/migrations/` now holds only `add-creator-profile-user-id.sql`, `add-unlisted-column.sql`, `drop-species-column.sql` — `add-species-column.sql` is deleted. `ensureTable()` in `src/lib/db.ts:16-19` documents the deliberate absence and says "Do not re-add it"; `src/lib/__tests__/ensure-table.test.ts` re-runs the audit. `share-flow.test.ts:170-172` now **asserts** `expect(columns).not.toContain("species")`. |
| Finding 6 · safe-storage bypass (4 holdouts) | **DONE** | `useWalkthrough.ts`, `session-id.ts`, `i18n/index.ts` and `ChunkErrorReloader.tsx` all migrated. The only raw accessors left in `src/` are two that **cannot** use the helper and are correct as-is — see §4. All 33 `STORAGE_KEYS`/`STORAGE_KEY_BUILDERS` entries have a live consumer; 0 dead keys. |
| 14-12 Finding 4 · `summarizeChangedFields` | **STILL OPEN** | Unchanged. See §2 item 1. |
| 14-12 Findings 1, 2, 3 · the three dead-plumbing chains | **STILL OPEN, now commented** | All three still present; each has acquired an explanatory comment instead of a fix. See §2 items 2–4. |
| 14-12 Finding 8 · unused eslint-disable | **STILL OPEN** | See §2 item 6. |
| Trap B · `chronological-cursor.ts` | **STILL KEEP** | `ChronologicalCursor` (`:27`) and `MetricCursor` (`:36`) still internal-only; VGC-295 still half-fixed. **Do not delete.** |
| Trap C · `_removed` in `normalize-report.ts:105` | **STILL KEEP** | Still the rest-omit idiom; still the only thing stripping `spreadNotes`. eslint still flags it. **Do not delete.** |

**i18n grew and stayed clean.** `en.ts` is now **280** keys (was 238 on 14-12). All 280 have a reference outside
the translation files; all six other locales (`es fr it ja ko zh`) are at exactly 280 with **0 missing and 0 extra**.
No new dead-key crop.

---

## 2 · Confirmed dead

High confidence, safe to delete. Nothing in this section is a framework entry point.

### 2.1 · `summarizeChangedFields` — `src/lib/utils/version-diff.ts:398` · **test-only · confidence: high**

~20 LOC. **0** own-file uses, **0** production refs. Its only consumer repo-wide is its own test
(`src/lib/utils/__tests__/version-diff.test.ts`, 7 occurrences). Orphaned by the 16-11 cleanup that removed the
`HomePageClient.tsx` import; still orphaned a month later. Self-contained — `FIELD_LABELS`, `parseSectionKey`
(`:83`), `sectionKeyLabel` (`:119`) and `sectionKeySlide` (`:148`) all stay, live via `getNavigableChanges`.

Deleting it also means dropping its `describe` block in the test and rewriting the two assertions that currently
reach it to call `sectionKeyLabel` directly. **This is the single genuinely-orphaned function in the repo.**
Files are `conflict_risk: false` (neither appears in this run's `git status`).

### 2.2 · Report-template chain — `src/lib/templates.ts` (62 LOC) + `pendingTemplateId` plumbing · **dead feature · confidence: high**

Re-verified end to end on this tree; the 14-12 diagnosis is exactly right and nothing has moved.

- `src/components/input/PasteInput.tsx:92-93` declares `selectedTemplate?: string` and `onTemplateSelect?: (id: string) => void`.
- `PasteInput.tsx:108` destructures only `{ sprites, steps, feedback, paste, onPasteChange, onAnalyze }` — **both template props are dropped on the floor**, and the string `template` appears nowhere else in the 'file (grep -i: 2 hits, both the declarations).
- `HomePageClient.tsx:796-797` dutifully passes `selectedTemplate={pendingTemplateId}` and `onTemplateSelect={setPendingTemplateId}`.
- `setPendingTemplateId` therefore has **no caller** — `useHomePage.ts:40` is its only other mention (the `useState`), so `pendingTemplateId` is permanently `"blank"`.
- The effect at `useHomePage.ts:618-630` consequently runs `getTemplate("blank")` → `tmpl.id === "blank"` → early return, on every single report, forever.

Net: 3 of the 4 `REPORT_TEMPLATES` (`quick`, `tournament`, `guide`) are unreachable, and
`defaults.hideMatchupSlides` / `defaults.hideSpeedTier` (`templates.ts:21,22,32,33,43,44,54,55`) have **no reader
anywhere in the repo** — only the declarations in `templates.ts:8-9` and the literal values.

`conflict_risk`: `templates.ts` **false**; `PasteInput.tsx`, `useHomePage.ts`, `HomePageClient.tsx` **false** on
this tree (none is in the current `git status`), which is better than 14-12.

### 2.3 · `hiddenSlides` option — `src/hooks/useSlideSystem.ts:13` · **dead parameter · confidence: high**

Declared in `SlideSystemOptions` at `:13` as `hiddenSlides: Set<string>` and **explicitly not destructured** —
`:34-35` now carries the comment *"hiddenSlides stays in SlideSystemOptions (visibility is read via isHidden) but
the raw Set is unused here, so it is left undestructured."* The hook reads visibility through the `isHidden`
predicate instead. Drop the field at `:13`, the comment at `:34-35`, and the argument at the `useHomePage.ts`
call site. `conflict_risk: false` for both files.

### 2.4 · The unused `eslint-disable` directive — `src/app/champions/[pokemon]/opengraph-image.tsx:110` · **confidence: high**

`// eslint-disable-next-line @next/next/no-img-element` guards the `<img>` at `:111`, but the rule does not fire
there (the 12 live `no-img-element` warnings in the repo are all in other files, listed in §4). Verified directly:
`eslint --report-unused-disable-directives` reports exactly **one** directive problem, and this is it:

```
[ERR] src/app/champions/[pokemon]/opengraph-image.tsx:110
      Unused eslint-disable directive (no problems were reported from '@next/next/no-img-element')
```

One line. It is the only thing standing between this repo and turning
`--report-unused-disable-directives` on permanently. `conflict_risk: false` on this tree.

---

## 3 · Test-only exports

Production code whose **only** consumer is a test. Ten found. **Only one of them (§2.1) should be deleted** —
the other nine are deliberate, and three of those are a trap a future run could fall into.

| Export | Site | Verdict |
|---|---|---|
| `summarizeChangedFields` | `src/lib/utils/version-diff.ts:398` | **DELETE** — see §2.1. Genuinely orphaned. |
| `getRegMAMegasWithSprites` | `src/lib/data/mega-pokemon.ts:1078` | **KEEP** — see §3.1. |
| `getRegMCMegasWithSprites` | `src/lib/data/mega-pokemon.ts:1083` | **KEEP** — see §3.1. |
| `getRegMCMegas` | `src/lib/data/mega-pokemon.ts:991` | **KEEP** — see §3.1. Internal-only; its sole caller is `getRegMCMegasWithSprites`, so the whole chain is test-reachable only. |
| `__resetFeaturedTeamsBatch` | `src/lib/data/featured-teams.ts:284` | **KEEP** — `__`-prefixed test seam, as the convention signals. |
| `__resetDatabaseUnavailableWarning` | `src/lib/db-availability.ts:39` | **KEEP** — same convention. |
| `clearOgSpriteMemo` | `src/lib/sharing/og-sprite.ts:126` | **KEEP** — docstring literally reads `/** Test hook: forget memoised sprites. */`. |
| `ogSpriteMemoBytes` | `src/lib/sharing/og-sprite.ts:133` | **KEEP** — `/** Test hook: total base64 chars currently memoised. */`. Memo-introspection seam for the `MEMO_MAX_BYTES` cap. |
| `renderHook` | `src/hooks/__tests__/render-hook.ts:14` | **NOT production code** — it is itself a test helper, used by 8 hook test files. |
| `redactEmail` | `src/lib/utils/redact.ts:44` | **IN FLIGHT — DO NOT TOUCH.** See §7. |

### 3.1 · The Champions regulation-ladder test seam — **KEEP, and here is why**

This is the most deletable-looking cluster in the repo and it must not be deleted.
`getRegMCMegas` → `getRegMCMegasWithSprites` → *tests only*, and `getRegMAMegasWithSprites` → *tests only*.
Production reads **only** `getRegMDMegasWithSprites` (7 call sites: `champions/[pokemon]/page.tsx:3,26,150`,
`sitemap.ts:4,39`, `featured-teams.ts:3,153`), because M-D is the current and widest regulation.

The per-regulation getters exist **so the tests can assert the nested-superset invariant**, which is the exact
VGC-258 failure mode (a regulation rotation silently dropping older Megas out of `generateStaticParams`, breaking
live SEO URLs). `src/app/champions/[pokemon]/__tests__/generate-static-params.test.ts` has one `it()` per
regulation — "prerenders every sprited Reg M-A Mega" (`:35`), "…every sprited Reg M-C Mega (superset of M-B and
M-A)" (`:42`), "…every sprited Reg M-D Mega (the current, widest regulation)" (`:49`). Delete the M-A/M-C getters
and you delete the regression tests that catch the next rotation. The file's own header comment says so.

The three other M-C call sites (`og-sprite.test.ts:23`, `featured-teams.test.ts:100,159,172`) *could* be switched
to M-D, since M-D is a superset, but there is no benefit and it would weaken the fan-out assertion at
`featured-teams.test.ts:101` (`expect(megas.length).toBeGreaterThan(50)`).

**Note for a future scan:** `getRegMBMegas` does not exist at all (0 hits repo-wide) — M-B's megas live in
`CHAMPIONS_REG_MB_MEGAS` and reach the dex through `CHAMPIONS_MB_DEX`. Its absence is not a gap.

---

## 4 · Explicitly NOT dead

Everything here looks orphaned to a naive grep. **None of it is dead. Do not delete any of it.**

**Framework entry points — reachable with no in-repo import or link**

- **All 23 `page.tsx`, every `layout.tsx`, `loading.tsx`, `error.tsx`, `global-error.tsx`, `not-found.tsx`, `sitemap.ts`, and all 4 `opengraph-image.tsx`** — App Router conventions.
- **`src/instrumentation.ts`, `src/proxy.ts`** — Next.js convention files.
- **`export const maxDuration`** (`src/app/api/sync/[id]/route.ts:13`) and **`export const dynamicParams`** (`src/app/blog/[slug]/page.tsx:34`) — **Next.js route-segment config.** My scan flagged both as "test-only" because the only other files naming them are their own route tests. They are read by the **framework**, not by any importer. Deleting either changes runtime behaviour (function timeout; 404-vs-render for unknown blog slugs). **A future run must not report these.**
- **`/q/[id]`** (`src/app/q/[id]/page.tsx`) — **0 in-repo links, and still live.** The URL is minted at runtime: `src/app/api/quick-share/route.ts:25` returns `{ url: "/q/<id>" }`, and `src/components/input/QuickShare.tsx:20` renders it with `new URL(data.url, window.location.origin).href`. The path literal never appears as a link, so link-graph analysis alone will always call this dead. It is not.
- **All 59 API routes are reachable.** The five with zero literal-path matches are template-literal call sites, each verified individually this run: `/api/collaboration/[id]` → `CollaborationWorkspace.tsx:23,48,67`; `/api/creator/[name]` → `CreatorProfile.tsx:54`; `/api/quick-share/[id]/claim` → `ClaimQuickShare.tsx:12`; `/api/share/[id]/versions` → `VersionHistoryPanel.tsx:45,93`; `/api/share/[id]/versions/[version]` → `HomePageClient.tsx:361`.
- **Externally-called routes**: `/api/bot`, `/api/webhooks/{clerk,linear,posthog}`, `/api/migrate` (manual admin), `/api/setup` (manual `ensureTable()` trigger), `/api/oembed` (oEmbed consumers).
- **All 5 crons match `vercel.json` exactly**: `/api/cleanup` `0 3 * * *`, `/api/cron/daily-ops` `0 9 * * *`, `/api/cron/weekly-report` `0 17 * * 5`, `/api/cron/posthog-errors` `0 8 * * 1`, `/api/cron/weekly-digest` `0 9 * * 1`.

**The two notification pages are NOT duplicates**

`src/app/notifications/` (341 LOC of content) and `src/app/dashboard/notifications/` (91 LOC) share a component
*name* (`NotificationsContent`) and both pages are near-identical 19-line Clerk-guarded shells, which reads like a
copy-paste. They are different features:

- `/notifications` = the **activity feed**, metadata title "Notifications", linked from `NotificationBell.tsx:183`.
- `/dashboard/notifications` = **email preference management**, metadata title "Notification Preferences", built on `DEFAULT_NOTIFICATION_PREFS` / `savePreferences` → `/api/user/preferences`. Linked from `DashboardContent.tsx:150` **and used as the `List-Unsubscribe` header target** in `src/app/api/cron/weekly-digest/route.ts:380`.

Neither is dead; do not merge or delete either. (Whether one URL should redirect to the other is a UX question,
not a dead-code one.)

**The two remaining raw storage accessors are correct**

The safe-storage migration is complete. The two raw accessors left in `src/` cannot use the helper:

- `src/hooks/useHomePage.ts:346-368` — a `for (let i = 0; i < localStorage.length; i++)` / `localStorage.key(i)` **enumeration** sweep. `safe-storage.ts` exposes get/set/remove by key and has no enumeration primitive, so there is nothing to call.
- `src/app/layout.tsx:97` — the inline pre-hydration `dangerouslySetInnerHTML` theme script. It must run before any module loads, is already wrapped in `try{…}catch(e){}`, and **already interpolates `STORAGE_KEYS.darkMode` / `STORAGE_KEYS.genTheme`** rather than hardcoding the literals. Correct as written.

**Other near-misses, recorded so they are not re-flagged**

- `src/lib/i18n/index.ts` — the repo's **only** barrel file; imported as `@/lib/i18n` (directory index), 0 dead re-exports.
- `src/lib/data/__validate-mega-coverage.ts` — imported by `src/instrumentation.ts` and `__tests__/champions-dex.test.ts`.
- **Dependencies: zero unused.** Every runtime dep resolves to a real import. The 8 that a naive scan flags: five `@types/*` (consumed by `tsc`, never imported), `jsdom` (live via ~10 `// @vitest-environment jsdom` pragmas — `vitest.config.ts` sets no global environment), `typescript` and `start-server-and-test` (both invoked from `package.json` scripts only).
- **`public/`: all 17 assets referenced**, the 4 screenshots via `manifest.json` and `robots.txt` as a statically-served file (there is no `src/app/robots.ts`).
- **Orphan modules: 0.** Every one of the 555 `.ts`/`.tsx` files under `src/` is either imported by something or a framework entry point. **Modules imported only by tests: 0.**
- The 12 live `@next/next/no-img-element` warnings (`ChampionsContent.tsx:409`, `dashboard/profile/page.tsx:89,284`, `ExploreEmpty.tsx:38`, `FallbackSprite.tsx:44`, `ItemIcon.tsx:34`, `PokemonSprite.tsx:146`, `TeamOverview.tsx:478`, `CollaboratorPanel.tsx:254`, `CreatorProfile.tsx:115`, `OTSSheetModal.tsx:404`, and one test) are deliberate — sprite/avatar `<img>` with a fallback chain, which `next/image` cannot express. Not dead, not a finding.
- The three `_`-prefixed eslint `no-unused-vars` warnings (`cleanup/__tests__/route.test.ts:14` `_shareId`, `user/push/__tests__/route.test.ts:26,33` `_args`) are intentional signature placeholders in mocks.

---

## 5 · Suspicious but unconfirmed

### 5.1 · ⚠ Team-photo import still validates against the **superseded M-C** dex · **confidence: high that the reference is stale; medium on user impact**

Not dead code — found by chasing the M-C exports in §3.1, and worth more than anything else in this report.

`src/lib/import/team-photo/validate.ts:2` imports `CHAMPIONS_MC_DEX`, and `:26-27` builds the importer's
Champions species dictionary from it:

```ts
const CHAMPIONS_IDS = new Set([...CHAMPIONS_MC_DEX].map(toId));
const CHAMPIONS_SPECIES: Names = new Map([...SPECIES].filter(([id]) => CHAMPIONS_IDS.has(id)));
```

**Reg M-D has been the live format since 2 Dec 2026.** `CHAMPIONS_MD_DEX` (`champions-dex.ts:355`) =
`CHAMPIONS_MC_DEX` + `CHAMPIONS_MD_BASE_ADDITIONS` (27 species: the Regis, Latias, Latios, Heatran, Regigigas,
the three Tatsugiri forms, `greninja-bond`, Flygon, Porygon-Z, Cobalion/Terrakion/Virizion, …) +
`CHAMPIONS_REG_MD_MEGAS`. **None of those reach `CHAMPIONS_SPECIES`.** Nothing in
`src/lib/import/team-photo/` mentions M-D or calls `getChampionsDex` at all.

**Why I am not calling this confirmed-broken.** `CHAMPIONS_SPECIES` is the *preferred* dictionary, not a gate.
`match()` at `:64-67` is `all.get(id) ?? (preferred && closest(id, preferred)) ?? closest(id, all)` — an exact
OCR read of "Latias" still resolves through the full `SPECIES` map. The degradation is narrower: for a
**misread** M-D-only species, the Champions-preference tie-break cannot see the correct name, so the fuzzy pass
falls through to all ~1000 species and may resolve to a non-Champions neighbour instead. So: no hard rejection,
but worse disambiguation on exactly the 27 newest and most-likely-to-be-photographed Pokémon.

**Why the blast radius is uncertain:** team photo import is behind `NEXT_PUBLIC_FEATURE_PHOTO_IMPORT === "1"`
(`src/lib/feature-flags.ts:2`, read by `HomePageClient.tsx:22` and `privacy/page.tsx:4`). Whether that flag is
set in production is a Vercel env question I cannot query. If the flag is off, this is pre-emptive; if on, users
photographing M-D teams get measurably worse OCR matching. **A human should check the flag.**

The fix is a one-line import swap to `CHAMPIONS_MD_DEX` — or better, `getChampionsDex("Reg M-D")`, so the next
rotation is one edit in one place. `validate.ts` has a test (`__tests__/validate.test.ts`); add a case asserting
an M-D-only species (e.g. Tatsugiri or Latias) is in `CHAMPIONS_SPECIES`, so the next rotation fails loudly.
**Note the CLAUDE.md hold:** Reg M-D format work is not to be shipped to production until Manraj says so, so
this lands on `dev` and waits with the rest of the M-D work.

### 5.2 · Three dead-plumbing chains are now *documented* rather than decided · **confidence: high on the facts, this is a judgement call**

§2.2 (templates), the W/L/T game-result chain, and `syncStatus` were all reported on 14-12. What changed in the
week since is **not** a fix — it is that someone wrote a comment on each explaining that it is deliberately left
unwired:

- `src/components/report/MatchupPlanSlide.tsx:456-458` — *"onResultChange is still declared in GamePlanSectionProps and passed by the parent, but no win/loss/tie control consumes it yet (VGC-370), so it is deliberately left undestructured rather than deleted."* The full chain is intact and still pointless: `GameResult` (`useMatchupPlans.ts:7`), `gamePlan.result` (`:13`), `updateGamePlanResult` (`:266-267,317`), `useHomePage.ts:154,839`, `HomePageClient.tsx:177,1087`, `TeamReport.tsx:6,84`, `MatchupPlanSlide.tsx:4,45,415,441`, plus `SerializedGamePlanSchema.result`.
- `src/components/layout/Navbar.tsx:186-187` — *"syncStatus stays in NavbarProps (callers pass it) but is not yet rendered anywhere, so it is deliberately left undestructured."* Produced at `useCollaborativeSync.ts:32,203`, re-exported `useHomePage.ts:478,815`, passed `HomePageClient.tsx:125,914`, declared `Navbar.tsx:68` — and never rendered. Collaborative editing still ships with no sync indicator. The exported `type SyncStatus` (`:7`) has 0 external refs.
- `src/hooks/useSlideSystem.ts:34-35` — the `hiddenSlides` comment quoted in §2.3.

**I am flagging the pattern, not re-litigating the findings.** "Deliberately left undestructured" converts a
lint warning into permanent dead weight and makes each chain *less* likely to be resolved, because the next scan
(including this one) now reads it as intentional. These need a ship-or-remove decision from a human, which is
why §2.3 is the only one of the three I put in "confirmed dead" — it is the one with no product question
attached (the behaviour already lives in `isHidden`).

### 5.3 · Transient read anomaly in `src/lib/db.ts` — **re-verified clean, flagging for transparency**

Mid-scan, one `grep -n species src/lib/db.ts` returned a third hit reading
`63: await run(sql\`ALTER TABLE shares ADD COLUMN IF NOT EXISTS species TEXT[]\`)`, which would have contradicted
the VGC-218 decision and §1. I could not reproduce it. On re-check, `grep` returns only the two comment hits at
`:16-17`; line 63 is `ALTER TABLE shares ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1`; `git status` shows
`src/lib/db.ts` unmodified; and `git show HEAD:src/lib/db.ts | grep species` confirms the committed file has no
such statement. **Conclusion: no finding — the committed and working-tree file are both correct.** Recorded only
because a concurrent sibling agent holding a transient edit is the one explanation I cannot rule out, and if
anyone later finds `species TEXT[]` back in `ensureTable()`, this is where it came from.

### 5.4 · 124 internal-only exports (over-export) · **confidence: high on the facts, low as an action**

Exports with ≥1 own-file use and 0 external refs, so the `export` keyword could be dropped but the symbol cannot.
Full list in `unused2.json` from this run's method. Unchanged in character from 14-12 finding 9 and I continue to
**not** recommend acting on it: ~40 files touched, no runtime or bundle benefit (these are not tree-shaken away
by being exported from a module that is itself imported), and a good share are plausibly intentional library
surface or exist for their own tests. Revisit only if `knip` or similar is adopted so it can be *enforced*
rather than hand-maintained and re-rotted.

---

## 6 · Cleanup recommendations

Ranked by (bytes saved × confidence) ÷ risk. Each is self-contained and actionable. Gate for every one:
`node scripts/check.mjs` (cold `tsc`, per CLAUDE.md). All files named are `conflict_risk: false` on this tree
unless stated.

**1 · Point the team-photo importer at the live regulation.** Highest value in this report and the only item
that affects users. `src/lib/import/team-photo/validate.ts:2,26` builds `CHAMPIONS_SPECIES` from
`CHAMPIONS_MC_DEX`, which omits all 27 Reg M-D base additions and the M-D Megas. Swap to
`getChampionsDex("Reg M-D")` so the next rotation is one edit, and add a case to
`src/lib/import/team-photo/__tests__/validate.test.ts` asserting an M-D-only species (Latias or Tatsugiri) is
present, so a future rotation fails loudly instead of silently. Two lines of source. **Human first:** confirm
whether `NEXT_PUBLIC_FEATURE_PHOTO_IMPORT` is set in production, which decides the priority. Lands on `dev` and
holds with the rest of the M-D work per the CLAUDE.md release hold.
`TICKET: Team photo import validates species against the superseded Reg M-C dex — 27 M-D additions get worse OCR matching | priority: Medium | confidence: high`

**2 · Delete `summarizeChangedFields`.** `src/lib/utils/version-diff.ts:398-416` (~20 LOC), plus its `describe`
block and import in `__tests__/version-diff.test.ts`. Rewrite the two assertions that reach it to call
`sectionKeyLabel` directly rather than deleting them. 0 production refs, orphaned for over a month, fully
self-contained. The one unambiguous deletion in the repo.
`TICKET: Delete summarizeChangedFields in version-diff.ts — orphaned since the 16-11 HomePageClient cleanup, test-only for a month | priority: Low | confidence: high`

**3 · Remove the report-template chain, or ship it.** 62 LOC in `src/lib/templates.ts` plus state, one effect and
four plumbing lines — the largest dead cluster left. Prefer *remove*: delete `templates.ts`, `pendingTemplateId`
+ `setPendingTemplateId` (`useHomePage.ts:40,870`), the effect at `useHomePage.ts:618-630`, the two props at
`PasteInput.tsx:92-93` and the two pass-downs at `HomePageClient.tsx:796-797`. **Keep `templateId` in
`ShareableState` / `url-codec.schemas.ts` / `normalize-report.ts`** — old shares may carry it and dropping a
serialized field is the riskier half. All four files are `conflict_risk: false` on this tree, which was not true
on 14-12; this is the window.
`TICKET: Report templates are unreachable — PasteInput ignores selectedTemplate/onTemplateSelect, so pendingTemplateId is permanently "blank" and 3 of 4 REPORT_TEMPLATES can never apply | priority: Medium | confidence: high`

**4 · Drop the unused `hiddenSlides` option.** `src/hooks/useSlideSystem.ts:13` field, the `:34-35` comment, and
the argument at the `useHomePage.ts` call site. `isHidden` already carries the behaviour, so there is no product
question attached — unlike the other two chains in §5.2.
`TICKET: Drop the unused hiddenSlides option from useSlideSystem — isHidden already carries the behaviour | priority: Low | confidence: high`

**5 · Clear the last unused eslint-disable and lock the door.** Remove the directive at
`src/app/champions/[pokemon]/opengraph-image.tsx:110` (one line), then add
`--report-unused-disable-directives` to the `lint` script or `linterOptions` in `eslint.config.mjs`. After the
removal the repo reports **zero** directive problems, so the flag can be turned on in the same commit and will
stay green.
`TICKET: Remove the one unused eslint-disable (champions opengraph-image:110) and enable --report-unused-disable-directives | priority: Low | confidence: high`

**6 · Decide ship-or-remove on the W/L/T and syncStatus chains.** Both are now papered over with "deliberately
left undestructured" comments (§5.2), which is the worst of both worlds — the lint noise is gone, so nothing
will ever force the decision. **W/L/T (VGC-370)** is arguably a *bug*, not dead code: a tournament report tool
that stores a per-game result no user can enter. Either add the control in `GamePlanSection` or delete
`onResultChange`, `updateGamePlanResult` and the `TeamReport.tsx:84` prop, keeping the schema field for
back-compat. **`syncStatus`** is a small UI win — render it in `Navbar` (needs `ui-checklist-reviewer`) or
delete the prop, the `SyncStatus` export and the three plumbing lines.
`TICKET: GamePlanSection ignores onResultChange — the whole W/L/T game-result chain is unreachable and now commented as deliberate (VGC-370) | priority: Medium | confidence: high`
`TICKET: syncStatus is threaded four files deep into Navbar and never rendered — show it or remove the chain | priority: Medium | confidence: high`

**7 · Protect the Champions regulation test seam.** `getRegMAMegasWithSprites`, `getRegMCMegasWithSprites` and
`getRegMCMegas` read as dead (test-only) but are the VGC-258 nested-superset regression tests — delete them and
the next regulation rotation can silently drop live SEO URLs with nothing failing. Add a one-line
`@see generate-static-params.test.ts` note above each of the three in `mega-pokemon.ts`, the same way
`clearOgSpriteMemo` says "Test hook", so no future scan has to rediscover this.
`TICKET: Annotate getRegMA/MCMegasWithSprites as VGC-258 regression-test seams so a dead-code pass never deletes them | priority: Low | confidence: high`

**Not recommended:** §5.4 (124 internal-only exports — wide cosmetic diff, no benefit, re-rots by hand) and all
three surviving traps (Trap B `chronological-cursor.ts`, Trap C `_removed`, and the `__`-prefixed test seams).

---

## 7 · Concurrency note — the tree moved under this scan

This agent wrote only this report. `git status` at hand-off shows **6 modified and 2 new `src/` files** that are
a sibling's, so line numbers may have drifted since I read them:

```
 M src/app/api/sync/[id]/__tests__/route.test.ts     M src/lib/email.ts
 M src/app/api/webhooks/clerk/route.ts               M src/lib/utils/team-links.ts
 M src/lib/utils/__tests__/team-links.test.ts        M src/lib/utils/__tests__/type-colors.a11y.test.ts
?? src/lib/utils/redact.ts                          ?? src/lib/utils/__tests__/redact.test.ts
```

Two consequences for this report:

- **`src/lib/utils/redact.ts` is in flight — do not touch it.** It is brand new and untracked. Of its three
  exports, `redactEmails` (`:58`) and `redactErrorMessage` (`:71`) are already consumed by `src/lib/email.ts:6`,
  but **`redactEmail` (`:44`) is currently test-only** — referenced only by `__tests__/redact.test.ts`. That is
  almost certainly a singular helper written alongside its plural (`redactEmails` likely calls it — I did not
  treat a file a sibling is actively writing as a finding). Flagged for the **author**, not for deletion. If it
  is still test-only once that work lands, the next scan should pick it up legitimately.
- **None of the files in my recommendations are in that list**, so §6 items 2–5 are all clear to action as
  written. Re-grep each candidate line before editing anyway.

One cross-check worth keeping: the sibling touching `src/app/api/webhooks/clerk/route.ts` and
`src/app/api/sync/[id]/__tests__/route.test.ts` is in the same neighbourhood as the `maxDuration` export flagged
in §4 — if that export disappears, it was deleted as "unused", and it is not.

**Constraints honoured:** read-only on `src/`; no `npm run build` / `next build` (static analysis, `grep` and one
`eslint` pass only — no `tsc` was needed); no network.
