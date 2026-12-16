# C1 · Dead-code scan — 2026-12-14

Read-only. No edits to `src/`. Tree: branch `swarm-nightly-2026-12-14`, base `main` @ `d9549af`
(`.swarm/` is the only dirty path). Method: 800 named exports enumerated and each one grepped
word-boundary across `src/ cypress/ scripts/` (tests included), then re-checked for *own-file* use so an
"unused export" is separated from "export keyword that could be dropped". Plus: module-level orphan
reachability, App-Router entry-point exclusion, API-route caller trace, `public/` asset refs,
`package.json` vs real imports, shared-helper duplication, and a full `eslint -f json` pass.

**Headline: the dead-*export* seam is exhausted — exactly one truly unreferenced export remains
(`exportAsPdf`, already on VGC-401). What is left is bigger and different in kind: two complete features
plumbed end-to-end through 5–8 files whose leaf component ignores the callback, so the feature is
unreachable. The report-template chain and the game-result (W/L/T) chain are the two largest dead-code
clusters in the repo. Nothing is an unused dependency, no dead routes, no orphan files, no orphan assets.**

---

## 1 · Previously reported, now resolved

Reconciles `.swarm/c1-dead-code-23-11-26.md` (and the 16-11 batch it was written from).

| Prior finding | Status now | Evidence |
|---|---|---|
| **76 dead i18n keys × 7 locale files (532 LOC)** | **DONE** | All 7 locale files now hold **238** keys each (314 − 76 = 238 ✓). Spot-checked `loadSample`, `passcode`, `unlock`, `exportAsImage`, `sortPopular`, `noComments`, `gaps` → `^\s+key:` count 0 in `en.ts`. Locale parity intact. |
| `getCalcSpecies` (damage-calculator.ts) | **DONE** | 0 hits repo-wide. |
| `asPokemonTypes` + its `PokemonType` type import (dex-subset.ts) | **DONE** | 0 hits. |
| `CATEGORY_I18N` / `SORT_I18N` / `PLACEMENT_I18N` (ExploreFilters.tsx) | **DONE** | 0 hits. |
| `toBase64Url` (url-codec.ts) | **DONE** | Only survivor is a *test-local* `function toBase64Url` in `url-codec.test.ts` — correct, it is the test's own encoder. |
| `PRIORITY_LABELS` (discord-bot.ts) | **DONE** | 0 hits. |
| `type EventType` (data/tags.ts) | **DONE** | 0 hits; `onEventTypeChange`/`eventType` in ExploreFilters are unrelated live props. |
| `displayData` dead local (PokemonCard.tsx) | **DONE** | The only `displayData` left is the live one in `pokemon-detail/usePokemonDetailModel.ts` → `StatsPanel.tsx`. |
| `exportMenuOpen` / `setExportMenuOpen` (Navbar.tsx) | **DONE** | 0 hits. |
| `useTranslation` import + call (SpotlightCard.tsx) | **DONE** | 0 hits in that file. |
| All 8 unused imports/bindings (`auth`, two `UserButton`, `SearchCategory`, `Link`, `summarizeChangedFields`, `megaStates`, map index `i`) | **DONE** | eslint `no-unused-vars` is down to 7 messages repo-wide, none of them these. |
| Trap 1 · `chronological-cursor.ts` (`MetricCursor`/`parseMetricCursor`/`serializeMetricCursor`) | **STILL KEEP** | Still present, still half-fixed VGC-295 scaffolding. **Do not delete.** |
| Trap 2 · `_removed` in `normalize-report.ts` | **STILL KEEP** | Now at line 105; still the rest-omit idiom, still the only thing stripping `spreadNotes`. eslint still flags it. **Do not delete.** |

**20/20 of the 16-11 mechanical batch has landed.** That whole seam is closed; this scan found no
replacement crop of unused imports, which is why the findings below are structural rather than mechanical.

---

## 2 · VGC-401 re-verification (asked for explicitly — not re-filed)

