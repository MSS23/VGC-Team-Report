# C2 — TypeScript strictness audit

- **Date:** 2026-12-28 · **HEAD:** `5a97c95` (branch `swarm-nightly-2026-12-28`, cut from `main`) · **TypeScript:** 5.9.3
- **Program:** 561 checked files (555 `.ts`/`.tsx` under `src/`, 376 non-test)
- **Mode:** READ-ONLY. Nothing under `src/`, `scripts/`, `tsconfig.json` or git state was touched. The only write is this file (plus throwaway scripts in the session scratchpad). Every flag count below is a **real cold `tsc` run** with the flag passed on the CLI — `tsconfig.json` was never copied or edited.
- **Method:** (1) cold `tsc --noEmit --incremental false` baseline and one run per candidate flag; (2) a full-program compiler-API census recording, for every `as` expression, the **checker's type of the operand**, every non-null assertion, every exported declaration with no return annotation, every unconstrained exported type parameter, and every expression whose **resolved** type is `any`; (3) targeted data-flow reading of each candidate; (4) `eslint --print-config` to see which TS rules actually run.
- **Baseline:** `tsc --noEmit --incremental false` → **exit 0, 0 errors, 17 s**. Green.
- **Prior reports read first:** `.swarm/c2-typescript-14-12-26.md` and `.swarm/c2-typescript-07-12-26.md` (the two most recent). Everything below is marked **NEW**, **STILL-UNFIXED** or **RESOLVED**.
- **Conflict risk:** every recommendation is annotated against `.swarm/main-changed-files.md` (files changed on `main` in the last 7 days).

---

## 0. Headline

**Four things, in order of what a reader needs to know:**

1. **NEW — the `Object.values(spread)` → `any` defect the 14-12 report found in `champions-legality.ts` is not one site, it is nine, and it got worse this window.** `StatSpread` is an interface with no index signature, so `Object.values`/`Object.entries` fall through to the `(o: {}): any[]` overload and every total computed from a stat spread is typed `any`. I confirmed each one with the checker, not by eye. Three of the nine are in `src/lib` core maths (`showdown-parser.ts:156` — the 510-EV warning; `detect-archetype.ts:90` — the Champions SP heuristic; `champions-legality.ts:283/299/322`), and **two are in `ReportUnits.tsx`, landed 18 Dec in the "report-wide EV and SP switching" commit** — i.e. the defect is actively being copied into new code. One shared `statTotal()` helper retires all nine.
2. **NEW — prior RISK-2 (`fetchPokePaste` laundering an unvalidated `any` into `paste: string`) was not fixed; it was relocated and widened.** `src/lib/utils/pokepaste.ts` lost the function, and the identical three lines now live in `src/lib/utils/team-links.ts:44-45`, where they cover **two** proxies (PokePaste and PokeBin) instead of one. The validating sibling (`createPokePaste`, which does `typeof data.url !== "string"` and throws) moved with it and is still the only one of the pair that checks.
3. **NEW — `readStorageJSON<T>` / `readSessionStorageJSON<T>` (`safe-storage.ts:156,180`) are a second `cacheGet<T>`.** `JSON.parse(stored) as T`, unconstrained `T`, no validation — and the file's own doc comment admits it ("not validated beyond nullishness"). Nine call sites type arbitrary localStorage content as `TeamMeta`, `ExploreReport`, `Attribution` and `string[]`. Unconstrained exported generics went **2 → 4** because of this file.
4. **RESOLVED — the 14-12 report's top finding (RISK-1, raw `localStorage` in five files) is done.** `PasteInput.tsx`, `WhatsNewModal.tsx`, `SwipeHint.tsx`, `session-id.ts` (now `STORAGE_KEYS.sessionId`, as recommended) and `i18n/index.ts` all route through `safe-storage` now. The only raw access left is `useHomePage.ts:368` (inside its own `try`/`catch`) and the inline theme script in `layout.tsx:97` (also wrapped). Good month.

**Unchanged structural facts, re-verified this run:** **0** `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck` anywhere in `src/`, `scripts/` or `cypress/`. **0** syntactic `any` — and this is *enforced*, not conventional: `@typescript-eslint/no-explicit-any` runs at severity **error** (confirmed via `eslint --print-config`). The `any` that exists is all inferred from `.d.ts` files, which no enabled rule can see because the repo does not run type-aware linting.

**Census deltas since 14-12:**

