# C1 — Dead Code Scan (read-only)

**Date:** 2026-12-07
**Repo:** `/home/user/VGC-Team-Report` @ `062c22c` (branch `swarm-nightly-2026-12-07`, cut from `main`)
**Scope:** (a) unused exports in `src/`, (b) orphaned React components, (c) unreachable app-router pages / API routes, (d) unused files in `src/lib` + `src/components`. Dependency and i18n passes included.
**Mutations:** none. No source file edited, created or deleted; no git state change. This report is the only write.
**Prior reports read:** `.swarm/c1-dead-code-23-11-26.md` and `.swarm/c1-dead-code-16-11-26.md` (also cross-checked `09-11-26`). Note: `ls -t | head -2` returns `02-11-26` / `09-11-26` because every file shares a checkout mtime; the two genuinely most recent *by date* are `23-11-26` and `16-11-26`, so those were used.
**Conflict list read:** `.swarm/main-changed-files.md` (36 entries).

---

## Headline

**The prior backlog was actioned.** Unlike the 09-11 and 16-11 runs — which both reported "nothing from the last scan was acted on" — this scan finds the entire mechanical batch **gone**, and the 76-key i18n deletion **landed in full**.

- i18n: all 7 locale files went **314 → 238 keys** (exactly the 76 from the 23-11 report). A fresh independent re-scan of the surviving 238 finds **zero dead keys** (218 dot-accessed + 20 `tr()`-registry-live).
- ESLint `no-unused-vars`: **31 hits → 6**, and 2 of those 6 are intentional `_`-prefixed placeholders.
- The `L-1` landmine is **resolved, not deleted**: `parseMetricCursor` / `serializeMetricCursor` are now genuinely live in `src/app/api/explore/route.ts:11,13` (used at `:181`, `:205`, `:350`, `:351`). The VGC-295 SQL half landed.
- **Zero** orphaned files, **zero** orphaned components, **zero** dead routes, **zero** unused production dependencies — fourth scan running.

**Nothing a prior run flagged as safe-to-delete is still present.** The only carry-overs are the items prior runs explicitly said *not* to delete (unwired props, SQL log, redundant `export` modifiers) plus one dependency misclassification.

Structural numbers: 505 `.ts`/`.tsx`/`.mts` in `src/` (144 test files) · 361 production code files · **100 entry points · 361/361 reachable** · 693 exported symbols scanned · 84 routes.

---

## Findings