All three items **still accurate, verbatim**. Do not re-file; just unblock.

| VGC-401 item | Verified | Note |
|---|---|---|
| 1 · Delete `exportAsPdf` + `getJsPDF` cascade | ✅ `src/lib/utils/export-report.ts:99` (`exportAsPdf`), `:4` (`getJsPDF`). `exportAsPdf` has **0** own-file uses and **0** repo-wide refs — the single genuinely-dead export in the codebase. `getJsPDF`'s only caller is line 110, inside `exportAsPdf`. | Ticket's "keep `jspdf`" is correct: live via `OTSSheetModal.tsx:29` (`await import("jspdf")`). |
| 2 · Delete 3 redundant `as ShareableState` casts | ✅ Exactly three, as claimed: `src/hooks/useShareUrl.ts:98`, `:116`, `src/lib/sharing/url-codec.ts:132`. (The other `as ShareableState` hits are test files and prose comments.) | `useShareUrl.ts` is **conflict_risk: true**; `url-codec.ts` is not. |
| 3 · FAQ `HowTo` step 5 has no visible counterpart | ✅ `src/app/faq/page.tsx:127` still emits `name: "Embed in Discord or any website"`. | `src/app/faq/page.tsx` **conflict_risk: false**. |

The ticket said item 1 was blocked on PR #99 touching `export-report.ts`. That file is **not** in
`.swarm/main-changed-files.md`, so on this tree it is free.

---

## 3 · Findings

`conflict_risk: true` = the file appears in `.swarm/main-changed-files.md` (30-day `main` churn).

