# C1 · Dead-code scan — 2026-12-28

**Read-only.** No file under `src/` was created, edited or deleted. This report is the only write.

**Tree:** branch `swarm-nightly-2026-12-28`, cut from `main` @ `5a97c95`
("Release 2026-12-25: dev to production — UI/UX redesign, verify skill and docs").
Working tree clean apart from `.swarm/`.

**Prior reports read first:** `.swarm/c1-dead-code-14-12-26.md` and `.swarm/c1-dead-code-07-12-26.md`
(`21-12-26` does not exist — the 21-12 run's output is PR #105, still open, with no C1 report file).

**Conflict list read:** `.swarm/main-changed-files.md` (58 entries). `conflict_risk: true` below = the file
appears on that list.

**Method.** 873 raw export sites parsed → 718 named exports after excluding App-Router conventional
exports (`metadata`, `generateMetadata`, `generateStaticParams`, `dynamic`, `runtime`, `revalidate`,
`viewport`, `default`, the HTTP verbs, `alt`/`size`/`contentType`). Each was word-boundary-matched across
`src/ cypress/ scripts/` and bucketed into **prod / test / own-file** refs, so "unused symbol" is kept
separate from "redundant `export` keyword". Plus: module-reachability (import-specifier graph, `@/`
alias-resolved, dynamic `import()` included), 59 API routes + 26 pages traced to callers (template-literal
call sites resolved by hand), JSX-render check on all 199 PascalCase `.tsx` exports, props-declared-but-unread
scan, i18n key sweep across all 7 locales, `STORAGE_KEYS`/`SESSION_STORAGE_KEYS`/`STORAGE_KEY_BUILDERS`
registry sweep, 53 CSS custom properties, 25 runtime deps, 14 `public/` entries, and a full
`eslint --format json` pass over `src/`.

---

## Headline

**The 14-12 backlog landed almost in full, and the classic dead-export seam is now empty: zero exports in
`src/` have no reference anywhere.** Zero orphan modules, zero dead routes, zero orphan components, zero
unused dependencies, zero unreferenced `public/` assets, zero unread CSS tokens, and `eslint`
`no-unused-vars` is down to 4 messages — three `_`-prefixed placeholders in tests plus the deliberate
`_removed` idiom.

**What is new is a different shape: the Dec 25 release left residue behind it, and the M-D rotation left a
stale M-C reference inside the test suite.** The highest-value finding is not a deletable symbol — it is
`getRegMCMegasWithSprites`, kept alive only by three test files that *should* be asserting against the
M-D set production actually ships, which quietly narrows the coverage guarding the new M-D Megas.

Numbers: 555 `.ts/.tsx/.mts` in `src/` (179 test files) · 718 exports scanned · 59 API routes · 26 pages ·
280 i18n keys × 7 locales in exact parity · 37 total eslint messages.

---

## 1 · Previously reported — now resolved (do NOT re-report)

Reconciles `14-12-26` and `07-12-26`.

| Prior finding | Status | Evidence |
|---|---|---|
| **VGC-401 item 1 — `exportAsPdf` + `getJsPDF`** (14-12 §5 row 1, 07-12 F-1/F-2) | **DONE** | `rg -n -w exportAsPdf src cypress scripts` → one hit, a tombstone comment at `src/lib/utils/export-report.ts:90`. `getJsPDF` likewise → `:93`. `jspdf` correctly kept for `OTSSheetModal.tsx`. |
| **VGC-401 item 2 — 3 × redundant `as ShareableState`** | **DONE (resolved as "keep, justified")** | The three casts remain (`url-codec.ts:132`, `useShareUrl.ts:98,116`) but `useShareUrl.ts:72-89` is now a docblock explaining they narrow `safeParse` output on a fail-closed path. Not redundant; correctly closed. |
| **VGC-401 item 3 — FAQ `HowTo` step 5 had no visible counterpart** | **DONE** | `src/app/faq/__tests__/howto-schema.test.tsx` now pins both that the schema renders *and* that step 5's embed sentence is visible. |
| **Finding 5 + 5b — `add-species-column.sql` + `species` in the PGlite fixture** | **DONE** | `src/lib/db/migrations/` is down to 3 files; `add-species-column.sql` is gone. `share-flow.test.ts:170-172` now carries the inverse assertion `expect(columns).not.toContain("species")`. |
| **Finding 6 — 4 files bypassing `safe-storage.ts`** | **DONE** | `rg "localStorage\.|sessionStorage\."` over non-test `src/` returns only `layout.tsx:97` (the deliberate inline anti-FOUC script, which reads `STORAGE_KEYS.*` interpolated) and `useHomePage.ts:346-368` (a legitimate `localStorage.length` enumeration). A `SESSION_STORAGE_KEYS` registry was added for the `ChunkErrorReloader` case. |
| **Trap A — `removeOgImages` false eslint positive** | **DONE** | No longer reported by eslint at all; the analysis artifact is gone. VGC-392 protection intact. |
| **76 dead i18n keys** (23-11 batch) | **DONE, and holding** | 280 keys in each of the 7 locale files, exact parity. Only 3 dead keys remain — see NEW-2. |
| **Trap B — `chronological-cursor.ts`** | **Resolved upstream** | `parseMetricCursor`/`serializeMetricCursor` are genuinely live in `src/app/api/explore/route.ts`. Only the `ChronologicalCursor`/`MetricCursor` *types* are module-internal now (over-export, not dead). |

**8 of 9 actionable 14-12 items landed.** This is the second consecutive run where the mechanical seam came
back empty, which is why everything below is either new residue or a judgement call.

---

## 2 · Findings, ranked by value

### NEW-1 · `getRegMCMegasWithSprites` is test-only, and two of its three test callers are asserting against the wrong regulation — **highest value**

**Confidence: high.** `conflict_risk: false` for every file to be touched.

- `src/lib/data/mega-pokemon.ts:1083` — `export function getRegMCMegasWithSprites()`
- `src/lib/data/mega-pokemon.ts:991` — `export function getRegMCMegas()` (its only caller is line 1084, inside the above)

**Evidence.**

```
$ rg -n -w "getRegMCMegasWithSprites" src cypress scripts
src/lib/data/mega-pokemon.ts:1083:export function getRegMCMegasWithSprites(): MegaPokemonEntry[] {
src/app/champions/[pokemon]/__tests__/generate-static-params.test.ts:13,42
src/app/champions/[pokemon]/__tests__/og-sprite.test.ts:2,23
src/lib/data/__tests__/featured-teams.test.ts:26,100,159,172
```

Zero production callers. `getRegMCMegas` has exactly one caller (line 1084). Production builds every public
Champions surface from the **M-D** set instead:

```
$ rg -n -w "getRegMDMegasWithSprites" src --glob '!**/__tests__/**'
src/lib/data/featured-teams.ts:3,153
src/app/sitemap.ts:4,39
src/app/champions/[pokemon]/page.tsx:3,26,150
```

and `mega-pokemon.ts:1087-1093` says so explicitly: *"This is the set the public /champions surfaces build
from — index grid links, generateStaticParams, relatedMegas, and the sitemap."*

**Why this is more than an unused export — two of the three tests are now wrong:**

1. **`src/lib/data/__tests__/featured-teams.test.ts:100,159,172`.** Production `fetchBatch()`
   (`src/lib/data/featured-teams.ts:153`) batches over `getRegMDMegasWithSprites()`. The test batches over
   `getRegMCMegasWithSprites()` and comments it *"Every statically generated page, exactly as the build
   renders them"* — which is no longer true; it is the M-C subset. The sharpest break is `:172`:
   ```
   const batchKeys = new Set(getRegMCMegasWithSprites().map((m) => m.dataKey));
   ```
   This builds the "what's in the batch" set from M-C, so the six M-D-only Megas (`latias-mega`,
   `latios-mega`, `heatran-mega`, and the three Tatsugiri forms, `mega-pokemon.ts:999-1003`) look *outside*
   the batch to the test while actually being *inside* it in production. The "falls back to a single query
   for an on-demand Mega outside the batch" case is therefore no longer testing what it claims.
2. **`src/app/champions/[pokemon]/__tests__/og-sprite.test.ts:23`.** The test *"never emits a
   mega-prefixed sprite name for any published Mega guide"* iterates `getRegMCMegasWithSprites()`, but the
   published guides come from `getRegMDMegasWithSprites()` (`page.tsx:26`). The six M-D-only Megas are
   unguarded — and the Tatsugiri forms are precisely the awkward case, needing the joined
   `tatsugiri-curlymega` / `-droopymega` / `-stretchymega` slugs hand-mapped in
   `src/lib/utils/sprite-slug.ts:41-44`. The mappings exist today, so extending the test passes; but
   nothing currently stops a future rotation or a slug-table edit from silently 404-ing the og:image on
   the newest Megas — the exact failure class this file was written for.
3. **`generate-static-params.test.ts:42` is fine** — it was correctly updated and now has separate M-A,
   M-C *and* M-D assertions (`:35`, `:42`, `:49`), deliberately keeping the older regs as VGC-258
   regression anchors. That one usage justifies keeping the helper.

**Safe to act?** Yes, and the action is *not* deletion. Repoint `og-sprite.test.ts:23` and
`featured-teams.test.ts:100,159,172` to `getRegMDMegasWithSprites()`, and keep
`getRegMCMegasWithSprites` for the `generate-static-params.test.ts` superset anchor (same role
`getRegMAMegasWithSprites` plays — that one is also prod-free, its only `src/app` "hit" being a prose
comment at `page.tsx:23`). Expect `featured-teams.test.ts:101`'s `toBeGreaterThan(50)` to still hold.
`getRegMCMegas` can then drop its `export` keyword.

---

### NEW-2 · 3 i18n keys × 7 locales (21 lines) orphaned by the Dec 25 redesign

**Confidence: high.** `src/lib/i18n/translations/en.ts` is **conflict_risk: true**; the other six locale
files are **false**.

| Key | en.ts line | Value |
|---|---|---|
| `appSubtitle` | `en.ts:5` | "Build, share, and discover competitive Pokemon team reports" |
| `appInputHint` | `en.ts:8` | "Import any PokéPaste or PokeBin URL, rental code, or Showdown export to get started" |
| `builtBy` | `en.ts:16` | "Built by" |

**Evidence.** All 280 keys in `en.ts` were matched word-boundary across every non-translation `.ts/.tsx` in
`src/ cypress/ scripts/`. Exactly these 3 return zero hits; a repo-wide `rg -n -w <key>` returns only the 7
locale declarations each. No dynamic access path exists: `src/lib/i18n/index.ts:77-85` is a `Proxy` whose
`get` trap is keyed on the literal prop name and enumerates nothing, so a key with no `t.<name>` call site
is unreachable by construction.

**Provenance (this is why it is NEW).** `git log -S"t.appSubtitle"` names `5a97c95` — the Dec 25 release
itself — as the commit that removed the last consumer. Before it, `appSubtitle` was read by the homepage
hero that the UI/UX redesign replaced. The keys were left behind.

**Safe to delete?** Yes — 21 lines, no code change, parity preserved (remove the same 3 from all 7 files).
Coordinate on `en.ts` only.

---

### NEW-3 · `STORAGE_KEYS.championsBannerDismissed` is a dead registry entry — same release

**Confidence: high.** `src/lib/utils/safe-storage.ts` **conflict_risk: false**;
`src/components/input/PasteInput.tsx` (the former consumer) **conflict_risk: true**.

- `src/lib/utils/safe-storage.ts:40` — `championsBannerDismissed: "vgc-champions-banner-dismissed"`

**Evidence.** A sweep of all 25 `STORAGE_KEYS` entries for a `STORAGE_KEYS.<name>` access site outside
`safe-storage.ts` leaves exactly one unreferenced. `SESSION_STORAGE_KEYS` (2) and `STORAGE_KEY_BUILDERS`
(6) are fully referenced.

```
$ rg -n -i "championsBanner|champions-banner-dismissed"
src/lib/utils/safe-storage.ts:40          (the declaration)
src/lib/utils/__tests__/safe-storage.test.ts:138   (registry snapshot)
```

```
$ git grep -n "STORAGE_KEYS.championsBannerDismissed" 5a97c95^ -- src
5a97c95^:src/components/input/PasteInput.tsx:148  setChampionsBannerDismissed(readStorage(...) === "1")
5a97c95^:src/components/input/PasteInput.tsx:152  writeStorage(STORAGE_KEYS.championsBannerDismissed, "1")
```

The Dec 25 redesign removed the Champions banner from `PasteInput`; the registry entry survived it.

**Safe to delete?** Yes, with one caveat worth stating out loud: this is the one category where
`safe-storage.ts`'s own header rule ("Never rename a value") does *not* apply — we are removing a key no
code reads, not renaming one. Users who dismissed the old banner keep an inert
`vgc-champions-banner-dismissed` string in localStorage, which is harmless. Drop the line at `:40` and the
snapshot line at `safe-storage.test.ts:138` together, or the registry test fails.
**Alternative, if the banner is coming back in a later redesign pass: leave it and add a one-line comment
saying so** — the prior run's §3 showed this registry is easy to misread in the other direction.

---

### NEW-4 · `applyAccentTheme` writes two CSS custom properties nothing reads — ⚠ **FIXED BY A SIBLING AGENT DURING THIS SCAN; recorded for the record only**

> **Status at hand-off: RESOLVED, not actionable.** See §7. A sibling swarm agent rewrote
> `src/lib/accent-themes.ts` mid-run (41+/20-). `applyAccentTheme` now writes only `--accent`,
> `--accent-light` and `--accent-surface`, each mode-aware (`:85-90`), and `random-accent.ts:121-122`
> actively `removeProperty`s the two dead hooks. New assertions pin it:
> `random-accent.test.ts:158-160` (`GLOBALS_CSS` must not contain `var(--accent-dark`) and
> `accent-contrast.test.ts:337`. **The underlying dark-mode bug this finding pointed at was fixed too, not
> just the dead lines.** Ticket candidate 3 below is therefore withdrawn — do not file it.
> The description below is the state as first scanned.

**Confidence: high (as scanned).** `src/lib/accent-themes.ts` **conflict_risk: false**.

- `src/lib/accent-themes.ts:74` — `root.style.setProperty("--accent-dark", theme.darkAccent)`
- `src/lib/accent-themes.ts:75` — `root.style.setProperty("--accent-surface-dark", theme.darkSurface)`

**Evidence.** All 53 CSS custom properties declared in `src/app/globals.css` are read via `var()` somewhere
— but these two are not declared there, they are written only from JS:

```
$ rg -n -- "--accent-dark|--accent-surface-dark" src
src/lib/accent-themes.ts:52      (the docblock, naming the bug)
src/lib/accent-themes.ts:74,75   (the two writes)
```

Zero `var(--accent-dark)` / `var(--accent-surface-dark)` anywhere in `globals.css` or any component. Pure
write-only code.

**Context — not a blind deletion.** The function itself is **live** (`ThemePicker.tsx:3` and
`dashboard/profile/page.tsx:8`), and `accent-themes.ts:50-61` already documents the surrounding defect:
`applyAccentTheme` pins the *light* accent inline in both modes, so a picked theme shows the wrong accent in
dark mode and is lost on the next toggle. These two dead writes are the vestige of the dark half that was
never wired. Deleting them alone is safe (2 lines, no behaviour change — they are read by nothing), **but it
also deletes the breadcrumb**. Prefer fixing the real bug by routing through the
`--random-accent-*` + `:root[data-dark-mode][data-random-accent]` mechanism that `random-accent.ts` already
implements, which is exactly what the docblock recommends. Note this is `accent-themes.ts`, **not** the
known-intentional `applyRandomAccent` in `random-accent.ts`.

---

### STILL-UNFIXED-1 · Report-template feature remains unreachable (14-12 finding 1)

**Confidence: high.** Re-verified line-by-line on this tree; line numbers have drifted.

- `src/components/input/PasteInput.tsx:94-95` declares `selectedTemplate?` / `onTemplateSelect?` and
  **never references either again**. My props scan over every `*Props` interface in `src/**/*.tsx` found
  exactly these two as declared-and-never-read, repo-wide:
  ```
  $ rg -n "selectedTemplate|onTemplateSelect|template" src/components/input/PasteInput.tsx
  94:  selectedTemplate?: string;
  95:  onTemplateSelect?: (id: string) => void;
  ```
- `src/components/home/HomePageClient.tsx:798-799` passes both.
- `src/hooks/useHomePage.ts:40` initialises `pendingTemplateId` to `"blank"`; nothing can ever change it,
  because the only setter travels to `PasteInput` as `onTemplateSelect`.
- The effect at `src/hooks/useHomePage.ts:618-630` therefore always hits
  `if (!tmpl || tmpl.id === "blank") return;` and returns.
- Consequence: 3 of the 4 `REPORT_TEMPLATES` (`quick`, `tournament`, `guide`) are unreachable, and
  `defaults.hideMatchupSlides` / `defaults.hideSpeedTier` have **no reader anywhere** —
  `rg -n -w "hideMatchupSlides|hideSpeedTier" src` returns only the 8 declaration sites inside
  `templates.ts`.

`conflict_risk`: `templates.ts` **false**, `useHomePage.ts` **false**, `PasteInput.tsx` **true**,
`HomePageClient.tsx` **true**. Still a ship-or-remove decision, not a cleanup; see §4.

---

### STILL-UNFIXED-2/3/4 · Three items triaged to "keep, documented" rather than fixed

All three were 14-12 findings. None was deleted; each gained an explanatory comment instead, which is a
defensible outcome — recording them so the next run does not re-discover them as fresh:

| Item | Where | What changed since 14-12 |
|---|---|---|
| `onResultChange` / the W/L/T game-result chain | `src/components/report/MatchupPlanSlide.tsx:441` declared, `:415` passed, `:456-458` now a comment: *"no win/loss/tie control consumes it yet (**VGC-370**)"* | Ticketed as VGC-370 and left undestructured on purpose. eslint no longer flags it. **conflict_risk: true.** |
| `syncStatus` prop chain | `src/components/layout/Navbar.tsx:68` declared, `:186-187` now a comment: *"stays in NavbarProps (callers pass it) but is not yet rendered anywhere"* | Same treatment; still threaded from `useCollaborativeSync.ts:32,203` → `useHomePage.ts:478,815` → `HomePageClient.tsx:126,916`. Collaborators still get no sync indicator. `Navbar.tsx` **conflict_risk: false**. |
| `hiddenSlides` hook option | `src/hooks/useSlideSystem.ts:13` field, `:32-34` now a comment: *"visibility is read via isHidden… left undestructured"* | Still a dead parameter threaded from `useHomePage.ts`. 3 touch points. **conflict_risk: false.** |

### STILL-UNFIXED-5 · `summarizeChangedFields` — `src/lib/utils/version-diff.ts:398`

**Confidence: high.** **conflict_risk: false** (both the module and its test). Unchanged from 14-12
finding 4 and 07-12 F-3: `prod=0, test=7, own=0`. Still the *only* test-only export in the repo that is
neither a `__`-prefixed test seam, a memo-introspection hook, nor the known-intentional
`applyRandomAccent`. Deleting it means deleting the `describe` at `__tests__/version-diff.test.ts:172-188`
and repointing the two assertions at `:109/:111` to `sectionKeyLabel`. ~20 LOC + test. Needs a human nod
because it discards coverage.

### STILL-UNFIXED-6 · Unused `eslint-disable` — `src/app/champions/[pokemon]/opengraph-image.tsx:110`

**Confidence: high.** **conflict_risk: false this run** (14-12 listed it as true; the file is not on the
current `main-changed-files.md`). The repo's only parse-level eslint message:
*"Unused eslint-disable directive (no problems were reported from '@next/next/no-img-element')"*. One line;
it is the single blocker to turning on `--report-unused-disable-directives`.

### STILL-UNFIXED-7 · 78 module-internal over-exports (was ~25 at 14-12)

**Confidence: high as an observation, low as an action.** Zero external refs but ≥1 own-file ref, so the
`export` keyword could be dropped but the symbol could not. The count grew from ~25 to 78 — partly a
stricter scan, partly real drift from the release. Representative values: `flushServerEvents`
(`posthog-server.ts:56`), `generateCsrfToken` (`csrf.ts:17`), `isCalcCategory` (`calc-category.ts:21`),
`replaceSpeciesInBlock` (`paste-edit.ts:59`), `ogImageEnabled` (`og-image.ts:38`), `USAGE_SAMPLE_LIMIT`
(`species-spreads.ts:348`), `BLOG_BASE_PATH`/`SITE_ORIGIN` (`blog-posts.ts:18,19`), `REPORT_TEMPLATES`
(`templates.ts:13`), `CHAMPIONS_MB_DEX` (`champions-dex.ts:310`), `getRegMCMegas`
(`mega-pokemon.ts:991`), `MAX_TEAM_LINK_BYTES` (`team-links.ts:49`), `UTM_KEYS` (`utm.ts:10`), plus ~55
exported types. **Still not worth acting on by hand** — ~45 files for zero runtime or bundle benefit, and
exported lib types are plausibly intentional API surface. Revisit only behind a tool (`knip`) that can
enforce it.

---

## 3 · Checked and clean — no finding

- **Dead exports: zero.** All 718 named exports in `src/` have ≥1 reference. This is the first run with a
  completely empty bucket.
- **Orphan modules: zero.** Every non-entry-point module under `src/` has an importer. One near-miss worth
  recording so it is never re-flagged: **`src/proxy.ts`** has no importer and matches no older
  `middleware.ts` convention — it is **Next.js 16's renamed middleware entry point** (confirmed: no
  `src/middleware.ts` exists, and the file default-exports `clerkMiddleware(...)` with a `config.matcher`).
  **Live. Do not delete.**
