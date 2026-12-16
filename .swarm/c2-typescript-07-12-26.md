# C2 — TypeScript strictness audit

- **Date:** 2026-12-07 · **HEAD:** `062c22c` (main, 2026-12-03) · **TypeScript:** 5.9.3
- **Program:** 510 checked files (505 `.ts`/`.tsx` under `src/`, 108 non-test under `src/lib/`)
- **Mode:** READ-ONLY. No repo file was created, edited or deleted except this report. `tsconfig.json` untouched (verified: `git status` clean apart from this file). No commit, no build, no external send.
- **Method:** (1) real cold `tsc` runs for every flag claim — no estimates; (2) a full-program scan through the TypeScript compiler API that records, for **every** `as` expression, the *type of the operand* as the checker sees it (this is what the previous audits missed); (3) throwaway probe projects outside the repo to prove the proposed fixes compile.
- **Prior reports read:** `.swarm/c2-typescript-16-11-26.md` (most recent by date), `.swarm/c2-typescript-09-11-26.md`, `.swarm/c2-typescript-02-11-26.md`. Findings marked **NEW** / **PREVIOUSLY-REPORTED** / **FIXED SINCE**.

---

## 0. Headline

**Two headline numbers, both measured, not estimated:**

1. **`noUnusedLocals` + `noUnusedParameters` cost exactly 3 errors.** VGC-367's claim is **CONFIRMED**, to the number. Full list in §1.
2. **`any` is not absent from this repo — it is the type of every database row.** `@neondatabase/serverless` declares `QueryRows<false> = Record<string, any>[]`, so **146 non-test `as` casts in the DB layer have an operand of type `any`**. Deleting all 146 of them compiles green with zero other changes — I proved this with a probe. VGC-373's word "decorative" is not rhetoric; it is literally true.