| # | Candidate | Kind | Evidence | Confidence | conflict_risk |
|---|---|---|---|---|---|
| 1 | **Report-template feature: `src/lib/templates.ts` + `pendingTemplateId` chain** | dead feature (unreachable UI) | `PasteInput.tsx:91-92` declares `selectedTemplate?`/`onTemplateSelect?` and **never uses either** (no template UI in the file). `HomePageClient.tsx:775-776` passes them. So `pendingTemplateId` (`useHomePage.ts:40`) can only ever be its initial `"blank"`. The effect at `useHomePage.ts:619-630` then does `getTemplate("blank")` → `tmpl.id === "blank"` → early return, every time. Result: 3 of the 4 `REPORT_TEMPLATES` (`quick`, `tournament`, `guide`) are unreachable, and `defaults.hideMatchupSlides` / `defaults.hideSpeedTier` have **no reader anywhere** (0 hits outside `templates.ts`). ~62 LOC in `templates.ts` + state, effect, 2 props, 4 plumbing lines. | **high** | `templates.ts` **false**; `PasteInput.tsx`, `useHomePage.ts`, `HomePageClient.tsx` **true** |
| 2 | **Game-result (W/L/T) feature: `onResultChange` never used by its leaf** | dead feature + dropped callback | eslint: `MatchupPlanSlide.tsx:456 'onResultChange' is defined but never used`. Full chain all live and all pointless: `GameResult` type (`useMatchupPlans.ts:7`), `gamePlan.result` field (`:13`), reducer `updateGamePlanResult` (`:266-281`), serialize (`:63`, `useHomePage.ts:269`), `SerializedGamePlanSchema.result` (`url-codec.schemas.ts:106`), `TeamReport.tsx:84,171,383`, `MatchupPlanSlide.tsx:45,147,415,441,456`, `PdfExport.tsx:153` (`={noop}`). `GamePlanSection`'s body renders **no** W/L/T control and nothing in the app ever reads `gp.result` for display (`MatchTracker.tsx:458`'s `log.result` is the separate match-log feature). | **high** | `MatchupPlanSlide.tsx`, `useMatchupPlans.ts`, `HomePageClient.tsx`, `useHomePage.ts` **true**; `TeamReport.tsx`, `url-codec.schemas.ts` **false** |
| 3 | **`syncStatus` prop chain, computed and threaded 4 files deep, never rendered** | dead plumbing | eslint: `Navbar.tsx:186 'syncStatus' is assigned a value but never used`. Declared `Navbar.tsx:68` (`syncStatus?: string`), produced `useCollaborativeSync.ts:32,203`, re-exported `useHomePage.ts:478,814`, destructured + passed `HomePageClient.tsx:120,892` — and never read in Navbar's JSX. The exported `type SyncStatus` (`useCollaborativeSync.ts:7`) also has **zero** external refs. Collaborators therefore get no sync indicator at all. | **high** | `Navbar.tsx` **false**; `useCollaborativeSync.ts`, `useHomePage.ts`, `HomePageClient.tsx` **true** |
| 4 | **`summarizeChangedFields` — `src/lib/utils/version-diff.ts:398`** | effectively dead (test-only) | 20 LOC. Own-file uses: **0**. Only refs repo-wide are its own test: `__tests__/version-diff.test.ts:10, 109, 111, 172-186`. Its last real consumer was the `HomePageClient.tsx:54` import that the 16-11 cleanup removed, which orphaned the function. Self-contained: `FIELD_LABELS`, `parseSectionKey`, `sectionKeyLabel` all stay (live via `getNavigableChanges`). Deleting it also means dropping the `describe` at `:172` and rewriting the two assertions at `:109/:111` to call `sectionKeyLabel` directly. | **high** | **false** (both file and test) |
| 5 | **`src/lib/db/migrations/add-species-column.sql` is a dead migration, and `share-flow.test.ts`'s fixture still carries the column** | dead schema step | `add-species-column.sql` adds `shares.species text[]` + GIN index; `drop-species-column.sql` (VGC-218, "no read path ever moved to the column") drops it. `ensureTable()` in `db.ts` has **no** `species` column (0 hits). The live INSERT is `share/route.ts:524` — `(id, edit_token, data, version, is_public, is_unlisted, owner_id, search_vector)`, **no species**. The only code that still creates and writes the column is the PGlite fixture in `src/app/api/share/__tests__/share-flow.test.ts:125,170,185,219`. Nothing runs these `.sql` files, so the pair reads as "add then drop" to the next operator. | **high** | `.sql` **false**; `share-flow.test.ts` **true** |
| 5b | ⚠ **Draft ticket `.swarm/new-tickets-23-11-26/09-species-column.md` has a false premise** | board hygiene | It says "a database provisioned by `ensureTable()` alone lacks a column that **the share INSERT path writes to**". It does not — see 5. The real residue is the test fixture plus the superseded migration. Correct or close the draft rather than folding `species text[]` back into `ensureTable()`, which would undo VGC-218. | **high** | n/a |
| 6 | **4 files still bypass `src/lib/utils/safe-storage.ts` and re-declare its keys** (was 10 at scan start — see note) | duplicated shared helper (CLAUDE.md: "Use for all localStorage access") | Remaining: `useWalkthrough.ts:131` `vgc-walkthrough-seen` (guarded, pure duplication); `session-id.ts:1` `vgc-session-id` (**no try/catch**); `i18n/index.ts:22` `vgc-report-lang` (**no try/catch**, read at `:53` inside the provider); `ChunkErrorReloader.tsx:27,28,52` on `sessionStorage` (**no try/catch** — and `safe-storage.ts` covers `localStorage` only, so this one needs a session-scoped helper added first). Each key already exists in `STORAGE_KEYS`, so the literal lives in two places. `localStorage.getItem` throws `SecurityError` with site data blocked, which is exactly what the helper was written to swallow. | **high** (duplication) / **med** (the throw is a latent bug) | `useWalkthrough.ts` **true**; other three **false** |
| 7 | **`hiddenSlides` destructured but unused — `src/hooks/useSlideSystem.ts:34`** | dead parameter | eslint `no-unused-vars`. The hook uses the `isHidden` predicate instead. Drop the binding, the `hiddenSlides: Set<string>` field at `:13`, and the argument at `useHomePage.ts:489`. | **high** | `useSlideSystem.ts` **false**; `useHomePage.ts` **true** |
| 8 | **Unused `eslint-disable` directive — `src/app/champions/[pokemon]/opengraph-image.tsx:110`** | dead directive | The repo's only eslint *parse-level* message: "Unused eslint-disable directive (no problems were reported from '@next/next/no-img-element')". Trivial, but it is the one thing between this repo and a clean `--report-unused-disable-directives`. | **high** | **true** |
| 9 | **~25 exports whose only consumer is their own module** | over-export (not dead code) | Zero external refs but ≥1 own-file ref, so dropping the `export` keyword is safe and dropping the symbol is not. Values: `flushServerEvents` (posthog-server.ts:56 — called by `captureServerEvent`), `generateCsrfToken` (csrf.ts:17 — called by `setCsrfCookie`), `isCalcCategory` (calc-category.ts:21), `replaceSpeciesInBlock` (paste-edit.ts:59), `OG_IMAGE_STYLE` + `ogImageEnabled` (og-image.ts:24,38), `USAGE_SAMPLE_LIMIT` (species-spreads.ts:348), `BLOG_BASE_PATH` + `SITE_ORIGIN` (blog-posts.ts:18,19), `REPORT_TEMPLATES` (templates.ts:13), `CHAMPIONS_MB_DEX` + `CHAMPIONS_MC_DEX` (champions-dex.ts:296,318 — internal to `getChampionsDex`), `SerializedGamePlanSchema` + `SerializedMatchupPlanSchema` (url-codec.schemas.ts:104,110), `parseSectionKey` + `sectionKeyLabel` + `sectionKeySlide` (version-diff.ts:83,119,148). Types: `PdfExportProps`, `Defensive/OffensiveCoverage*`, `TeamCombination`, `HowToStep`, `SportsEventData`, `BreadcrumbItem`, `FAQItem`, `DraftSaveResult`, `FilterState`, `GamePlanSlots`, `SyncStatus`, `DamageCalcsMap`, `ViewMode`, `ChangelogItem`, `SearchVectorFields`, `LegalitySeverity`, `NatureData`, `Move*`, `Blog*`, `AccentTheme`, `NotificationType`, `Spread*`, `PurgeStatements`, `ThreatCell`, `SetIfAbsentResult`, `SpeedTierForm`, `ImportSource`, `GlobalFieldKey`, `RelativeTimeOptions`, `EffectiveTyping`, `EffectiveForm`, `ProgressiveSpriteUrls`, `PrivateField`, `DexSubsetMegaStone`, `DiscordEmbed`/`DiscordWebhookEnv`/`EnvLike`. | **low** (as an action — the diff is wide, the benefit is cosmetic, and exported lib types are arguably deliberate API) | mixed |