- **Dead routes: zero.** 59 API routes and 26 pages, all reachable. Four have no literal in-repo match and
  all four are correctly live: `/api/bot`, `/api/webhooks/clerk`, `/api/webhooks/posthog` (external
  callers) and — **new since 14-12** — `/api/pokebin`, reached through the template literal
  `` fetch(`/api/${link.kind}?url=…`) `` at `src/lib/utils/team-links.ts:38`, where `link.kind` is
  `"pokepaste" | "pokebin"`. All 4 crons still match `vercel.json`.
- **Orphan components: zero.** All 199 PascalCase `.tsx` exports checked against `<Name` and
  `createElement(Name`. The 22 that never appear as a JSX tag are all types or constants, not components.
  Two deliberate near-misses: `FormPreview` is a **context object** rendered as `<FormPreview.Provider>`
  (`HomePageClient.tsx:997`), and `FormSelector` is the actual component that file exports.
- **Dependencies: zero unused.** All 25 runtime deps resolve to a real import or a config reference.
- **`public/`: all 14 entries referenced**, `screenshots/` included (via `manifest.json`).
- **CSS: all 53 custom properties in `globals.css` are read via `var()`.** The only write-only properties
  in the codebase are the two in NEW-4, which are set from JS and never declared in CSS.
- **i18n: 280 keys × 7 locales, exact parity**, 3 dead (NEW-2). No stub-only divergence.
- **Shared API helpers fully adopted.** Zero local share-id regexes anywhere in `src/app/api`. Exactly one
  raw `request.json()` remains — `webhooks/posthog/route.ts:288` — and it is deliberate: that route needs
  the raw text for signature verification. (14-12 counted 4; the other 3 were migrated.)