| | 14-12 | 28-12 |
|---|---:|---:|
| Non-test `as` assertions (excl. `as const`) | 426 | **434** |
| ↳ with an operand the checker types `any` | — | **160** |
| ↳ in `src/app/api/**` | 215 | **217** |
| ↳ DB-shaped targets (`string` 157, `Record<string, unknown>` 48, `Date` 39, `number` 24, `string[]` 8, `string \| undefined` 5, `Array<Record<string, unknown>>` 4) | ~290 | **~285** |
| Non-test property/index reads whose resolved type is `any` | 642 | **640** |
| Non-test non-null assertions | 30 | **32** |
| Unconstrained exported generics | 2 | **4** |
| `src/lib` exports with no return annotation | 26 | **25** |
| Files outside the program | 13 | **9** (`cypress/` now has a tsconfig; see §3.4) |

VGC-373's scope is stable: ~285 DB-shaped casts, 438 of the 640 `any` reads inside `src/app/api/**`.

---

## 1. NEW findings

### N-1 — `Object.values(spread)` returns `any[]`: every stat total in the app is an `any`, now in nine places

| Site | What is `any` | Why it matters |
|---|---|---|
| `src/lib/validation/champions-legality.ts:283` | `total` | **Every** comparison in the Reg M-A…M-D budget check: `total > CHAMPIONS_TOTAL_SP` (66), `total > 510`, `total < 510` |
| `src/lib/validation/champions-legality.ts:299` | `value` in `.some(value => value > CHAMPIONS_MAX_SP_PER_STAT)` | The 32-SP-per-stat limit |
| `src/lib/validation/champions-legality.ts:322` | `value` in `for (const [stat, value] of Object.entries(p.evs))` | The 252-EV-per-stat limit |
| `src/lib/parser/showdown-parser.ts:156` | `evTotal` | The parser's own 510-EV warning |
| `src/lib/analysis/detect-archetype.ts:90` | the `reduce` accumulator | `<= CHAMPIONS_TOTAL_SP`, i.e. the "is this an SP spread" heuristic |
| **`src/components/report/ReportUnits.tsx:32`** | `total` | **NEW code (18 Dec).** Flows into `total > limit` at `:40`, the `aria-label` at `:60` and the rendered `{total}/{limit}` at `:63` |
| `src/components/report/PokemonCard.tsx:265` | `totalEvs` | Card EV/SP total |
| `src/components/report/TeamStats.tsx:32` | base-stat total (also a `p.data!`) | Team BST |
| `src/components/report/InlineDamageCalculator.tsx:95` | `value` in the investment line | Display only |

Checker output, verbatim, for one of them:

```
src/components/report/ReportUnits.tsx:32 [VariableDeclaration] total = Object.values(values).reduce((a, b) => a + b, 0) :: any
src/components/report/ReportUnits.tsx:32 [PropertyAccessExpression] Object.values :: { <T>(o: { [s: string]: T; } | ArrayLike<T>): T[]; (o: {}): any[]; }
src/components/report/ReportUnits.tsx:40 [Identifier] total :: any
```

**Reachability:** still latent, for the same reason the 14-12 report gave — `parseStatLine` writes a `StatSpread` only through its `statMap` guard, and share JSON carries `paste` as a string that is re-parsed. But the blast radius has grown: `ReportUnits` is now the *shared* units context for `PokemonCard` and `StatsPanel`, so one non-number in a spread would produce a string concatenation rendered as the SP/EV total **and** silently flip the over-budget colour, in the same pass as the legality verdict. `a + b` on `any` is the one arithmetic in the repo the compiler will not check.

**Concrete fix (one change, retires all nine):** `src/lib/analysis/stat-calculator.ts` already writes `const stats: StatName[] = ["hp","atk","def","spa","spd","spe"]` **four times** (`:51, :67, :318, :354`), and the same literal is duplicated again as `SPREAD_STATS` (`spread-builder.ts:7`), `STAT_ORDER` (`export-paste.ts:8`) and `battleStats` (`item-boosts.ts:38`) — seven hand-copies of one list. Export it once and add the total:

```ts
export const STAT_NAMES: readonly StatName[] = ["hp", "atk", "def", "spa", "spd", "spe"];
export function statTotal(spread: StatSpread): number {
  return STAT_NAMES.reduce((sum, stat) => sum + spread[stat], 0);
}
```

Then replace the nine `Object.values(...).reduce(...)` with `statTotal(...)`, and the two `Object.entries(p.evs)` loops with `for (const stat of STAT_NAMES)`. Typed `number` end to end, immune to an extra key, and it collapses the seven duplicate literals.

**Risk:** low. Pure refactor with identical runtime semantics for any well-formed `StatSpread`; `__tests__/champions-legality.test.ts`, `showdown-parser.test.ts` and `PokemonCard.test.tsx` already cover the budget messages. The one behavioural difference worth stating in the commit: `Object.values` would have summed an *extra* key, `statTotal` will not — that is the fix, not a regression.
**Conflict risk:** all nine files **clean** of the 7-day list.

---

### N-2 — `fetchTeamLink` re-creates the deleted `fetchPokePaste` hole, for two proxies

`src/lib/utils/team-links.ts:44-45`