The three prior C2 audits all reported "`any` count: 0" and described Neon rows as `Record<string, unknown>`. That was wrong on both counts, and it is why the DB layer was ranked last (finding #14, "no individual one is dangerous") instead of first. A cast from `unknown` is at least a *decision*; a cast from `any` is a comment with syntax. **NEW (corrects all three prior reports).**

### 0.1 Delta since 2026-11-16

| Prior finding | Status now |
|---|---|
| RISK-1 `ShareableStateSchema` genuinely diverges from `ShareableState` (`calcs` typed `unknown[]` vs `CalcEntry[]`) | **FIXED SINCE** (VGC-343). `CalcEntrySchema` is now `z.object({text, category: enum})` with the categories duplicated deliberately to keep zod out of the eager bundle. **I proved the divergence is gone**: `z.infer<typeof ShareableStateSchema>` now assigns to `ShareableState` with no cast (probe compiled clean; a control case with an extra required prop errored as expected). **The 3 `as ShareableState` casts are therefore now deletable with zero other change** — see N-2. |
| RISK-2 `migrateCalcEntries` passed garbage categories through | **FIXED SINCE.** `normalize-report.ts:20-24` now coerces an unrecognised category instead of passing it through, with a comment naming the bug. |
| RISK-3 `normalizePrivateFields` had no `Array.isArray` guard (privacy bypass) | **FIXED SINCE, and better than recommended.** Parameter is now `unknown`, and a present-but-malformed value **fails closed** (`return [...ALL_PRIVATE_FIELDS]`) rather than returning `[]`. Both casts at the call sites are gone. |
| RISK-4 `asPokemonTypes` — exported, documented, does no narrowing, 0 callers | **FIXED SINCE.** Deleted; zero matches repo-wide. |
| RISK-5 `diff-state.ts:102` element shape unchecked | **STILL LIVE**, unchanged. |
| RISK-6 `cacheGet<T>`'s unchecked `raw as T`; `cacheGet<ChampionsMetaResult>` passes no schema | **STILL LIVE**, unchanged. 1 of 6 call sites passes a schema (`og-image.ts:64`). |
| #7 `{} as Record<PokemonType, number>` (`type-chart.ts:225`) | Still live. |
| #8 `rawSubset as unknown as PackedDexSubset` (`dex-subset.ts:104`) | Still live. |
| #10 `tt as TeraType` inside its own guard (`showdown-parser.ts:131-132`) | Still live. |
| #11 `labels[stat as keyof typeof labels]` (`paste-edit.ts:106`) | Still live, still unreachable. |
| #12 `event.data as unknown as ClerkUserCreatedData` (now `:78`) | Still live. |
| #13 the same `t as unknown as Record<string, string \| undefined>` in 3 files | Still live (`i18n/index.ts:84`, `CommonModesSlide.tsx:108`, `useSlideSystem.ts:56`). |
| §5 `PokemonType` hand-duplicated | Still live. 18 literals re-listed in `types/pokemon.ts`, `type-chart.ts` (keys + `allTypes:219`), `type-colors.ts`, `showdown-parser.ts`, and `ALL_TYPES` in `DefensiveCoverageChart.tsx:11`, `OffensiveCoverageChart.tsx:14`, `CompareContent.tsx:103`. |
| 23 `src/lib` exports missing return types | Now **26** (§4). |
| 30 production non-null assertions, 0 dangerous | Re-verified: still 30, still 0 dangerous (§5). |
| §4 13 files outside the program | Still 13 (7 × `*.mjs`, 9 × `cypress/**/*.ts`; `**/*.mjs` still absent from `include`, `cypress` still excluded). |

**Four of the six RISK findings landed.** That is a good month, and it means this report's §2/§3 are the whole remaining surface.

---

## 1. VGC-367 — VERIFIED. Exactly 3 errors.

Measured, not estimated. Run from the repo with `tsconfig.json` **unmodified**, flags on the CLI:

```
node node_modules/typescript/bin/tsc --noEmit --incremental false --noUnusedLocals --noUnusedParameters
```

```
src/components/layout/Navbar.tsx(186,20): error TS6133: 'syncStatus' is declared but its value is never read.
src/components/report/MatchupPlanSlide.tsx(456,3): error TS6133: 'onResultChange' is declared but its value is never read.
src/hooks/useSlideSystem.ts(34,35): error TS6133: 'hiddenSlides' is declared but its value is never read.
```

**Exact count: 3.** Baseline control: the same command *without* the two flags exits 0 — so all 3 are attributable to the new flags and nothing else.

Per-flag attribution (two further separate cold runs):

| Flag | Errors | Sites |
|---|---:|---|
| `noUnusedLocals` | **2** | `src/components/layout/Navbar.tsx:186` `syncStatus`<br>`src/hooks/useSlideSystem.ts:34` `hiddenSlides` |
| `noUnusedParameters` | **1** | `src/components/report/MatchupPlanSlide.tsx:456` `onResultChange` |

All three are **destructuring bindings**, not statements — which is why the fix is three deleted identifiers:

- `Navbar.tsx:186` — `collaborators, syncStatus,` in the props destructure of the navbar. Delete the binding (the prop stays declared on the interface and is still passed by callers, so nothing else moves).
- `useSlideSystem.ts:34` — `analysis, speciesKeys, plans, hiddenSlides,` destructured from `opts`. `isHidden`/`toggleSlide` next to it are used, so only the one word goes.
- `MatchupPlanSlide.tsx:456` — `onResultChange` in `GamePlanSectionProps`' destructure. **This one deserves a second look before deletion**: it is a declared callback prop that the child never fires, i.e. dead API surface rather than a stray local. Check whether the parent expects result changes to propagate (a missing wire-up would be a real bug hiding behind the unused binding), then either wire it or delete the prop from the interface too.

**Cost vs. the ticket's claim:** the ticket says "down from ~21 to 3". The 2026-11-16 report also predicted ~21 (scaled from a 2026-10-26 measurement) and listed finds like a dead `toBase64Url` share-URL encoder, `data/tags.ts EventType`, `discord-bot.ts PRIORITY_LABELS` and three dead `*_I18N` maps in `ExploreFilters.tsx`. **None of those is reported now** — the intervening dead-code passes cleaned them up, which is exactly why the bill collapsed. The flags are now **free**.

**Recommendation: flip both, in one commit, tonight.** It is a 2-line `tsconfig.json` change plus 3 deleted identifiers in 3 files. Note the flags are *regression locks*, not cleanup — their value is stopping the next dead prop, and the 21 → 3 collapse is itself the argument for locking the door now.

**Conflict risk: none.** `Navbar.tsx`, `MatchupPlanSlide.tsx` and `useSlideSystem.ts` are all absent from `.swarm/main-changed-files.md`.

**Other flags, also re-measured cold this run** (same method — CLI flags, `tsconfig.json` untouched): I did **not** re-measure `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` or `noPropertyAccessFromIndexSignature` this run; the 2026-11-16 figures (~420 / ~78 / ~700) stand as the best available, and §2 changes the recommended order for the first of them (see §3.4).

---

## 2. VGC-373 — quantified precisely

### 2.1 The premise is understated, not overstated

`getDb()` returns `NeonQueryFunction<false, false>` (`src/lib/db.ts:3`). In
`node_modules/@neondatabase/serverless/index.d.ts`:

```
:822  export declare type QueryRows<ArrayMode extends boolean> =
          ArrayMode extends true ? any[][] : Record<string, any>[];
:669  (strings: TemplateStringsArray, ...params: any[]):
          NeonQueryPromise<ArrayMode, FullResults, … QueryRows<ArrayMode>>;
```

So a row field read is typed **`any`**, not `unknown`. Proof that the casts buy nothing (probe compiled clean, outside the repo):

```ts
declare const rows: Record<string, any>[];
const r = rows[0]!;
export const s: string = r.id;                        // no cast needed
export const d: Date   = r.created_at;                // no cast needed
export const o: Record<string, unknown> = r.data;     // no cast needed
export const n: number = r.count;                     // no cast needed
```

Nothing else flags them either: `eslint.config.mjs` is `eslint-config-next/core-web-vitals` + `/typescript` only, so none of `typescript-eslint`'s type-aware `no-unsafe-*` rules are on.

### 2.2 Exact counts (whole program, checker-verified operand types)

| Bucket | Non-test | In tests | Total |
|---|---:|---:|---:|
| **Casts whose operand is `any`, in a file that uses `sql`/`getDb` → direct Neon row field reads** | **146** | 10 | 156 |
| Casts whose operand is `unknown`, in a DB file → **second hop** through the JSONB `data` column, e.g. `(row.data as Record<string, unknown>).creatorName as string` | **91** | 49 | 140 |
| Casts of a whole rows array (`as ExploreReport[]`, `as Array<Record<string, unknown>>`, `as Promise<Array<…>>`) | **12** | — | 12 |
| **DB-boundary total** | **249** | 59 | **308** |
| Casts from `any` that are *not* DB (`res.json()`, `JSON.parse`, `CustomEvent.detail`) | 12 | — | 12 |
| All type assertions in the program (excl. `as const`) | 426 | 342 | 768 |

**VGC-373's "~290" is right.** The precise figure is **249 non-test / 308 including tests**, and the DB layer is **58% of every non-test assertion in the repo** (249 / 426).

Breakdown of the 146 directly-removable ones by target type:
`as string` 63 · `as Date` **34** · `as Record<string, unknown>` 22 · `as number` 19 · `as string | undefined` 3 · `as string | null` 3 · `as boolean` 2.

### 2.3 Where a generic `sql<T>` in `src/lib/db.ts` removes the most

The tagged-template call signature is **not** generic over the row type, so `sql<Row>\`…\`` does not work against the stock type. It does work against a 4-line intersection. **I compiled this, outside the repo, against the real `@neondatabase/serverless` d.ts:**

```ts
type TypedSql = NeonQueryFunction<false, false> & {
  <T>(strings: TemplateStringsArray, ...params: unknown[]): NeonQueryPromise<false, false, T[]>;
};
export function getDb(): TypedSql {
  return neon(process.env.DATABASE_URL!) as TypedSql;
}
```

Verified in the probe: `await sql<ShareRow>\`SELECT id, created_at, data FROM shares\`` types the rows; `first.created_at.getTime()` checks; and **the untyped call still works**, which matters because `src/app/api/explore/route.ts:75,286` composes `sql\`AND …\`` *fragments* as interpolated params. No call site changes shape — each one gains a `<RowType>` type argument.

**Concentration — 146 casts over 40 files, 59 distinct row shapes:**

| Rank | File | Casts | Row shapes | Cumulative |
|---:|---|---:|---:|---:|
| 1 | `src/app/api/creator/[name]/route.ts` | 18 | 4 | 18 |
| 2 | `src/app/api/explore/route.ts` | 18 | 3 | 36 |
| 3 | `src/app/api/comments/[shareId]/route.ts` | 8 | 2 | 44 |
| 4 | `src/app/api/user/reports/route.ts` | 8 | 1 | 52 |
| 5 | `src/app/api/spotlight/route.ts` | 7 | 3 | 59 |
| 6 | `src/app/api/user/drafts/route.ts` | 7 | 1 | 66 |
| 7 | `src/app/api/share/[id]/route.ts` | 6 | 3 | 72 |
| 8 | `src/app/api/user/collaborations/route.ts` | 6 | 1 | 78 |
| 9 | `src/app/api/user/collections/[id]/route.ts` | 5 | 1 | 83 |
| 10 | `src/lib/data/featured-teams.ts` | 5 | 2 | 88 |
| 11–17 | `share/[id]/collaborators` 4 · `user/saved` 4 · `q/[id]/page.tsx` 4 · `sitemap.ts` 3 · `lib/web-push.ts` 3 · `reactions/[shareId]` 3 · `share/[id]/fork` 3 | 24 | 11 | 112 |
| 18–40 | 23 files with 1–2 casts each | 34 | 26 | 146 |

**The top 10 files carry 88 of 146 (60%); the top 6 carry 66 (45%).** The tail is 23 files with one or two casts — real work, no leverage.

Two side-wins to fold in: `type SqlClient` is hand-duplicated in **three** files (`api/share/[id]/route.ts:23`, `lib/spreads/species-spreads.ts:45`, `lib/db/purge-satellites.ts:21`) — export it once from `db.ts`. And `species-spreads.ts:331` does `as unknown as Array<Record<string, unknown>>` where a single `as` would compile, because the operand is already `Record<string, any>[]` (**NEW**).

### 2.4 Diff size

| Component | Size |
|---|---|
| `src/lib/db.ts` — `TypedSql`, exported `SqlClient`, `getDb` return type | **+12 / −2** |
| Row interfaces (59 shapes; ~30 after deduping `shares`, which recurs in ~15 files — put them in `src/lib/db/rows.ts`) | **+150 to +300** |
| `<RowType>` type argument at ~59 query sites | ~59 lines edited |
| 146 cast deletions across ~115 distinct lines (several lines carry 2, e.g. `commentMap[r.share_id as string] = r.count as number;`) | ~115 lines edited |
| Delete 3 duplicate `SqlClient` aliases | −3, 3 files |
| **Total** | **≈ +300 / −170, ~420 changed lines, 41–42 files** |

**Tests need no changes.** I checked all 45 test files that mock `getDb`: every mock is handed over as `as never` or `as unknown as ReturnType<typeof getDb>`, both of which survive the widened type. That removes the single biggest cost I expected to find, and it is worth stating in the ticket.

### 2.5 Verdict on scope: **NOT a one-night job. Split it — into three, and only two of them are VGC-373.**

Four reasons, in order of weight:

1. **A `sql<T>` wrapper only touches 146 of the 249 casts.** The other 91 are the second hop into the `shares.data` JSONB column. You cannot type those with a row interface without asserting a shape for a column that genuinely holds arbitrary user JSON — which re-creates exactly the class of bug that RISK-1/RISK-3 just were. That hop needs a Zod schema parsed once per query site, which is a different change with a different risk profile and a different test burden. **Putting it in VGC-373 is what makes VGC-373 look like a one-nighter when it isn't.**
2. **The 34 `as Date` casts are decisions, not renames.** Writing `created_at: Date` in a row interface asserts how Neon parses `TIMESTAMPTZ` over the HTTP wire. Each one needs a `Date`-vs-`string` call, and getting one wrong produces `.toISOString is not a function` at runtime in a cron or an og:image route — green compile, 500 in production. That is 34 small judgement calls spread over ~20 route files.
3. **The shapes are not statically obvious in the two biggest files.** `explore/route.ts` assigns `rows` from **three different branches** (`:183`, `:207`, `:226`) plus a `Promise.all` of five parallel queries typed by hand at `:290-294`; `share/[id]/route.ts` has a `withFork` conditional that changes the column list. The other 38 files are a one-minute read each; these two are not, and they are 36 of the 146.
4. **The gate makes a 420-line diff the wrong unit.** CLAUDE.md requires `npm run check` plus cross-model review per change. One 42-file diff across every API route is a review nobody does properly, and `next build` + vitest green does not exercise a `TIMESTAMPTZ`-parsing assumption.

**Recommended split:**

| Ticket | Scope | Casts removed | Est. diff | Night |
|---|---|---:|---|---|
| **VGC-373a** | `db.ts`: `TypedSql` + exported `SqlClient`; retire the 3 duplicate aliases; convert the top 6 files (`creator/[name]`, `explore`, `comments/[shareId]`, `user/reports`, `spotlight`, `user/drafts`) | **66 (45%)** | ~+120 / −80, 10 files | 1 |
| **VGC-373b** | The remaining 34 files, 80 casts. Purely mechanical once 373a sets the pattern. | 80 | ~+180 / −90, 34 files | 1 |
| **VGC-373c** (new ticket, *not* 373) | Zod schema for the `shares.data` JSONB column; parse once per query site. | 91 | M–L | separate |

Fold the `as Date` audit into 373a as an explicit checklist item so the decision gets made once, in one file, before 373b copies it 34 times.

**Cheap alternative worth putting in the ticket for comparison:** because the operand is `any`, **deleting all 146 casts changes nothing and compiles green** (§2.1). That is a one-night, ~115-line, zero-risk deletion. It buys no type safety, but it stops 146 lines from *claiming* to be checks and makes the real boundary visible to the next reader. If VGC-373's value is "stop the decoration", that is the whole ticket in one night. If its value is "type the DB layer", it is three nights and a separate schema ticket. **The ticket currently conflates the two** — and that ambiguity, not the line count, is what needs resolving before anyone starts.

**Conflict risk (`.swarm/main-changed-files.md`):** 373a's six files are all clean. In 373b, three are on the changed list — `src/app/api/sync/[id]/route.ts` (1 cast), `src/app/api/team-graphic/route.tsx` (1), and `src/lib/spreads/species-spreads.ts` (5 + the double cast at :331). Do those three last or defer them. 373c's biggest file, `src/lib/sharing/team-graphic-image.tsx` (7 from-`unknown` casts), **is** on the changed list, as is `src/app/api/webhooks/posthog/route.ts` (4).

---

## 3. Other findings this run

### 3.1 `any`, `@ts-ignore`, `@ts-expect-error` — in repo source: still zero

- **0** explicit `: any` / `as any` / `any[]` / `Record<string, any>` / `<T = any>` in any `src/`, `cypress/` or `scripts/` file. The 3 ripgrep hits are the English word "any" in prose comments.
- **0** `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck` anywhere in the repo.
- The AST scan reports 51 `any` keywords and 87 `@ts-ignore`-family directives — **all 138 are in `.next/types/validator.ts`**, a Next.js build artifact that `tsconfig.json`'s `include` pulls in. Not repo code; ignore. Worth knowing so the next audit doesn't re-raise it.
- **33 implicit `any`s still exist outside the program** (§3.5), unchanged.

The repo's own JSON boundaries use `unknown` and narrow properly (`normalizeReportData(data: Record<string, unknown>)`, `r.get<unknown>`, `migrateCalcEntries(raw: unknown)`). The `any` problem is entirely imported from a dependency's `.d.ts`, which is why four audits in a row missed it.

### 3.2 NEW — the 3 `as ShareableState` casts are now pure decoration and deletable

`src/lib/sharing/url-codec.ts:132`, `src/hooks/useShareUrl.ts:98`, `:116`. VGC-343 tightened `CalcEntrySchema`, so the schema and the interface now agree. Probe result: `z.infer<typeof ShareableStateSchema>` assigns to `ShareableState` **with no cast**, and `Inferred["calcs"]` assigns to `ShareableState["calcs"]`. A deliberate control case (`ShareableState & {__nope: string}`) errored, so the probe is not vacuous.

Do the follow-through the prior report asked for, which is now free: delete the three casts and pin the schema —
`export const ShareableStateSchema: z.ZodType<ShareableState> = z.object({…})`.
That converts today's accidental agreement into a compiler-enforced one, so the next field added to `ShareableState` cannot drift again. **Effort XS. None of the 3 files is on the changed-files list.** This is the single best value-per-line item in the report.

### 3.3 Unsound generics — 2, both unchanged, both unchecked casts

| Site | Shape | Risk |
|---|---|---|
| `src/lib/cache.ts:29` `cacheGet<T>(key, schema?)` | `if (!schema) return raw as T;` | **PREVIOUSLY-REPORTED (RISK-6), still live.** 1 of 6 call sites passes a schema. `api/champions/meta/route.ts:31` `cacheGet<ChampionsMetaResult>(CACHE_KEY)` hands a stale Redis blob to the endpoint typed as valid; after any shape change the cache serves the old shape for a full TTL, silently. The other four (`<unknown>`, `<string>`, `<{spotlight: unknown}>`, `<Record<string, unknown>>`, `<{reports: unknown[]; nextCursor: string \| null}>`) are harmless. **Fix:** pass `ChampionsMetaResultSchema` at that one call site; then make `schema` required and rename the escape hatch `cacheGetUnchecked<T>`. |
| `src/lib/utils/safe-storage.ts:89` `readStorageJSON<T>(key, fallback)` | `return JSON.parse(stored) as T;` | **NEW to this report** (the prior audits counted 1 unconstrained generic; there are 2). Lower risk than `cacheGet` — the JSDoc says outright "The result is not validated; callers that migrate or check shape still must", and the data is the viewer's own localStorage. Honest debt, but it is the mechanism by which a stale localStorage shape from an older deploy reaches a consumer typed as current. Worth the same optional-`schema` treatment if `cacheGet` gets it. |

### 3.4 Unchecked assertions worth fixing, ranked

| # | Site | Issue | Status | Effort |
|---|---|---|---|---|
| 1 | `src/lib/utils/diff-state.ts:102` | `asArray` checks `Array.isArray` but not element shape, then `value as SerializedMatchupPlan[]`. Feeds `matchupPlansChanged` → `normalize(p)` reading `p.opponentLabel`/`p.gamePlans`. A `null` element throws inside the version-diff that gates whether a `share_versions` snapshot row is written — the table that ate 447 MB of the 512 MB Neon tier in July 2026. | PREVIOUSLY-REPORTED (RISK-5), still live. `SerializedMatchupPlanSchema` is already exported from `url-codec.schemas.ts`, so the fix is an import plus a `.safeParse`. | S |
| 2 | `src/lib/data/type-chart.ts:225` | `{} as Record<PokemonType, number>` claims all 18 keys, then relies on the hand-duplicated `allTypes` literal at `:219` to fill them. Add a `PokemonType` member without touching the literal → `undefined` typed `number` → `NaN` effectiveness, wrong defensive profile, no error. | PREVIOUSLY-REPORTED (#7), still live. | S (M with §3.6) |
| 3 | `src/lib/data/dex-subset.ts:104` | `rawSubset as unknown as PackedDexSubset` over a 127 KB positional-tuple JSON. The only thing tying the emitter's tuple layout to `PackedSpecies` is a hand-bumped `SCHEMA_VERSION` — and the emitter, `scripts/build-dex-subset.mjs`, **is never type-checked** (§3.5). Reorder two slots without bumping the integer and every fallback base stat is silently wrong. | PREVIOUSLY-REPORTED (#8), still live. | S — and the real fix is the `include` one-liner in §3.5 |
| 4 | `src/lib/parser/showdown-parser.ts:131-132` | `TERA_TYPES.includes(tt as TeraType)` — the cast sits on the argument of the guard that is supposed to justify it. Correct today; it teaches the idiom that produced the (now fixed) `MissingNo.` crash. Fix: `(TERA_TYPES as readonly string[]).includes(tt)` or one `isTeraType` predicate. | PREVIOUSLY-REPORTED (#10), still live. | XS |
| 5 | `src/lib/i18n/index.ts:84`, `src/components/report/CommonModesSlide.tsx:108`, `src/hooks/useSlideSystem.ts:56` | The same `as unknown as Record<string, string \| undefined>` written three times to read a key `TranslationKeys` does not declare. No runtime risk (the `Proxy` fallback degrades to English). Adding `commonModesTitle` to `TranslationKeys` retires all three. | PREVIOUSLY-REPORTED (#13), still live. Note `useSlideSystem.ts` is also a VGC-367 fix site — **do them in the same commit.** | XS |
| 6 | `src/lib/utils/paste-edit.ts:106` | `labels[stat as keyof typeof labels]` over `Object.entries(spread)`. Unreachable: every caller passes a literal `StatSpread`, and `parseStatLine`'s regex provably cannot add a key. | PREVIOUSLY-REPORTED (#11), still live, still unreachable. | XS |
| 7 | `src/app/api/webhooks/clerk/route.ts:78` | `event.data as unknown as ClerkUserCreatedData` — the closest thing in the repo to a genuinely unavoidable boundary cast. Narrow on `event.type` first and the double cast becomes single. | PREVIOUSLY-REPORTED (#12), still live. | XS |
| 8 | `src/lib/spreads/species-spreads.ts:331` | `as unknown as Array<Record<string, unknown>>` where a single `as` compiles, because the operand is already `Record<string, any>[]`. Cosmetic, but it is a double cast that reads as if something unsound were being forced. | **NEW.** **On the changed-files list.** | XS |

**Note on `noUncheckedIndexedAccess`:** §2 changes the staging argument. The prior report put "refactor the DB row boundary" as *step 2* of the NUIA rollout; the ~100 `rows[0]` reads it blames are reads off `Record<string, any>[]`, and **NUIA does not flag an index into a type whose value is `any`** — it produces `any`, not `any | undefined`. So the ~170 `src/app/api/**` NUIA errors the prior report attributed to the DB layer are probably substantially fewer than estimated, *and* VGC-373a/b would **increase** them by replacing `any` rows with real interfaces. Re-measure NUIA cold after 373b lands rather than before; the current ~420 figure is unreliable in both directions.

### 3.5 Files the compiler never sees — 13, unchanged

`"exclude": ["node_modules", "cypress"]`, and an `include` listing `**/*.ts`/`**/*.tsx`/`**/*.mts` but **not** `**/*.mjs`:

- **7 × `.mjs`**: `scripts/build-dex-subset.mjs` (the emitter #3 above trusts), `scripts/check.mjs` (the gate itself), `scripts/generate-move-names.mjs`, `scripts/generate-maskable-icon.mjs`, `scripts/generate-og-default.mjs`, `eslint.config.mjs`, `postcss.config.mjs`. `allowJs: true` is already set, so adding `**/*.mjs` to `include` starts checking them. Expect churn from the two config files — exclude those two by name if it's noisy.
- **9 × `cypress/**/*.ts`**: a spec can reference a renamed export and CI stays green (`ci.yml` runs typecheck/lint/vitest; Cypress is not in the gate). Fix: `cypress/tsconfig.json` + its own `tsc --noEmit` step.

This is still the largest *coverage* gap in the audit and the only place implicit `any` exists in repo code.

### 3.6 Structural root cause, unchanged: `PokemonType` hand-duplicated 8×

`src/lib/types/pokemon.ts:1` is a hand-written union of 18 literals; the members are re-listed by hand in `type-chart.ts` (`TYPE_CHART` keys and `allTypes:219`), `utils/type-colors.ts`, `parser/showdown-parser.ts`, and `ALL_TYPES` in `DefensiveCoverageChart.tsx:11`, `OffensiveCoverageChart.tsx:14`, `CompareContent.tsx:103`. Nothing derives from anything. Fix: `export const POKEMON_TYPES = […] as const;` + `export type PokemonType = typeof POKEMON_TYPES[number];`, then derive the rest. **Effort M, retires #2 and #4 above and prevents RISK-4's return.**

---

## 4. `src/lib/` exports with no explicit return type — 26 (was 23)

The 7 domain-math sites the prior report named, unchanged — `analysis/damage-calculator.ts:34 calculateReportDamage`, `analysis/spread-builder.ts:8 spreadTotal` / `:9 spreadRules` / `:40 spreadStats` / `:69 evaluateSpread`, `analysis/threat-matrix.ts:31 findCoverageGaps` / `:43 defensiveWeaknesses`. `spreadStats` is still the worst: it returns `@smogon/calc`'s `StatsTable` via `.rawStats`, so **a third-party type is the public return type of a `src/lib` function** and any `@smogon/calc` bump reshapes `SpreadBuilder.tsx` silently. `findCoverageGaps` still depends on TS 5.5 inferred type predicates for its public signature.

**NEW since 2026-11-16 (4 added):**

| Site | Note |
|---|---|
| `src/lib/api/report-summary.ts:7 reportSummaryFields` | **The one that matters.** Its inferred return type *is* the JSON shape of every `user/*` list row, and the body is six DB casts (`row.data as Record<string, unknown>`, `(data.paste as string) ?? ""`, …). Both ends of this function are unannotated: an `any` row in, an inferred object out. It is also a `src/lib/api/` shared helper that CLAUDE.md tells everyone to use instead of a local copy, so its shape is load-bearing for several routes. Annotate it, and fold it into VGC-373a. |
| `src/lib/api/search-vector.ts:21 weightedSearchVector` | Shared helper used in share INSERT/UPDATE. |
| `src/lib/collaboration-access.ts:31 collaborationAccess` | Returns the 400/401/403 discrimination for every collaboration route — a union worth writing down. |
| `src/lib/spreads/species-spreads.ts:301 buildSpeciesSpreadQuery` | Returns a raw `NeonQueryPromise`; exported purely so tests can assert the SQL. **On the changed-files list.** |

Remaining 15, I/O and glue, low priority: `discord-bot.ts:53`, `email.ts:32/81/183/324`, `i18n/index.ts:47/97`, `notifications.ts:10/32`, `posthog-server.ts:31`, `sharing/quick-share.ts:7/12/13`, `web-push.ts:5/13`.

The 344 total program-wide figure is noise: 318 are React components and route handlers in `src/app/**`/`src/components/**` where inferred `JSX.Element`/`Promise<Response>` is the convention.

---

## 5. Non-null assertions — 30 in production, 0 dangerous

Re-verified, same total as the prior two reports. Distribution: `SpreadBuilder.tsx` 8, `PokemonDropdown.tsx` 4, `ReportCard.tsx`/`SpeedTierChart.tsx`/`HomePageClient.tsx` 2 each, and 1 each in 12 other files (108 including tests).

Only **5 are in `src/lib/`**, and each was traced to its guard:

- `db.ts:4` `process.env.DATABASE_URL!` — env contract; `neon()` throws anyway. An explicit throw would give a better message. **Touch this during VGC-373a, since `getDb` is being edited anyway.**
- `analysis/stat-calculator.ts:225` `groups.get(key)!` — `key` came from `[...groups.keys()]`. Sound.
- `rate-limit.ts:24` `redis!`, `sharing/collaboration.ts:33` `char.codePointAt(0)!` — both provable.
- `spreads/species-spreads.ts:328` `speciesDisplayName(slug)!` — **NEW since 2026-11-16, and sound.** Guarded by `if (!isKnownSpeciesSlug(slug)) return …` on the line immediately above, and `speciesDisplayName:139` returns null on exactly the same predicate against the same `POKEMON_DATA` object. Same source of truth, so it cannot throw. (Cleaner as `const species = speciesDisplayName(slug); if (!species) return emptyAggregate(slug, false);` — one guard instead of two.) **On the changed-files list.**

The worst-smelling cluster is still `SpreadBuilder.tsx:52-53` — **8 assertions on 2 lines**, because `{outcome.stats && …}` narrows `stats` but not its siblings `before`/`wasted`. Fix with a discriminant (`ok: true`/`ok: false`). **`SpreadBuilder.tsx` is on the changed-files list** — defer.

None of the 30 can produce a wrong VGC stat or legality verdict; worst case is an unreachable render-time TypeError.

---

## 6. Conflict risk

Findings that touch a file in `.swarm/main-changed-files.md`:

| Finding | File | Advice |
|---|---|---|
| §3.4 #8 double cast; §4 `buildSpeciesSpreadQuery`; §5 `speciesDisplayName(slug)!` | `src/lib/spreads/species-spreads.ts` | Defer all three. Low value, active file. |
| VGC-373b (1 cast each) | `src/app/api/sync/[id]/route.ts`, `src/app/api/team-graphic/route.tsx` | Do last in 373b, or drop. |
| VGC-373c (7 and 4 casts) | `src/lib/sharing/team-graphic-image.tsx`, `src/app/api/webhooks/posthog/route.ts` | 373c is deferred anyway. |
| §5 non-null cluster | `src/components/report/SpreadBuilder.tsx` | Defer. |

**Everything in the recommended plan below is conflict-free.**

---

## 7. Recommended order

| Priority | Scope | Files | Effort |
|---|---|---|---|
| **P1** | **Flip `noUnusedLocals` + `noUnusedParameters`** (3 errors, §1), and in the same commit add `commonModesTitle` to `TranslationKeys` to retire the 3 double casts in §3.4 #5 — `useSlideSystem.ts` is touched by both. | `tsconfig.json`, `Navbar.tsx`, `MatchupPlanSlide.tsx`, `useSlideSystem.ts`, `i18n/index.ts`, `CommonModesSlide.tsx` | **XS** |
| **P1** | **Delete the 3 now-redundant `as ShareableState` casts and pin `ShareableStateSchema: z.ZodType<ShareableState>`** (§3.2). Free today; locks VGC-343's fix against future drift. | `url-codec.ts`, `url-codec.schemas.ts`, `useShareUrl.ts` | **XS** |
| **P2** | Add `**/*.mjs` to `include`; add `cypress/tsconfig.json` + a CI step (§3.5). 13 files, all 33 implicit `any`s, and the only thing that makes `dex-subset.ts:104`'s double cast actually checked. | `tsconfig.json`, `ci.yml` | **S** |
| **P2** | **VGC-373a** — `TypedSql` + exported `SqlClient` in `db.ts`; the top 6 route files; the `as Date` decision; annotate `reportSummaryFields`; replace `DATABASE_URL!` with a throw. **66 of 146 casts.** | `db.ts` + 10 | **M, 1 night** |
| **P3** | RISK-5 `diff-state.ts:102` element validation (§3.4 #1) — the one with a Neon-storage failure mode. | `diff-state.ts` | **S** |
| **P3** | RISK-6 — schema at `cacheGet<ChampionsMetaResult>`, then require `schema` and rename the escape hatch (§3.3). | `cache.ts`, `api/champions/meta/route.ts` | **S** |
| **P3** | **VGC-373b** — the remaining 34 files, 80 casts. Only after 373a sets the pattern. | 34 | **M, 1 night** |
| **P3** | §3.6 derive `PokemonType` from one `as const` array; retires §3.4 #2 and #4 structurally. | `types/pokemon.ts` + 7 | **M** |
| **P4** | §4 explicit return types on the 7 domain-math exports. | `analysis/` | **S** |
| **P4** | **VGC-373c (new ticket)** — Zod schema for the `shares.data` JSONB column; 91 casts. Then re-measure `noUncheckedIndexedAccess` cold (§3.4 note). | `src/app/api/**` | **L** |