---

## 4 · DO-NOT-DELETE traps

Fewer than any prior run — most of last run's traps were resolved properly rather than papered over.

| Trap | Where | Why |
|---|---|---|
| **`src/proxy.ts`** | whole file | Next.js 16's middleware convention. It has no importer *by design*. An import-graph dead-code tool will flag it; it is the Clerk + CORS + CSRF + bot-detection entry point for every request. **Keep.** |
| **`_removed`** | `src/lib/utils/normalize-report.ts:105` | `const { spreadNotes: _removed, ...rest } = data;` *is* how `spreadNotes` is stripped. eslint still flags it (the only non-test `no-unused-vars` message in the repo). Deleting it leaks `spreadNotes` back into every normalized report. **Keep. conflict_risk: false.** |
| **Deliberate test seams** | `__resetDatabaseUnavailableWarning` (`db-availability.ts:39`), `__resetFeaturedTeamsBatch` (`featured-teams.ts:284`), `clearOgSpriteMemo` / `ogSpriteMemoBytes` (`og-sprite.ts:126,133`) | Test-only by design — `__`-prefixed or memo introspection. They show up in any "test-only export" list including mine. **Keep.** |
| **`getRegMAMegasWithSprites`** | `mega-pokemon.ts:1078` | Reads as test-only (its sole `src/app` hit, `page.tsx:23`, is a prose comment). It is the **VGC-258 regression anchor** proving older-regulation Megas stay prerendered. **Keep** — and keep `getRegMCMegasWithSprites` for the same reason once NEW-1's two stale callers are repointed. |