### Checked and clean — no finding

- **Dependencies: zero unused.** All 32 runtime deps resolve to real imports. `jsdom` has 0 `import`s but is live via ~10 `// @vitest-environment jsdom` pragmas (`vitest.config.ts` sets no global environment). `jspdf` stays even after VGC-401 item 1 (`OTSSheetModal.tsx:29`). `cheerio`, `tweetnacl`, `qrcode`, `web-push`, `vanilla-cookieconsent`, the 4 OpenTelemetry packages and `@electric-sql/pglite` each have ≥1 real import.
- **Dead routes: none.** All 58 `route.ts` files are reachable. The 7 with no in-repo string match are correctly live: `/api/bot`, `/api/webhooks/{clerk,linear,posthog}` (external callers), `/api/migrate` (manual admin), and `/api/quick-share/[id]/claim`, `/api/share/[id]/{collaborators,fork,versions,versions/[version]}` (template-literal call sites — verified individually in `ClaimQuickShare.tsx:12`, `CollaboratorPanel.tsx:52,116,148`, `useShareUrl.ts:517`, `VersionHistoryPanel.tsx:45,93`, `HomePageClient.tsx:343`). All 4 crons match `vercel.json`.
- **Orphan files: none.** Every non-entry-point module under `src/` has ≥1 importer. Two near-misses worth recording so they are not re-flagged: `src/lib/i18n/index.ts` is imported as `@/lib/i18n` (directory index), and `src/lib/data/__validate-mega-coverage.ts` is imported by `src/instrumentation.ts:14` and by `__tests__/champions-dex.test.ts` — its own docstring tells you where to look. Both **live**.
- **`public/`: every one of the 17 assets is referenced**, screenshots included (via `manifest.json`).
- **Sprite components are consolidated.** No local `<img>` fallback chains survive; `DashboardSprite.tsx` is a 4-line wrapper over `FallbackSprite`. The two `onError` handlers in `dashboard/profile/page.tsx` are user-supplied *avatars*, not sprites. The two `og-sprite.ts` files are not duplicates (`champions/[pokemon]/og-sprite.ts` is a 12-line slug→dataKey mapper).
- **Other shared helpers are fully adopted.** `useRandomAccent` in 12 call sites with **zero** inline `applyRandomAccent` effects left. `STRICT_SHARE_ID_RE`/`ShareIdSchema` in 8 files, zero local id regexes in `src/app/api`. `clerkDisplayName` in 8. `readJsonBody` in 19 vs 4 raw `request.json()` — and those 4 are deliberate: three are `.catch(() => null)` on routes that branch on a null body (`user/collaborations/route.ts:72`, `share/[id]/collaborators/route.ts:95,207`) and one needs the raw text for signature verification (`webhooks/posthog/route.ts:277`).