```ts
export async function fetchTeamLink(url: string): Promise<TeamLinkResult> {   // paste: string
  ...
  const data = await res.json();                               // any
  return { paste: data.paste, title: data.title ?? null };     // any laundered into `string`
}
```

The 14-12 report filed this as RISK-2 against `pokepaste.ts:22-23`. That file no longer contains it — the import path was rewritten on 17 Dec (PokeBin support) and the three lines moved here, now serving **both** `/api/pokepaste` and `/api/pokebin`. So: **STILL-UNFIXED, relocated, wider.** The consumer chain is unchanged — `PasteInput`, `TeamOverview`, `AddOpponentInput`, `CompareContent` → `parseShowdownTeam(paste)` → `.split("\n")` → `TypeError: Cannot read properties of undefined (reading 'split')`.

What is genuinely better than last time: **both proxies are now well-built.** `/api/pokebin` (`route.ts:7-13,59-70`) validates upstream with a `z.discriminatedUnion` before replying, and `/api/pokepaste:100` returns `{ paste: text }` from `res.text()`. So the hole stays latent. What has not changed is that the proxies are the *only* thing holding it closed, and the validating idiom still sits 20 lines away in the same import module family (`createPokePaste`, `pokepaste.ts:23-25`, throws on a non-string `url`).

Also on this path, lower: `:41` `const data = await res.json().catch(() => ({}))` then `data.error ?? ...` — an object-valued `error` renders as `[object Object]` in the user-facing message.

**Fix:** one guard, mirroring the sibling.

```ts
const data: unknown = await res.json();
if (!data || typeof data !== "object" || typeof (data as { paste?: unknown }).paste !== "string") {
  throw new Error("That link did not return a team. Paste the team text here instead.");
}
```

**Risk:** very low; fails into the error message the UI already shows for a dead link.
**Conflict risk:** `src/lib/utils/team-links.ts` itself is **clean**, but its import sites `src/components/input/PasteInput.tsx` and `src/components/input/__tests__/PasteInput.team-links.test.tsx` **are on the 7-day list** — keep the change inside `team-links.ts` and nothing collides.

---

### N-3 — `readStorageJSON<T>` is `cacheGet<T>` on the localStorage path

`src/lib/utils/safe-storage.ts:156` and `:180`

```ts
export function readStorageJSON<T>(key: string, fallback: T): T {
  const stored = readStorage(key);
  if (!stored) return fallback;
  try {
    const parsed = JSON.parse(stored) as T | null;   // ← unchecked
    return parsed ?? fallback;
  } catch { return fallback; }
}
```

CLAUDE.md makes this module mandatory for all localStorage access, and §0.4 above says the last five holdouts were just migrated onto it — so this is now the **single funnel** for every stored object in the app. It parses and asserts. The doc comment is honest about it ("The result is not validated beyond nullishness; callers that migrate or check shape still must"), and the comment immediately above it names a render crash this already caused (`useTeamMeta` reading `meta.roles`).

Nine call sites, none of which validate:

| Caller | Asserted type | What a malformed entry does |
|---|---|---|
| `src/hooks/useTeamMeta.ts:88,104` | `TeamMeta` | The crash the comment describes; `megaStates`, `tags`, `privateFields` all read unguarded downstream |
| `src/hooks/usePokemonNotes.ts:16,32` | `Record<string, string>` | A non-string note renders as `[object Object]` |
| `src/hooks/useHiddenSlides.ts:15,31` | `string[]` | `new Set(<non-iterable>)` throws at mount |
| `src/components/input/PasteInput.tsx:143` | `ExploreReport \| null` | Homepage spotlight card |
| `src/lib/utm.ts:54` | `Attribution \| null` | Attribution lost silently |
| `NotificationsContent.tsx:50` | `unknown` | **correct usage** — the only one |

`readSessionStorageJSON<T>` (`:180`) is worse by one notch: no `?? fallback`, so a stored literal `null` returns `null` typed `T`.

**Fix (cheapest version first):** add an optional validator, exactly as VGC-146 did for `cacheGet` — `readStorageJSON<T>(key, fallback, schema?: ZodType<T>)`, returning `fallback` when `safeParse` fails. Then pass one at the three callers whose failure is a crash rather than a cosmetic glitch (`useTeamMeta`, `useHiddenSlides`, `PasteInput`). `useHiddenSlides` needs only `z.array(z.string())`. **Do not** make the schema mandatory in the same commit — nine call sites and a `TeamMeta` schema that does not exist yet.

**Risk:** medium-low, and it touches the storage read path on first mount, so it wants the `verify` skill rather than unit tests alone. `src/lib/utils/__tests__/safe-storage.test.ts` already exists and grew in this window.
**Conflict risk:** `safe-storage.ts` **clean**; `PasteInput.tsx` **on the 7-day list**.

---