---

## 5 · Safe to do tonight

High confidence, mechanically verifiable. Gate for each: `node scripts/check.mjs` (cold `tsc`, per CLAUDE.md).

| # | Do | Files | conflict_risk | Notes |
|---|---|---|---|---|
| 1 | Repoint the two stale M-C test callers to `getRegMDMegasWithSprites()` | `src/app/champions/[pokemon]/__tests__/og-sprite.test.ts:2,23`; `src/lib/data/__tests__/featured-teams.test.ts:26,100,159,172` | **false** | NEW-1. Test-only edit, restores coverage over the six M-D Megas. **Do not delete the helper** — `generate-static-params.test.ts` still needs it. |
| 2 | Delete 3 dead i18n keys from all 7 locales (21 lines) | `src/lib/i18n/translations/{en,es,fr,it,ja,ko,zh}.ts` | `en.ts` **true**, rest **false** | NEW-2. Remove `appSubtitle`, `appInputHint`, `builtBy`. Keep parity at 277 each. |
| 3 | Delete `championsBannerDismissed` + its snapshot line | `src/lib/utils/safe-storage.ts:40`; `src/lib/utils/__tests__/safe-storage.test.ts:138` | **false** | NEW-3. Must be one commit or the registry snapshot test fails. Skip if the banner is planned to return — add a comment instead. |
| 4 | Remove the unused `eslint-disable` and consider enabling `--report-unused-disable-directives` | `src/app/champions/[pokemon]/opengraph-image.tsx:110` | **false** | STILL-UNFIXED-6. One line; unblocks the stricter lint flag. |