| Symbol | File | Kind | NEW? | Conflict-risk? | Conf. | Safe to delete? |
|---|---|---|---|---|---|---|
| F-1 `exportAsPdf` | `src/lib/utils/export-report.ts:96-119` | unused export | **NEW** | no | **high** | **YES** |
| F-2 `getJsPDF` | `src/lib/utils/export-report.ts:3-7` | dead module-local (cascade of F-1) | **NEW** | no | **high** | **YES — same commit as F-1** |
| F-3 `summarizeChangedFields` | `src/lib/utils/version-diff.ts:398` | production-dead export (test-only) | **NEW** | no | **high** (dead) / med (that deleting is right) | only with its tests — see §2 |
| F-4 10 unreferenced `STORAGE_KEYS` entries | `src/lib/utils/safe-storage.ts:18,19,26,29-33,36,38,39` | dead registry entries, live raw literals | **NEW** | no | **high** | **NO — convention bug, see §3** |
| F-5 `clearOgSpriteMemo`, `ogSpriteMemoBytes` | `src/lib/sharing/og-sprite.ts:126,133` | **test-only** | **NEW** | **YES** | high | **NO** — labelled test hooks |
| F-6 `__resetFeaturedTeamsBatch`, `__resetDatabaseUnavailableWarning` | `src/lib/data/featured-teams.ts:240`, `src/lib/db-availability.ts:39` | **test-only** | **NEW** | no | high | **NO** — `__`-prefixed test hooks |
| P-1 `syncStatus` prop | `src/components/layout/Navbar.tsx:68, 186` | unwired prop (probable bug) | PREVIOUSLY-REPORTED-AND-STILL-PRESENT (09-11 M-1) | **YES** | high (unused) | **NO** — missing UI |
| P-2 `onResultChange` | `src/components/report/MatchupPlanSlide.tsx:441, 456` | unwired prop (probable bug) | PREVIOUSLY-REPORTED-AND-STILL-PRESENT (26-10 PD-12) | no | high (unused) | **NO** — wiring bug |
| P-3 `selectedTemplate` / `onTemplateSelect` | `src/components/input/PasteInput.tsx:91-92`; passed at `src/components/home/HomePageClient.tsx:775-776` | unwired props (probable bug) | PREVIOUSLY-REPORTED-AND-STILL-PRESENT (26-10 PD-13) | no | high (unused) | **NO** — wiring bug |
| P-4 `hiddenSlides` option | `src/hooks/useSlideSystem.ts:11, 34` | unread hook option | PREVIOUSLY-REPORTED-AND-STILL-PRESENT (26-10 PD-15) | no | medium | probably (3 touch points) |
| P-5 `@pkmn/dex` in `dependencies` | `package.json:49` | misclassified dependency | PREVIOUSLY-REPORTED-AND-STILL-PRESENT (10-08 #8) | no | medium | move to `devDependencies`, not a drive-by |
| P-6 4 `.sql` migrations | `src/lib/db/migrations/*.sql` | operational log | PREVIOUSLY-REPORTED-AND-STILL-PRESENT | no | high | **NO** — schema history |
| P-7 70 redundant `export` modifiers | 44 files | hygiene, 0 LOC | PREVIOUSLY-REPORTED-AND-STILL-PRESENT | mixed | high | **NEVER delete the symbols** |
| P-8 `_removed` | `src/lib/utils/normalize-report.ts:105` | rest-omit idiom | PREVIOUSLY-REPORTED-AND-STILL-PRESENT | no | high | **NO** — behaviour-bearing |

**Genuinely deletable this run: 2 items (F-1 + F-2), ~28 LOC, one file, zero conflict risk.**

---

## §1 · F-1 / F-2 — `exportAsPdf` and its `getJsPDF` cascade · NEW · the one clean deletion

A repo-wide search for the identifier returns exactly one line — its own declaration:

```
$ rg -n -w "exportAsPdf" . --glob '!node_modules' --glob '!.next' --glob '!.swarm' --glob '!package-lock.json'
./src/lib/utils/export-report.ts:99:export async function exportAsPdf(
```

Zero hits in `src/`, `cypress/`, `scripts/`, `docs/`, `public/`, `README.md` or any config. Contrast its live sibling, reached by dynamic import:

```
$ rg -n -w "exportAsImage" src cypress scripts
src/lib/utils/export-report.ts:83:export async function exportAsImage(
src/components/home/HomePageClient.tsx:506:  const { exportAsImage } = await import("@/lib/utils/export-report");
src/components/home/HomePageClient.tsx:509:  await exportAsImage(container, `${stem}-${suffix}`);
```

**The cascade.** `getJsPDF` (`:3-7`) has exactly one consumer, inside the dead function:

```
$ rg -n -w "getJsPDF" src
src/lib/utils/export-report.ts:4:async function getJsPDF() {
src/lib/utils/export-report.ts:110:  const JsPDF = await getJsPDF();
```

So F-1 and F-2 must go in the same edit — deleting `exportAsPdf` alone would leave `getJsPDF` as a fresh ESLint error. Combined: lines 3-7 and 96-119, ~28 LOC off a 119-line file. `captureWithRetry` (`:53`) stays live via `exportAsImage:87`.

**`jspdf` stays a real dependency** — do not remove it. It has an independent live consumer:

```
$ rg -n "jspdf" src
src/components/ui/OTSSheetModal.tsx:29:  const { jsPDF } = await import("jspdf");
```

That is the vector-text OTS sheet path, which is what superseded the screenshot-to-PDF export. Corroborating: the 23-11 scan recorded `exportAsPdf` / `exportAsImage` as the live functions behind the then-dead i18n keys of the same name; the `exportAsPdf` *key* was deleted with the 76-key batch and the function is now unreferenced too, while `exportAsImage` kept its call site.

**No conflict risk:** `src/lib/utils/export-report.ts` is not on `.swarm/main-changed-files.md`, and neither is `HomePageClient.tsx`.

---

## §2 · F-3 — `summarizeChangedFields` is now production-dead · NEW status

Export scan buckets: **prod=0, test=7, own=1**.

```
$ rg -n -w "summarizeChangedFields" src cypress scripts
src/lib/utils/version-diff.ts:398:export function summarizeChangedFields(fields: Set<string>, speciesKeys: string[] = []): string {
src/lib/utils/__tests__/version-diff.test.ts:10,109,111,172,174,175,186   (7 hits)
```

This is a **status change, not a new symbol**. The 16-11 and 09-11 runs listed `summarizeChangedFields` as a *dead import* at `HomePageClient.tsx:54`. That import was removed in the cleanup, which left the function with no production consumer at all. Its only remaining importer is its own test file (which has a dedicated `describe("summarizeChangedFields")` block at `:172`).

The live consumers of this module import everything else:

```
src/components/home/HomePageClient.tsx:57: import { computeVersionDiff, getNavigableChanges, type VersionDiff, type DiffChange } from "@/lib/utils/version-diff";
src/components/report/TeamOverview.tsx:13 / pokemon-detail/{PokemonDetailLayout,NotesPanel,CalcsPanel}.tsx: encodeSectionKey
src/components/ui/DiffNavigator.tsx:4:     type DiffChange
src/lib/contexts/VersionDiffContext.tsx:4: type VersionDiff
```

**Judgement.** Same shape as the `isRateLimited` case two scans ago: deleting the function means deleting its `describe` block, so coverage drops. But unlike `isRateLimited`, this function carries no "legacy shim, keep" docblock and shares no code path with a live sibling, so there is nothing to re-point the tests *at*. Either delete function + its tests together (~25 LOC incl. test), or leave it and accept a test-only export. Lower priority than F-1; needs a human nod because it discards tests.

---

## §3 · F-4 — 10 `STORAGE_KEYS` entries unreferenced, because 10 call sites bypass the registry · NEW · **do not delete**

This is the most interesting finding of the run, and it is an **inverted** one: the dead code is in the registry, but the right fix is to delete the duplicates, not the registry entries.

`STORAGE_KEYS` (`src/lib/utils/safe-storage.ts:15-41`) is accessed **only** as `STORAGE_KEYS.<name>` anywhere in the repo (verified — no destructuring, no bracket access, no enumeration outside the test snapshot). Ten of its entries have zero such access site:

| Entry | `safe-storage.ts` | Its value is hardcoded at |
|---|---|---|
| `reportLang` | :18 | `src/lib/i18n/index.ts:22` — `const STORAGE_KEY = "vgc-report-lang";` |
| `sessionId` | :19 | `src/lib/utils/session-id.ts:1` — `const KEY = "vgc-session-id";` |
| `displayName` | :26 | `src/components/social/CommentSection.tsx:20` — `const DISPLAY_NAME_KEY = "vgc-display-name";` |
| `hideStatColorNote` | :29 | `src/components/report/StatColorNote.tsx:12` — `const KEY = "vgc.display.hideStatColorNote";` |
| `installDismissed` | :30 | `src/components/ui/InstallPrompt.tsx:10` — `const DISMISS_KEY = "vgc-install-dismissed";` |
| `swipeHintSeen` | :31 | `src/components/ui/SwipeHint.tsx:5` — `const STORAGE_KEY = "vgc-swipe-hint-seen";` |
| `walkthroughSeen` | :32 | `src/hooks/useWalkthrough.ts:131` — `const STORAGE_KEY = "vgc-walkthrough-seen";` (also `cypress/support/e2e.ts:69`) |
| `visited` | :37 | `src/components/input/PasteInput.tsx:132, 137` — **raw `localStorage.getItem/setItem("vgc-visited")`** |
| `pasteHintSeen` | :38 | `src/components/input/PasteInput.tsx:140, 362` — **raw `localStorage`** |
| `championsBannerDismissed` | :39 | `src/components/input/PasteInput.tsx:146, 150` — **raw `localStorage`** |

Every value matches the registry exactly, so there is no behavioural divergence *today*. But CLAUDE.md is explicit: *"Use for all localStorage access; never rename a key."* These 10 sites violate that, and the last three (`PasteInput.tsx`) use bare `localStorage` rather than the SSR-safe `readStorage`/`writeStorage` wrappers at all — the exact failure mode `safe-storage.ts` exists to prevent.

**Do not delete the entries.** Deleting them cements the violation and removes the single place a key rename would be caught. The correct change is the reverse: point those 10 call sites at `STORAGE_KEYS.*` (and at `readStorage`/`writeStorage` in `PasteInput.tsx`), which makes all 10 entries live and is net-negative LOC. Worth its own ticket; it is a convention/robustness fix, not dead-code hygiene.

Note the entries are *also* pinned by `src/lib/utils/__tests__/safe-storage.test.ts:79` (`expect(STORAGE_KEYS).toMatchInlineSnapshot(...)`), so any deletion breaks that snapshot loudly — a useful guard.

The `// Two different keys, both live` comment at `:35-36` documents the `hasVisited` vs `visited` pair; `hasVisited` is the one that goes through the registry (`PasteInput.tsx:116,118`), `visited` is the raw-literal one.

---

## §4 · F-5 / F-6 — test-only exports (called out separately per the brief)

Six exports have **prod=0, test>0**. All six are the legitimate test-visibility pattern, not dead code:

| Symbol | File | Verdict |
|---|---|---|
| `clearOgSpriteMemo` | `src/lib/sharing/og-sprite.ts:126` | `/** Test hook: forget memoised sprites. */` — used `__tests__/og-sprite.test.ts:5,45` |
| `ogSpriteMemoBytes` | `src/lib/sharing/og-sprite.ts:133` | `/** Test hook: total base64 chars currently memoised. */` — used `:10,163,164` |
| `__resetFeaturedTeamsBatch` | `src/lib/data/featured-teams.ts:240` | `__`-prefixed reset hook — `__tests__/featured-teams.test.ts:24,76` |
| `__resetDatabaseUnavailableWarning` | `src/lib/db-availability.ts:39` | `__`-prefixed reset hook — `__tests__/featured-teams.test.ts:25,77` |
| `summarizeChangedFields` | `src/lib/utils/version-diff.ts:398` | **not** this pattern — see §2, it is a former production function |
| `BlogPostPage` | `src/app/blog/[slug]/page.tsx:76` | App Router entry point, not dead |

> ⚠️ **F-5 is CONFLICT RISK.** `src/lib/sharing/og-sprite.ts` is on `.swarm/main-changed-files.md`. Both symbols are self-documented test hooks for the memo cache that file's recent work introduced — leave them alone; touching that file risks a conflict for no gain.

The 11 test-visibility exports the 16-11 scan listed (`nextSpriteFallbackState`, `parseFiltersFromUrl`, `buildUrlSearch`, `parseFetchedShareState`, `getNature`, `isDynamicAllowedOrigin`, `getGenThemedSpriteUrls`, `SectionKey`, `parseSectionKey`, `sectionKeyLabel`, `sectionKeySlide`) all now show **prod>0** as well — they are used internally *and* externally, so they no longer even qualify as test-only. Keep their `export`.

---

## §5 · P-1 … P-4 — the unwired-prop cluster, unchanged

All four survive verbatim. ESLint's full `no-unused-vars` output is now small enough to quote in its entirety:

```
$ node node_modules/eslint/bin/eslint.js . --format json
src/app/api/user/push/__tests__/route.test.ts:26:33  '_args' is defined but never used.   <- intentional
src/app/api/user/push/__tests__/route.test.ts:33:33  '_args' is defined but never used.   <- intentional
src/components/layout/Navbar.tsx:186:20              'syncStatus' ...                      <- P-1
src/components/report/MatchupPlanSlide.tsx:456:3     'onResultChange' ...                  <- P-2
src/hooks/useSlideSystem.ts:34:35                    'hiddenSlides' ...                    <- P-4
src/lib/utils/normalize-report.ts:105:24             '_removed' ...                        <- P-8, KEEP
```

**P-1 `syncStatus` — still a full chain terminating in nothing.** Verified end to end:

```
src/hooks/useCollaborativeSync.ts:32,203   const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle"); … return { collaborators, syncStatus, … }
src/hooks/useHomePage.ts:478, 814          destructured and re-exported
src/components/home/HomePageClient.tsx:120, 892   destructured, passed as syncStatus={syncStatus}
src/components/layout/Navbar.tsx:68        syncStatus?: string;        <- declared under "// Collaborative sync"
src/components/layout/Navbar.tsx:186       collaborators, syncStatus,  <- destructured, NEVER READ
```

Its sibling `collaborators` from the same destructure *is* rendered. Unchanged diagnosis: the 6-state machine (`idle|connecting|syncing|synced|conflict|disconnected`) is threaded through four files to a component that drops it, so users get no `conflict` / `disconnected` warning while co-editing. **File a ticket to render it; do not delete.**

> ⚠️ **P-1 is CONFLICT RISK.** `src/hooks/useCollaborativeSync.ts` *and* `src/hooks/__tests__/useCollaborativeSync.test.ts` are both on `.swarm/main-changed-files.md` (the sync-timeout work in `9f5d768`). `Navbar.tsx` itself is clean, so a render-only fix in `Navbar.tsx` is safe — but any change that reaches back into the hook will conflict.

**P-2 `onResultChange`** — `MatchupPlanSlide.tsx`: parent passes a real handler at `:415` (`onResultChange={(result) => onGamePlanResultChange(plan.id, gp.id, result)}`), the child type declares it at `:441`, `GamePlanSection` destructures it at `:456`, and never calls it. Lines are stable since 09-11.

**P-3 `selectedTemplate` / `onTemplateSelect`** — now *only* type members; `PasteInput` no longer even destructures them, which is why ESLint is silent:

```
src/components/input/PasteInput.tsx:91:  selectedTemplate?: string;
src/components/input/PasteInput.tsx:92:  onTemplateSelect?: (id: string) => void;
src/components/home/HomePageClient.tsx:775:  selectedTemplate={pendingTemplateId}
src/components/home/HomePageClient.tsx:776:  onTemplateSelect={setPendingTemplateId}
```

A dedicated dead-prop pass (type members of every `*Props`/`*Options` never read in their defining file, cross-checked against external pass sites) returned these two as the only real hits. The other 17 raw hits were all `src/components/report/pokemon-detail/types.ts` members — false positives, since that is a shared type module consumed by sibling panel files.

**P-4 `hiddenSlides`** — `useSlideSystem.ts:11` declares it in `SlideSystemOptions`, `:34` destructures it, never reads it; the hook uses the `isHidden` / `toggleSlide` callbacks instead. Deletable, but it is a 3-touch-point private signature change — low value.

---

## Negative results

**Orphaned components: none.** 197 component-shaped exports across `src/components/**` and `src/app/**` were checked for JSX usage (`<Name\b`) and for any external identifier reference. Zero had both at zero. The only three with no external JSX site are not components at all — `SAMPLE_PASTE` (`PasteInput.tsx:23`), `CATEGORY_CONFIG` (`pokemon-detail/CalcEntryGroup.tsx:6`) and `STAT_COLORS` (`pokemon-detail/StatsPanel.tsx:7`) — all uppercase consts with 2-7 live external references each.

**Unused files in `src/lib` / `src/components`: none.** The reachability graph (resolving `@/*`, relative paths, `index.*`, `.json`, `.css`, static `import()` and `require()`, seeded from 100 App Router convention entry points plus `instrumentation.ts` and `proxy.ts`) reaches **361 of 361** production code files. The graph is trustworthy: the only non-literal `import(` anywhere in `src/` is a sentence inside a comment (`src/lib/__tests__/homepage-eager-imports.test.ts:155`), so there is no variable or template-literal module resolution to hide behind. The only non-code files in `src/` are the 4 `.sql` migrations (P-6).

**Dead routes: none.** All 84 `page.tsx` / `route.ts` files map to a referenced URL. Seven show zero in-repo production references and all seven are correctly explained — do not re-report:

| Route | Why it has no inbound reference |
|---|---|
| `/api/bot` | Discord interaction endpoint (external, `tweetnacl`-verified) |
| `/api/webhooks/clerk`, `/api/webhooks/linear`, `/api/webhooks/posthog` | external webhook targets |
| `/api/migrate` | hand-run operational endpoint |
| `/api/oembed` | advertised to unfurlers via `metadata.alternates.types` at `src/app/s/[id]/page.tsx:180-182` — my URL regex missed it because the path is built inside a template literal |
| `/` (`src/app/page.tsx`) | the root page; regex artifact, obviously an entry point |

Operational routes referenced but not from UI, all confirmed: `/api/cron/{daily-ops,weekly-report,weekly-digest,posthog-errors}` + `/api/cleanup` via `vercel.json:14-30`, `/api/setup` via `src/proxy.ts:38,96`, `/q/[id]` via the URL `api/quick-share/route.ts:25` returns. `/compare` remains deliberately absent from `sitemap.ts` (VGC-272, `robots: index:false`, with a do-not-re-add comment).

**i18n keys: zero dead.** `en.ts` now holds 238 keys, and all 7 locales hold 238 (parity enforced by `TranslationKeys = { [K in keyof typeof en]: string }`). A fresh pass found 218 with direct `t.<key>` / `t?.<key>` access and 20 literal-only — and those 20 are *exactly* the `CommonModesSlide.tsx` `tr()` registry set, which is live-via-dynamic. **No key has zero access of any kind.** The 23-11 deletion was executed completely and correctly, including the three keys (`exit`, `hidden`, `unlock`) that scan added to the ticket's 73.

**Unused npm dependencies: none.** All 26 production dependencies resolve to a real import. Dev-dependency low-hit flags are all explained: `@types/*` consumed implicitly by `tsc`, `jsdom` via `// @vitest-environment jsdom` pragmas, `start-server-and-test` via the `test:e2e` scripts, `typescript` via the gate itself. Only standing issue is P-5 (`@pkmn/dex`), whose sole real import remains `scripts/build-dex-subset.mjs:48` — every `src/` hit is a comment, because runtime reads the pre-extracted `dex-subset.json`.

**P-7 — 70 redundant `export` modifiers.** Symbols with prod=0, test=0 but own-file hits ≥ 2: used inside their own defining file, so only the `export` keyword is dead and **the symbols must not be deleted** (0 LOC saved; deleting them breaks their own file). Spread over 44 files; largest clusters are `src/lib/data/blog-posts.ts` (6), `src/lib/spreads/species-spreads.ts` (5), `src/components/seo/JsonLd.tsx` (4), `src/components/report/DefensiveCoverageChart.tsx` (3), `src/lib/discord-webhook.ts` (3). Recorded only because a naive unused-export tool reports these as deletable. Several sit in conflict-risk files (`species-spreads.ts`, `blog-posts.ts`) — another reason to leave them.

---

## Delta vs. prior scans

| | |
|---|---|
| **Actioned since 16-11 / 23-11** | **Nearly everything.** The 76-key i18n batch (532 LOC) landed in all 7 locales. Gone: `getCalcSpecies`, `asPokemonTypes` + its `PokemonType` import, `PRIORITY_LABELS`, `toBase64Url` (`url-codec.ts` — only the test's own private copy at `__tests__/url-codec.test.ts:12` remains, correctly), `type EventType`, `CATEGORY_I18N`/`SORT_I18N`/`PLACEMENT_I18N`, the `exportMenuOpen` `useState`, `SpotlightCard`'s dead `useTranslation()`, `isRateLimited`, and all 8 token-level unused imports. `displayData` moved to `pokemon-detail/usePokemonDetailModel.ts:132` and is now **live** (read by `StatsPanel.tsx:20`). ESLint went 31 → 6. |
| **Landmine resolved** | `parseMetricCursor` / `serializeMetricCursor` / `MetricCursor` are **no longer production-dead** — `src/app/api/explore/route.ts` imports both at `:11,13` and uses them at `:181`, `:205`, `:350`, `:351`. VGC-295's SQL half shipped, exactly as three prior scans recommended. The `KEEP` warning can be retired. |
| **Claimed-fixed but still there** | **Nothing.** Every item a prior run marked safe-to-delete is gone; every survivor is one a prior run explicitly said to keep. |
| **New this run** | F-1/F-2 (`exportAsPdf` + `getJsPDF`), F-3 (`summarizeChangedFields` now production-dead), F-4 (10 bypassed `STORAGE_KEYS` entries — a convention bug, not a deletion), F-5/F-6 (four legitimate test hooks). |
| **Structural trend** | The unwired-prop cluster is the *only* surviving defect shape (P-1/P-2/P-3, plus P-4). Now that the cleanup has landed and ESLint is at 4 real hits, the 09-11 recommendation finally pays off: promoting `@typescript-eslint/no-unused-vars` to **error** for destructured parameters would catch the fifth instance at introduction. The blockers are exactly P-1 … P-4 plus two `_`-prefixed placeholders, so adding `varsIgnorePattern: "^_"` / `argsIgnorePattern: "^_"` makes the promotion viable in one commit. |

---

## Recommended action

1. **Delete F-1 + F-2** — `src/lib/utils/export-report.ts` lines 3-7 and 96-119, one commit, ~28 LOC, zero conflict risk, no behaviour change. Keep `jspdf` in `dependencies` (live via `OTSSheetModal.tsx:29`) and keep `captureWithRetry`. Run `verification-gate` after.
2. **File a ticket for F-4** — repoint the 10 bypassing call sites at `STORAGE_KEYS.*`, and `PasteInput.tsx`'s three bare `localStorage` calls at `readStorage`/`writeStorage`. Net-negative LOC and it restores the CLAUDE.md invariant. Do **not** delete the registry entries.
3. **File tickets, delete nothing:** P-1 (`syncStatus` — render it beside the existing `{collaborators} editing` badge in `Navbar.tsx`, which is conflict-free; avoid touching the hook), P-2, P-3.
4. **Ask before F-3** — it discards a `describe` block with no sibling to re-point at.
5. **Consider** the `no-unused-vars` → `error` promotion with `^_` ignore patterns, once P-1 … P-4 are resolved.
6. **Never:** P-6 (SQL log), P-7 (de-exporting 70 locally-used symbols), P-8 (`_removed`), F-5/F-6 (test hooks).

**Conflict-risk summary:** of 14 findings, two touch files on `.swarm/main-changed-files.md` — **F-5** (`src/lib/sharing/og-sprite.ts`, keep anyway) and **P-1** (`src/hooks/useCollaborativeSync.ts` at the producer end; the `Navbar.tsx` fix end is clean). The sole recommended deletion, F-1/F-2, touches a file that is **not** on the list.