### N-4 — `.filter(Boolean) as Array<{ …22 lines… }>` hand-copies an element type the compiler already knows

`src/components/report/SpeedTierChart.tsx:299-305`

```ts
return META_THREATS
  .map(key => { const data = lookupPokemon(key); if (!data) return null; return { species: data.name, … }; })
  .filter(Boolean) as Array<{
    species: string; speciesKey: string; baseSpe: number; minSpe: number;
    boostMultiplier: number; hasSpeedBoost: boolean; speedBoostLabel: string;
    isYours: false; isDuplicateOfTeam: boolean;
  }>;
```

The *null-stripping* is honest — `filter(Boolean)` does remove the nulls, TypeScript just cannot narrow it. The problem is the **target**: nine properties re-declared by hand. Add or rename a field in the `.map` and the cast keeps asserting the old shape, so the new field is invisible to every consumer and a removed one is still typed as present. This is the "`as X` hiding a real mismatch" class, waiting for its first edit — and `SpeedTierChart` was edited twice this month.

**Fix:** the idiom already used in this repo, `src/lib/import/team-photo/validate.ts:139` — `.flatMap(e => e ? [e] : [])`, which needs no annotation at all. Or `.filter((e): e is NonNullable<typeof e> => e !== null)`.
**Risk:** nil — type-level only, zero runtime change. **Conflict risk:** clean.

Related, same file, **not** findings (correct literal-widening assertions, listed so the next audit skips them): `:266` `1 as number`, `:353` `undefined as number | undefined`, `:362` `undefined as string | undefined` — all three widen a literal so a later spread member can hold a value. `:131` `Object.entries(MODIFIER_CONFIG) as [SpeedModifier, …][]` is the same `Object.entries`-over-an-interface root cause as N-1 but with a hand-written key union that does match the object.

---

### N-5 — exported functions whose *inferred* return type already contains `any`

Three of the 25 un-annotated `src/lib` exports do not merely lack a signature — the signature the compiler infers for them **is** `any`-infected, so the `any` escapes into every caller:

| Site | Inferred return type |
|---|---|
| `src/lib/discord-bot.ts:53` `postFeedbackEmbed` | **`Promise<any>`** |
| `src/lib/api/search-vector.ts:21` `weightedSearchVector` | `NeonQueryPromise<false, false, Record<string, any>[]>` |
| `src/lib/spreads/species-spreads.ts:301` `buildSpeciesSpreadQuery` | `NeonQueryPromise<false, false, Record<string, any>[]>` |

Plus the non-exported but equally infectious `src/lib/linear.ts:48` `linearQuery` (**STILL-UNFIXED** from 14-12 §3.2) — still `Promise<any>`, still 24 `any` reads downstream, the most of any single `src/lib` file.