**Explicitly NOT on this list:** NEW-4 (**already fixed mid-run by a sibling — nothing to do**),
STILL-UNFIXED-1 (ship-or-remove product decision across 4 files, 2
of them `conflict_risk: true`), STILL-UNFIXED-2/3/4 (already triaged to "keep, documented", two carry
ticket numbers), STILL-UNFIXED-5 (discards tests, needs a nod), STILL-UNFIXED-7 (wide cosmetic diff), and
every trap in §4.

---

## 6 · Ticket candidates

Three, ranked. Everything else above is either already ticketed (VGC-370), already documented in-code, or
too small to file.

**1.** `TICKET: Champions test suite still asserts against Reg M-C while production ships M-D — og:image sprite and featured-teams batch coverage no longer reach the six M-D Megas | priority: Medium | confidence: high`
Production builds `generateStaticParams`, the sitemap, the Mega guide pages and the featured-teams batch
from `getRegMDMegasWithSprites()`, but `og-sprite.test.ts:23` and `featured-teams.test.ts:100,159,172`
still iterate `getRegMCMegasWithSprites()`. The `batchKeys` assertion at `featured-teams.test.ts:172` is
actively wrong — it treats the six M-D-only Megas as outside a batch they are inside. The og:image test is
the one that matters most: the three Tatsugiri Megas need hand-mapped joined slugs
(`sprite-slug.ts:41-44`) and nothing currently guards them. Fix is test-side only; keep
`getRegMCMegasWithSprites` for the `generate-static-params.test.ts` superset anchor. All files
`conflict_risk: false`.