---

## 4 · DO-NOT-DELETE traps

Three. The first is new and is the dangerous one.

### Trap A (NEW) · `removeOgImages` — `src/app/api/cleanup/route.ts:55`. **eslint says it is unused. eslint is wrong.**

```
@typescript-eslint/no-unused-vars  src/app/api/cleanup/route.ts:55:11
  'removeOgImages' is assigned a value but never used.
```

It is awaited **twice** — `:93` (trash purge) and `:119` (stale-anonymous purge). Verified by direct line
read, not just grep. The warning is an analysis artifact (the arrow function shadows `purged` from the
enclosing scope at `:56`). An agent clearing `npm run lint` output by deletion would silently reintroduce
**VGC-392**: public `og/<id>.png` blobs left serving forever with no row and no Redis pointer left to find
them. The comment block at `:42-54` says exactly this. **Keep.** If the warning is annoying, silence it
with a scoped `// eslint-disable-next-line` and a pointer to VGC-392 — do not touch the code.

### Trap B · `src/lib/explore/chronological-cursor.ts` — **KEEP** (re-confirmed)

`MetricCursor` (`:36`), `ChronologicalCursor` (`:27`), `parseMetricCursor`, `serializeMetricCursor` still
read as unused because the SQL half of VGC-295 is unwritten. The file header still carries
`VGC-295 IS ONLY HALF-FIXED. DO NOT ASSUME THE BUG IS GONE.` The file is **conflict_risk: true** and is not
on any list below.

### Trap C · `_removed` — `src/lib/utils/normalize-report.ts:105` — **KEEP** (re-confirmed)

`const { spreadNotes: _removed, ...rest } = data;` is *how* `spreadNotes` is stripped. eslint flags it;
deleting it leaks `spreadNotes` back into every normalized report. **conflict_risk: true.**

Also note, for completeness: `__resetDatabaseUnavailableWarning` (db-availability.ts:39),
`__resetFeaturedTeamsBatch` (featured-teams.ts:240), `clearOgSpriteMemo` and `ogSpriteMemoBytes`
(og-sprite.ts:126,133) have no own-file use and only test refs. They are **deliberate test seams** —
`__`-prefixed or memo introspection. Not dead. Keep.

---

## 5 · Safe to delete tonight

High confidence, mechanically verifiable, and **every file is `conflict_risk: false`**. Total ~95 LOC.