`postFeedbackEmbed` is the new one and the easiest: annotate it `Promise<{ id: string } | null>` (or whatever `getConfig`'s success path returns) and the feedback→Discord path stops being `any`.

**Conflict risk:** all clean.

---

### N-6 — `reader.result as string` with no guard (new module)

`src/lib/import/team-photo/gemini.ts:68` — `resolve((reader.result as string).split(",")[1])` inside a `Promise<string>`. `readAsDataURL` does always produce a string, so the assertion is true; `.split(",")[1]` is the part that is `string` by assertion and `string | undefined` in fact. Low, but it is the one unguarded narrowing in an otherwise exemplary new module (see §5).

**Fix:** `if (typeof reader.result !== "string") return reject(unreadable());` then `reader.result.split(",")[1] ?? ""`. **Risk:** nil. **Conflict risk:** clean.

---

## 2. Still-unfixed from the prior two reports

Re-verified against the working tree this run, not carried over on trust. Nothing here is re-argued — see 14-12 for the reasoning.

| Finding | First reported | Status at `5a97c95` |
|---|---|---|
| `cacheGet<T>`'s unchecked `raw as T` (`cache.ts:35`); `cacheGet<ChampionsMetaResult>` passes no schema | 26-10 | **STILL-UNFIXED, 4th report.** Still **1 of 7** call sites passes a schema (`og-image.ts:68`). `champions/meta/route.ts:31` is still the dangerous one. |
| `diff-state.ts:102` `asArray` checks array-ness, not element shape, in front of the 447 MB `share_versions` path | 16-11 | **STILL-UNFIXED**, byte-identical. |
| `normalize-report.ts:62-66` `migratePlan` builds a `[number\|null, …]` tuple from unchecked `any` elements | 14-12 | **STILL-UNFIXED**, unchanged. |
| `ShareableStateSchema` not pinned to `ShareableState`; 3 `as ShareableState` casts (`url-codec.ts:132`, `useShareUrl.ts:98,116`) | 16-11 | **STILL-UNFIXED.** `url-codec.schemas.ts:131` is still a bare `z.object(...)`. The 14-12 report proved both assignability directions compile clean, so the one-line `z.ZodType<ShareableState>` annotation is still free — and the interface gained no fields this window (`megaStates` and the EV/SP flip are *not* in share state, see §5), so that proof still holds. |
| `getDb()` returns `NeonQueryFunction<false, false>` ⇒ every DB row field is `any` (VGC-373 step 1) | 07-12 | **STILL-UNFIXED**, `db.ts:3` unchanged. 438 of the 640 `any` reads are in `src/app/api/**`, led by `discord/route.ts` (68), `cron/daily-ops` (32), `share/route.ts` (27), `cron/weekly-report` (27). |
| `linearQuery` → `Promise<any>`, 24 downstream reads | 14-12 | **STILL-UNFIXED** (see N-5). |
| `species-spreads.ts:331,421` double casts caused by `buildSpeciesSpreadQuery` having no return type | 14-12 | **STILL-UNFIXED** (`:413` → `:421` after an edit). |
| Return types missing on `report-summary.ts:7`, `search-vector.ts:21`, `collaboration-access.ts:45` (the security helper narrowed by `"error" in access`) | 14-12 | **STILL-UNFIXED**, all three. |
| `type-chart.ts:225` `{} as Record<PokemonType, number>`; `PokemonType` hand-duplicated 8× (incl. `threat-matrix.ts:38,44` `Object.keys(TYPE_CHART) as PokemonType[]`) | 26-10 | **STILL-UNFIXED.** Now a twin of the `StatName[]` duplication in N-1 — same fix shape, derive the union from one `as const` array. |
| `dex-subset.ts:104` `rawSubset as unknown as PackedDexSubset`, guarded only by a hand-bumped `SCHEMA_VERSION` | 26-10 | **STILL-UNFIXED**, and `build-dex-subset.mjs` is still outside the program (§3.4). |
| `showdown-parser.ts:132,133` `tt as TeraType`; `paste-edit.ts:106` `stat as keyof typeof labels`; `webhooks/clerk/route.ts:79` `event.data as unknown as ClerkUserCreatedData`; `team-graphic-image.tsx` `(data.paste as string) ?? ""` | 26-10 / 16-11 | **ALL STILL-UNFIXED.** `paste-edit.ts:106` is part of N-1's cluster. |
| `t as unknown as Record<string, string \| undefined>` for the undeclared `commonModesTitle` key | 16-11 | **STILL-UNFIXED**, 2 sites: `CommonModesSlide.tsx:101` (**on the 7-day list**), `useSlideSystem.ts:58`. Adding the key to `TranslationKeys` deletes both. |
| `noImplicitReturns` is the only near-miss flag, 2 errors | VGC-261 | **STILL-UNFIXED and still exactly 2**, same two sites: `NotificationBell.tsx:78`, `useShareUrl.ts:215`. |
| `SpreadBuilder.tsx:54-55` — 8 non-null assertions on 2 lines because `{outcome.stats && …}` narrows one sibling of three | 14-12 | **STILL-UNFIXED.** Still the worst-smelling `!` cluster; wants an `ok: true`/`ok: false` discriminant. |
| **RESOLVED:** raw `localStorage` in `PasteInput` / `WhatsNewModal` / `SwipeHint` / `session-id` / `i18n` (14-12 RISK-1) | 14-12 | **DONE**, including the recommended `STORAGE_KEYS.sessionId` switch. |
| **RESOLVED (by deletion):** `fetchPokePaste` | 14-12 | Function gone — but see **N-2**: the same three lines are now in `team-links.ts`. |
| **PARTLY RESOLVED:** "type-check `cypress/` with its own tsconfig" | 14-12 | `cypress/tsconfig.json` now **exists**; nothing runs it (§3.4). |

---

## 3. tsconfig — strict-family flags

`tsconfig.json` read first, as briefed. **Already ON:** `strict: true` (⇒ `strictNullChecks`, `noImplicitAny`, `strictFunctionTypes`, `strictBindCallApply`, `strictPropertyInitialization`, `useUnknownInCatchVariables`, `noImplicitThis`, `alwaysStrict`), plus VGC-261's `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noUncheckedSideEffectImports`, `allowUnreachableCode: false`, `allowUnusedLabels: false`, plus VGC-367's `noUnusedLocals` + `noUnusedParameters` (landed; baseline is green, so the 3 errors it had were fixed).

### 3.1 Measured this run — all four numbers are fresh cold runs

The 14-12 report explicitly declined to re-measure and the 07-12 report carried forward 16-11's estimates (`~420 / ~78 / ~700`). **Those estimates are now stale in one direction: up.**

| Flag | 16-11 estimate | **28-12 measured** | Verdict |
|---|---:|---:|---|
| `verbatimModuleSyntax` | 0 | **0** | Still 0. Changes import-elision *emit*, not just diagnostics, so it still needs its own commit behind a real `next build` — but it is free of type work. |
| `noImplicitReturns` | 2 | **2** | `NotificationBell.tsx:78`, `useShareUrl.ts:215`. Two `return;`s and the flag is on. **Cheapest strictness win in the repo.** |
| `exactOptionalPropertyTypes` | ~78 | **92** | 14 of the 92 are in `src/lib` (full list captured); the rest cluster in `HomePageClient.tsx` (10), `useHomePage.ts` (7), `TeamReport.tsx` (7), `TeamOverview.tsx` (7). |
| `noUncheckedIndexedAccess` | ~420 | **738** (416 in tests, **322 in production**) | Grew ~75%. Biggest buckets: `src/app/api` 267, `src/components/report` 72, `src/lib/parser` 64 (56 of them in `showdown-parser.test.ts` alone), `src/lib/analysis` 43. |
| `noPropertyAccessFromIndexSignature` | ~700 | **872** | Not recommended — it is a style flag and 872 is pure churn. |

**On `exactOptionalPropertyTypes` (92).** Worth a closer look than its number suggests, because the `src/lib` 14 are not random: every one is the *same* mistake — building an object literal with `foo: someOptional` where the target declares `foo?: T`. `showdown-parser.ts:236,255` (`teamName`), `limitless.ts:57`, `featured-teams.ts:109`, `utm.ts:55,78`, `species-spreads.ts:249`, `posthog-server.ts:38`. Five more (`damage-calculator.ts:22,41`, `spread-builder.ts:70,101`, `threat-matrix.ts:21`) are `@smogon/calc`'s surface, not ours, and would need `?? undefined` shims — so a `src/lib`-first rollout is 9 real fixes, not 14. Still not a one-nighter overall, and it is the only flag here that changes what a type *means*; I would not enable it before `noImplicitReturns` and `verbatimModuleSyntax`.

**On `noUncheckedIndexedAccess` (738).** The 07-12 report predicted the figure was "unreliable in both directions" and that VGC-373 would *increase* it by replacing `any` rows with real interfaces. Both halves hold: 267 of the errors are already in `src/app/api` *before* any row typing, and NUIA still cannot see an index into a `Record<string, any>`. **Order is unchanged: `getDb()` first, re-measure NUIA after.** Note also that 416/738 are in test files, where the fix is almost always a `!` that nobody should be writing — a `cypress`-style separate stricter project for tests is a better shape than flipping the flag program-wide.

### 3.2 Recommended flag order

1. **`noImplicitReturns`** — 2 errors, both one-liners. Should have landed with VGC-261.
2. **`verbatimModuleSyntax`** — 0 errors; one commit, one `next build`, done.
3. `exactOptionalPropertyTypes` — only after the 9 `src/lib` literals are fixed, as its own ticket.
4. `noUncheckedIndexedAccess` — gated on VGC-373 step 1, then re-measure.
5. `noPropertyAccessFromIndexSignature` — don't.

### 3.3 The gap no flag covers

`@typescript-eslint/no-explicit-any` is ON at **error** severity — that is *why* syntactic `any` is 0, and it is also why the real 640 `any` reads are invisible: they come from `.d.ts` declarations, and the rules that would catch them (`no-unsafe-member-access`, `no-unsafe-argument`, `no-unsafe-assignment`) require type-aware linting, which this config does not enable. Nothing in the repo reports the 640, and nothing stops the 641st. **If one thing from this report is to be mechanised rather than fixed by hand, it is a type-aware lint pass scoped to `src/lib/` only** — the 51 `any` reads there are a tractable number, unlike the 438 in the API layer.

Also unenforceable today: nothing requires return annotations (`explicit-module-boundary-types` is off), so §2's 25 missing signatures can and will regrow.

### 3.4 Files the compiler never sees — 13 → 9, and the `cypress` half is now free to close

- **`cypress/tsconfig.json` now exists** (`strict: true`, `types: ["cypress"]`) — but **nothing runs it**: `scripts/check.mjs` has exactly one typecheck step (`tsc --noEmit --incremental false`, repo tsconfig), and `ci.yml` runs `typecheck`/`lint`/`test` only. I ran it read-only this session: **`tsc -p cypress/tsconfig.json` exits 0.** So adding it as a `check.mjs` step is a verified-green, zero-error change today — the same "prove it before writing it" shape as the 14-12 report's §4.
- **`scripts/*.mjs` — 8 files, still unchecked.** `**/*.mjs` is still absent from `include` while `**/*.mts` is present. This still matters for exactly one reason: `scripts/build-dex-subset.mjs` emits the positional tuples that `dex-subset.ts:104`'s `as unknown as PackedDexSubset` asserts, and the only thing tying emitter to type is a hand-bumped `SCHEMA_VERSION`. `allowJs: true` is already set. Expect churn from `eslint.config.mjs`/`postcss.config.mjs` being pulled in; scope it with a separate `scripts/tsconfig.json` instead, matching what `cypress/` now does.

---

## 4. Census detail

**Unconstrained exported generics — 4 (was 2).** `cache.ts:29` `cacheGet<T>` (§2), `safe-storage.ts:156` `readStorageJSON<T>` and `:180` `readSessionStorageJSON<T>` (**N-3**, both new), `hooks/__tests__/render-hook.ts:14` (test helper, fine).

**Non-null assertions — 32 non-test, 0 dangerous.** Two new since 14-12, both traced and both **sound**: `FormPreview.tsx:24` (`formsBySpecies` is keyed by `form.species.toLowerCase()` for every form in the array it maps to, so the `.find` cannot miss) and `validate.ts:153` (`sp!` inside `if (mon.sp)` where `sp` is assigned on the line above; the `!` exists only because TS will not narrow a `let` across the `STATS.some(...)` closure — a local `const` removes it). The pre-existing 30 are unchanged, including `SpreadBuilder.tsx:54-55`'s cluster of 8 and `PokemonDropdown.tsx`'s provably-guarded 4.

**`as` assertions — 434 non-test**, 160 with an `any` operand, ~285 DB-shaped. Two redundant ones worth deleting while passing: `StatsPanel.tsx:135,138` `stat as keyof typeof statLabels`, where the checker already types `stat` as the exact literal union.

**`src/lib` exports with no return type — 25** (was 26). `email.ts` dropped two, `feature-flags.ts:2` `isPhotoImportEnabled` added one. The three `any`-returning ones are N-5; the 7 domain-math sites from 14-12 (`damage-calculator.ts:34`, `spread-builder.ts:8,9,40,69`, `threat-matrix.ts:31,43`) are all still unannotated, including `spreadStats` returning `@smogon/calc`'s `StatsTable` as the public type of a `src/lib` function.

---

## 5. Assessed and found SOUND (so the next run skips them)

- **`src/lib/import/team-photo/*` (5 new files, ~480 lines, the largest new untrusted boundary in the repo).** `gemini.ts` validates the Gemini envelope with `GeminiResponseSchema.safeParse`, keeps `body`/`json` as `unknown`, re-parses the model's inner JSON with `PhotoTeamSchema`, and throws a typed `TeamPhotoError` on every failure path. `types.ts` models "unchecked text from a model" honestly (`string | null` everywhere, `StatSpread | null`). `validate.ts` checks every species/item/move/ability/nature against app data. **Zero `any`, one cast (N-6), one provable `!`.** This and `explore/chronological-cursor.ts` are the two models the rest of the repo should copy.
- **The new Mega/EV-SP report state.** `megaStates` is `Record<string, boolean>` (species-keyed) in `useTeamMeta.ts:61` and `Record<number, boolean>` (index-keyed) in the report components — which looks like a mismatch and is not: `HomePageClient.tsx:254-262` converts explicitly in a `useMemo`, and `useTeamMeta.ts:59` documents the pre-2026-04-10 numeric keys as deliberately-ignored legacy. No cast bridges the two. (Separately, and **not a type finding**: neither `megaStates` nor `globalMegaDefault` appears anywhere in `src/lib/sharing/**` or `src/app/api/**`, so a creator's Mega display choice is localStorage-only and does not travel with a shared report. Flagging for whoever owns that product question.)
- **`/api/pokebin` and `/api/pokepaste`** — zod-validated, host-allowlisted, `redirect: "manual"`/`"error"`, size-capped via `readTextCapped`, separate timeouts. Only `fetchTeamLink`'s consumption of them is weak (N-2).
- **`useShareUrl.ts:267-280`** — every internal flag read off the `any` body is guarded (`=== true`, `!!`, `Array.isArray`, `typeof data !== "object"`), and the state itself goes through `parseFetchedShareState`. Two soft spots only: `data._forkedFrom as ForkedFromMeta | null` and `data._editToken as string | undefined`, both from our own API.
- **`FormPreview.tsx`, `ReportUnits.tsx`** apart from N-1 and the inferred return type of `useReportSpread` (`:17`, consumed structurally as `ReturnType<typeof useReportSpread>` at `:36` — annotate it, it is a cross-component contract now).
- Re-confirmed sound from 14-12: `stat-calculator.ts`'s `isSpFormSpread`/`convertToChampionsSp`, `showdown-parser.ts`'s `parseStatLine` guard, `redact-paste.ts`'s fail-closed `normalizePrivateFields`, `json-body.ts`, `og-sprite.ts`, `consent.ts`.

---

## 6. Conflict-risk summary

Checked against `.swarm/main-changed-files.md` (7 days). **Clean of recent churn — safe to touch:** every file in **N-1** (all nine), `team-links.ts` (N-2), `safe-storage.ts` (N-3), `SpeedTierChart.tsx` (N-4), `discord-bot.ts`/`search-vector.ts`/`species-spreads.ts`/`linear.ts` (N-5), `gemini.ts` (N-6), `cache.ts`, `db.ts`, `diff-state.ts`, `normalize-report.ts`, `url-codec.schemas.ts`, `useShareUrl.ts`, `report-summary.ts`, `collaboration-access.ts`, `type-chart.ts`, `dex-subset.ts`, `useSlideSystem.ts`, `NotificationBell.tsx`, `tsconfig.json`, `ci.yml`, `scripts/check.mjs`.

**On the 7-day list — coordinate or avoid:** `src/components/input/PasteInput.tsx` (import site for N-2, call site for N-3), `src/components/report/CommonModesSlide.tsx` (the `commonModesTitle` cast), `src/components/report/PokemonDetailSlide.tsx`, `TeamOverview.tsx`, `MatchupPlanSlide.tsx`, `pokemon-detail/CalcEntryGroup.tsx`, `src/lib/utils/move-type-style.ts`, `src/lib/utils/game-plan-helpers.tsx`, `src/lib/i18n/translations/en.ts` (needed if the `commonModesTitle` key is added).

Note that **none of this report's three ticket candidates touches a file on the list** — the only adjacency is N-2's import site, and the fix lives entirely inside `team-links.ts`.

**Intra-run conflict risk (this swarm, not `main`).** At the end of my pass the working tree carried
uncommitted edits by *other agents in this run* to `src/lib/validation/champions-legality.ts`,
`src/lib/import/team-photo/validate.ts`, `src/lib/sharing/team-graphic-image.tsx`,
`src/lib/accent-themes.ts`, `src/components/ui/ThemePicker.tsx` and several test files. I re-checked
after they appeared: the three `champions-legality.ts` line numbers cited in N-1 (`:283`, `:299`,
`:322`) and `validate.ts:153` still match exactly, so nothing in this report is stale. But N-1 and N-6
now overlap another agent's in-flight diff — whoever sequences the merges should land those two after
the peer changes, not in parallel with them.

---

## 7. Ticket candidates

**1. One `statTotal()` helper to retire nine `any` stat totals (and seven duplicate `StatName[]` literals)**
`priority: High · confidence: high · effort: S · conflict_risk: false`
Export `STAT_NAMES` + `statTotal(spread: StatSpread): number` from `src/lib/analysis/stat-calculator.ts`; replace `Object.values(...)/Object.entries(...)` at `champions-legality.ts:283,299,322`, `showdown-parser.ts:156`, `detect-archetype.ts:90`, `ReportUnits.tsx:28,32`, `PokemonCard.tsx:265`, `TeamStats.tsx:32`, `InlineDamageCalculator.tsx:95`, `paste-edit.ts:106`; collapse the duplicate literals in `stat-calculator.ts:51,67,318,354`, `spread-builder.ts:7`, `export-paste.ts:8`, `item-boosts.ts:38`. Why now: the defect reached *new* code on 18 Dec, so it is spreading, and it sits on the Reg M-D SP budget check. (§1 N-1)

**2. Validate the two external-JSON reads that are typed as if they were validated**
`priority: High · confidence: high · effort: S · conflict_risk: false`
(a) `team-links.ts:44-45` — one `typeof data.paste !== "string"` throw, mirroring `createPokePaste`; this is 14-12's RISK-2, unfixed and now covering two proxies. (b) `safe-storage.ts:156,180` — add the optional `ZodType<T>` parameter that `cacheGet` already has (VGC-146's pattern) and pass one at `useTeamMeta`, `useHiddenSlides` and `PasteInput.tsx:143`. Both are "a typed value that cannot actually be obtained", on the import path and the first-mount storage path. (§1 N-2, N-3)

**3. Close the two free gates: `noImplicitReturns` (2 errors) and the cypress typecheck step (0 errors)**
`priority: Medium · confidence: high · effort: S · conflict_risk: false`
Add `return;` at `NotificationBell.tsx:78` and `useShareUrl.ts:215`, turn on `noImplicitReturns` (the last VGC-261 near-miss, open since August); add `tsc -p cypress/tsconfig.json` as a `scripts/check.mjs` step — measured green this session, so it cannot fail the gate on day one, and it closes the "a spec can reference a renamed export and the gate stays green" hole. Optionally bundle `verbatimModuleSyntax` (also 0 errors) if the commit gets its own `next build`. (§3.1, §3.4)

*Deliberately not re-filed:* VGC-373 (`getDb()` row typing) — still step 1, still the single highest-leverage change in the repo, scope re-confirmed at ~285 casts / 438 API `any` reads.