**2.** `TICKET: Dec 25 redesign left dead i18n keys and a dead storage key behind — appSubtitle, appInputHint, builtBy across 7 locales, plus STORAGE_KEYS.championsBannerDismissed | priority: Low | confidence: high`
`git log -S` pins all four to `5a97c95` as the commit that removed their last consumers (the homepage hero
and the Champions banner in `PasteInput`). 21 locale lines + 1 registry line + 1 snapshot line. Zero
behaviour change; parity must stay exact. Only `en.ts` is `conflict_risk: true`.

**3.** `TICKET: Report templates are unreachable — PasteInput ignores onTemplateSelect, so 3 of 4 REPORT_TEMPLATES can never apply | priority: Medium | confidence: high`
**Re-filed from 14-12 finding 1 — still open, nothing changed.** `PasteInput.tsx:94-95` declares
`selectedTemplate`/`onTemplateSelect` and references neither again (the only two
declared-and-never-read props in the entire repo), so `pendingTemplateId` is pinned to `"blank"` and the
effect at `useHomePage.ts:618-630` early-returns every time. `quick`, `tournament` and `guide` are dead,
and `defaults.hideMatchupSlides`/`hideSpeedTier` have no reader at all. Needs a ship-or-remove decision,
not a cleanup. If removing: keep `templateId` in `ShareableState`/`url-codec.schemas.ts`/
`normalize-report.ts` — old shares may carry it and dropping a serialized field is the riskier half.
`PasteInput.tsx` and `HomePageClient.tsx` are `conflict_risk: true`, so land after the current churn
settles.