| Do | Where | Why it is safe |
|---|---|---|
| 1 | `exportAsPdf` + `getJsPDF` — `src/lib/utils/export-report.ts:99-119` and `:4-7` (~28 LOC) | VGC-401 item 1, re-verified: 0 refs including tests. Keep the `jspdf` dep. |
| 2 | 3 × `as ShareableState` — `src/lib/sharing/url-codec.ts:132`, and `src/hooks/useShareUrl.ts:98,116` | VGC-401 item 2. **Caveat: `useShareUrl.ts` is conflict_risk: true** — if the budget is one file, take `url-codec.ts:132` alone. |
| 3 | `summarizeChangedFields` — `src/lib/utils/version-diff.ts:398-416`, plus its `describe` at `__tests__/version-diff.test.ts:172-188` and the import at `:10` (~20 LOC + test) | Finding 4. Rewrite the two assertions at `:109/:111` to call `sectionKeyLabel` directly rather than deleting them. |
| 4 | `hiddenSlides` — drop the binding at `src/hooks/useSlideSystem.ts:34` and the field at `:13` | Finding 7. `isHidden` already carries the behaviour. The caller argument at `useHomePage.ts:489` goes too (that file is conflict_risk: true — a one-token removal). |
| 5 | `src/lib/db/migrations/add-species-column.sql` | Finding 5. Superseded by `drop-species-column.sql` in the same folder; nothing executes either. Leave the `drop-` file as the record. |
| 6 | The unused `eslint-disable` at `src/app/champions/[pokemon]/opengraph-image.tsx:110` | Finding 8. **conflict_risk: true**, one line — skip if the file is claimed. |

**Explicitly NOT on this list**, because each is a judgement call, not a cleanup: findings 1, 2 and 3 (the
three dead feature chains — somebody has to decide *ship or remove*), finding 6 (behaviour-visible, wants
the `ui-checklist-reviewer`), finding 9 (wide cosmetic diff), and all three traps.

Gate for any of the above: `node scripts/check.mjs` (cold `tsc`, as CLAUDE.md requires).

---

## 7 · Concurrency note — the tree moved under this scan

`git status` at hand-off shows **43 modified and 7 new `src/` files** that are not mine (this agent wrote
only this report). Sibling swarm agents are editing live, so every line number above was read from the
working tree during the scan and may have drifted. Two confirmed drifts, both re-verified at hand-off:

- **Finding 6 shrank from 10 files to 4** — six were migrated to `safe-storage` mid-run. Row 6 and the
  recommendation are already corrected for this.
- **VGC-401 item 3 is still open** — `src/app/faq/page.tsx` is modified by a sibling, but
  `"Embed in Discord or any website"` is still emitted, so the finding stands.

Files in the safe-to-delete shortlist that a sibling is already touching: `src/app/api/cleanup/route.ts`
(Trap A — make sure whoever is in there has not "fixed" the `removeOgImages` warning by deleting it),
`src/app/api/share/__tests__/share-flow.test.ts` (finding 5) and `src/app/faq/page.tsx`. Re-grep each
candidate before editing.

---

## 6 · Recommendations

**Finding 1 — report templates.** 3 of 4 templates are unreachable and `hideMatchupSlides`/`hideSpeedTier`
have no reader at all. Prefer *remove*: `src/lib/templates.ts`, `pendingTemplateId` + the effect at
`useHomePage.ts:619-630`, the two props at `PasteInput.tsx:91-92` and the two at `HomePageClient.tsx:775-776`.
Keep `templateId` in `ShareableState`/`url-codec.schemas.ts`/`normalize-report.ts` — old shares may carry it
and dropping a serialized field is the riskier half. Three of the four files are conflict_risk: true, so
land it after the current `main` churn settles.
`TICKET: Report templates are unreachable — PasteInput ignores onTemplateSelect, so 3 of 4 REPORT_TEMPLATES can never apply | priority: Medium | confidence: high`