> *(The original candidate 3 — `applyAccentTheme`'s dead `--accent-dark` writes — was fixed by a sibling
> agent during this scan and is withdrawn. See NEW-4 and §7.)*

---

## 7 · Concurrency note — the tree moved under this scan

This agent wrote **only** this report; `git status --porcelain src/` was empty at scan start (per
`.swarm/run-meta.md`, "Working tree at Step 0B: clean") and shows **9 modified `src/` files** at hand-off,
none of them mine:

```
M src/lib/accent-themes.ts
M src/lib/import/team-photo/validate.ts            + its __tests__/validate.test.ts
M src/lib/sharing/team-graphic-image.tsx
M src/lib/validation/champions-legality.ts         + its __tests__/champions-legality.test.ts
M src/lib/utils/__tests__/accent-contrast.test.ts
M src/lib/utils/__tests__/move-type-style.test.ts
M src/lib/utils/__tests__/type-colors.a11y.test.ts
```

**One confirmed impact, already folded into the report above: NEW-4 was fixed mid-run.** A sibling rewrote
`applyAccentTheme` so it no longer writes `--accent-dark` / `--accent-surface-dark`, made the remaining
writes mode-aware, and added regression assertions in `random-accent.test.ts:158-160` and
`accent-contrast.test.ts:337`. NEW-4 is marked RESOLVED and ticket candidate 3 was replaced.

**Everything else in this report was re-verified against the working tree at hand-off and still holds.** In
particular none of the 9 touched files overlaps the §5 shortlist (`mega-pokemon.ts`, the three Champions
test files, the 7 locale files, `safe-storage.ts` + its test, `opengraph-image.tsx`), so items 1-4 are
clear. Line numbers elsewhere may have drifted by a line or two — **re-grep each candidate before
editing.**

Two further cautions for whoever acts on this:

- `src/lib/accent-themes.ts` is under active edit. Do not apply NEW-4's original advice; it is stale.
- `src/lib/validation/champions-legality.ts` is under active edit and is Reg M-D legality code. Per
  CLAUDE.md, **M-D format work is held until Manraj says ship** — nothing in this report touches it, and
  nothing in §5 should be bundled with it.