**Finding 2 — game result (W/L/T).** The leaf `GamePlanSection` destructures `onResultChange` and renders no
control, so `gamePlan.result` can never be set by a user, yet the reducer, the serializer and the Zod schema
all carry it. This is the one finding that is arguably a *bug* rather than dead code — a tournament report
tool that stores a per-game result nobody can enter. Decide: add the W/L/T control in `GamePlanSection`
(the natural fix — `MatchupPlanSlide.tsx` is already churning on `main`), or delete `onResultChange`,
`updateGamePlanResult`, the prop at `TeamReport.tsx:84` and the `noop` at `PdfExport.tsx:153`, keeping the
schema field for back-compat.
`TICKET: GamePlanSection ignores onResultChange — the whole W/L/T game-result chain is unreachable | priority: Medium | confidence: high`

**Finding 3 — `syncStatus`.** Computed by `useCollaborativeSync`, threaded through two hooks and
`HomePageClient` into a declared `Navbar` prop that is never rendered. Collaborative editing ships with no
sync indicator. Render it in Navbar (small UI win, needs `ui-checklist-reviewer`) or delete the prop, the
`SyncStatus` export and the three plumbing lines. `Navbar.tsx` itself is conflict_risk: false.
`TICKET: syncStatus is threaded four files deep into Navbar and never rendered — show it or remove the chain | priority: Medium | confidence: high`

**Finding 4 — `summarizeChangedFields`.** Orphaned by the 16-11 cleanup that removed its only import.
`TICKET: Delete summarizeChangedFields in version-diff.ts — orphaned when HomePageClient dropped the import | priority: Low | confidence: high`

**Findings 5 + 5b — species column.** Delete `add-species-column.sql`; strip `species` from the
`share-flow.test.ts` PGlite fixture so it mirrors `ensureTable()`; and correct draft ticket
`09-species-column.md`, whose premise ("the share INSERT path writes to it") is false — `share/route.ts:524`
writes no such column and VGC-218 deliberately dropped it.
`TICKET: Drop the superseded add-species-column migration and the species column from the share-flow PGlite fixture | priority: Low | confidence: high`

**Finding 6 — safe-storage bypass.** ⚠ **Partly fixed during this run by a sibling agent** (see the note in
§7): `SwipeHint`, `InstallPrompt`, `WhatsNewModal`, `CommentSection`, `StatColorNote` and
`BrowserPushSettings` are now on `safe-storage` with zero raw `localStorage` calls. **Four holdouts remain**:
`useWalkthrough.ts`, `session-id.ts`, `i18n/index.ts` and `ChunkErrorReloader.tsx`. Migrate the first three
to `readStorage`/`writeStorage` + `STORAGE_KEYS`, changing **no key string**. `ChunkErrorReloader` is
`sessionStorage`, which `safe-storage.ts` does not cover — either add a session-scoped pair to that module
or wrap its three calls in try/catch. Three of the four files are conflict_risk: false.
`TICKET: Four files still bypass safe-storage.ts (useWalkthrough, session-id, i18n/index, ChunkErrorReloader); three can throw with site data blocked | priority: Medium | confidence: high`

**Finding 7 — `useSlideSystem` dead param.**
`TICKET: Drop the unused hiddenSlides option from useSlideSystem | priority: Low | confidence: high`

**Finding 8 — unused eslint-disable.**
`TICKET: Remove the unused eslint-disable in champions opengraph-image and turn on --report-unused-disable-directives | priority: Low | confidence: high`

**Finding 9 — over-exports.** Recording the list for completeness; I do not recommend acting on it. The
diff is wide, it touches ~40 files for no runtime or bundle benefit, and several of these types are
plausibly intentional library surface. Revisit only if `knip` or a similar tool is adopted so it can be
enforced rather than hand-maintained.
`TICKET: Consider narrowing ~25 module-internal exports to file scope (tool-enforced, not by hand) | priority: Low | confidence: low`

**Trap A — protect `removeOgImages`.**
`TICKET: removeOgImages in cleanup/route.ts is a false eslint no-unused-vars positive — annotate it so no one deletes it and reopens VGC-392 | priority: High | confidence: high`
