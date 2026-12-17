# C2 — TypeScript soundness audit

- **Date:** 2026-12-14 · **HEAD:** `d9549af` (main) · **TypeScript:** 5.9.3 · **Zod:** 4.6.6
- **Scope:** `src/` with `src/lib/` prioritised. 505 `.ts`/`.tsx` files scanned.
- **Mode:** READ-ONLY. No file under `src/` edited/created/deleted, no git state change, no `next build`. Writes: this file only (plus throwaway scripts in the session scratchpad).
- **Method:** two full-program **type-checker** passes using the TS compiler API against the repo `tsconfig.json` (not just syntax): (1) AST census of `AnyKeyword` / `AsExpression` / `NonNullExpression` / missing return types / unconstrained type params; (2) `checker.getTypeAtLocation()` on every identifier, property access and element access to find expressions whose **resolved type is `any`**. Plus ripgrep and manual data-flow tracing of each candidate.
- **Cold type gate re-run:** `tsc --noEmit --incremental false` → **exit 0, 0 errors.** Baseline is green.
- **Prior reports read:** `.swarm/c2-typescript-16-11-26.md`, `-09-11-26.md`, `-02-11-26.md`. §6 is the resolved/still-live delta.

---

## 0. Headline — and a correction to every prior C2 report

Prior C2 reports (26-10, 09-11, 16-11) all lead with **"`any` is completely absent from the
program: 0 explicit, 0 implicit."** That is true of the *source text* and false of the *type
system*, and the difference matters.

```
Syntactic any (what ripgrep/AST sees)          0
Expressions whose RESOLVED type is `any`    1,558  (non-test; 1,888 incl. tests)
  ↳ of those, property/index reads            642
      · "annotated" by an `as X` / Number() / String() / ! right at the read   231
      · read with no annotation of any kind, flowing straight into typed code  411
```

Two library types inject it, and `skipLibCheck: true` + `strict: true` cannot see either:

1. **`@neondatabase/serverless`**: `QueryRows<false> = Record<string, any>[]`
   (`node_modules/@neondatabase/serverless/index.d.ts:822`). `getDb()` returns
   `NeonQueryFunction<false, false>`, so **every field of every DB row is `any`.**
2. **`Response.json(): Promise<any>`** (TS DOM lib) and **`JSON.parse(): any`**.

So the ~290 `as` casts in the DB layer are not merely "decorative" — **they are the only type
information in the DB layer at all**, and the 411 reads with no cast are silent `any`s that no
tool in the repo reports. This is the single most important correction in this report: the
project's `any` count is not 0, it is ~1,558, and `noImplicitAny` cannot catch any of it because
nothing is *implicit* — it is all *inferred from a `.d.ts`*.

**VGC-373's premise is confirmed and the count is still right.** Non-test `as` assertions total
**426** (768 incl. tests); 215 of them are in `src/app/api/**` and the DB-shaped targets
(`as string` 154, `as Record<string, unknown>` 46, `as Date` 39, `as number` 24, plus
`string[]`/`string | undefined`/`Array<Record<string, unknown>>`) come to **~290**. Smallest real
fix in §3.1 — not re-filed, VGC-373 already exists.

**Where the risk actually is.** The core VGC maths remains the safest code in the repo:
`stat-calculator.ts` (`isSpFormSpread`, `convertToChampionsSp`) iterates an explicit
`const stats: StatName[]` everywhere and has 2 sound assertions; `showdown-parser.ts`'s
`parseStatLine` is regex-anchored through a `statMap` guard so it provably cannot inject a key
into a `StatSpread`; `analyze-team.ts` and `explore/chronological-cursor.ts` are clean.
The live risk is at the **browser-storage boundary** (§1.1) and the **external-fetch boundary**
(§1.2), both of which bypass helpers CLAUDE.md names as mandatory.

Also still true and worth keeping: **0** `@ts-expect-error` / `@ts-ignore` / `@ts-nocheck` in the
entire repo, tests included. Only **2** unconstrained exported generics. Only **30** non-null
assertions in production code.

---

## 1. These could throw or silently corrupt data in production

### RISK-1 — Unguarded `localStorage` on the homepage's first render path → blank paste box

`src/components/input/PasteInput.tsx:132,137,140,146,150,159,171,362` ·
`src/components/ui/WhatsNewModal.tsx:63,64,76,81,207` ·
`src/components/ui/SwipeHint.tsx:17,29,36` ·
`src/lib/utils/session-id.ts:5,8` · `src/lib/i18n/index.ts:53,65`

Reading `localStorage` **throws `SecurityError`** (not returns null) in Chrome/Edge with "Block
all cookies", in Firefox strict mode with site data blocked, and in embedded/WebView contexts;
writing throws `QuotaExceededError` in Safari private browsing. CLAUDE.md states the rule:
*"`src/lib/utils/safe-storage.ts` — SSR-safe localStorage … Use for all localStorage access."*
`readStorage`/`writeStorage` exist, are correct, and already wrap every access in try/catch.

Every hook obeys the rule — `useTeamReport.ts:56`, `useDarkMode.ts:15`, `useHomePage.ts:344`,
`useDamageCalcs.ts:52`, `StatColorNote.tsx:21` all have their own try/catch. **Five files do
not**, and they are the worst five:

- `PasteInput.tsx` is the homepage's primary input. The bare `localStorage.getItem("vgc-visited")`
  at `:132` runs in a `useEffect` with no try/catch. A throw there propagates out of the effect,
  React unmounts the subtree, and **the paste box the whole product depends on does not render**.
- `WhatsNewModal.tsx:63` and `SwipeHint.tsx:17` are the same pattern in effects mounted on most
  pages.
- `src/lib/utils/session-id.ts` is in `src/lib/` and is the clearest violation: it hardcodes
  `const KEY = "vgc-session-id"` **even though `STORAGE_KEYS.sessionId` already holds exactly that
  string**, and wraps nothing. `getSessionId()` is called from a click handler
  (`DoubleTapLikeOverlay.tsx:128,174`), an effect (`useSessionId.ts:10`), the feedback submit body
  (`FeedbackContent.tsx:94`) and `HomePageClient.tsx:653` — a throw breaks the like, the feedback
  submit, and the homepage effect respectively.
- `src/lib/i18n/index.ts:53` reads, and `:65` writes, raw. `I18nProvider` wraps `error.tsx`,
  `not-found.tsx`, `/compare`, `/feedback` and more, so a throw in its mount effect takes the
  page with it — and `:65` throws from inside the language-selector callback.

Not a type error today (the access is correctly typed `string | null`); it is a soundness hole in
the sense that matters — a typed value that cannot actually be obtained. The fix is mechanical and
makes the five files match the twelve that already do it right.

Side note on `i18n/index.ts:53`: `localStorage.getItem(STORAGE_KEY) as LanguageCode | null` is an
unvalidated cast of arbitrary storage content to a union, but it is immediately gated by
`if (saved && translationLoaders[saved])`, so it is sound. Replacing the raw read with
`readStorage` does not change that; it just stops the throw.

`TICKET: Route the last five raw localStorage callers through safe-storage | priority: High | confidence: high`
Files: `src/components/input/PasteInput.tsx` (**conflict_risk: true**),
`src/components/ui/WhatsNewModal.tsx` (conflict_risk: false),
`src/components/ui/SwipeHint.tsx` (conflict_risk: false),
`src/lib/utils/session-id.ts` (conflict_risk: false — also switch its hardcoded key to `STORAGE_KEYS.sessionId`),
`src/lib/i18n/index.ts` (conflict_risk: false — add `STORAGE_KEYS.reportLang` and use it).

---

### RISK-2 — `fetchPokePaste` returns an unvalidated `any` as `paste: string`

`src/lib/utils/pokepaste.ts:22-23`

```ts
export async function fetchPokePaste(url: string): Promise<PokePasteResult> {   // paste: string
  ...
  const data = await res.json();                 // any
  return { paste: data.paste, title: data.title ?? null };   // any laundered into `string`
}
```

`res.json()` is `any`, so `data.paste` is `any`, so a missing/non-string `paste` becomes a value
the compiler and all four call sites believe is a `string`. It then goes straight into the parser:
`PasteInput.tsx:225`, `TeamOverview.tsx:145`, `AddOpponentInput.tsx:55`,
`CompareContent.tsx:390` → `parseShowdownTeam(paste)` → `.split("\n")` →
**`TypeError: Cannot read properties of undefined (reading 'split')`** on the import path.

What makes this a finding rather than a hypothetical is the function **directly below it in the
same file**: `createPokePaste` at `:48` does
`if (!data.url || typeof data.url !== "string") throw new Error("PokéPaste response missing url")`.
The validation idiom is already written, one screen down, by the same author, for the same
upstream service. `fetchPokePaste` just does not call it. Today `src/app/api/pokepaste/route.ts:97`
always returns `{ paste: text }` from `res.text()`, so the hole is latent — but the proxy is the
only thing holding it closed, and a CDN/edge error page served with a 200 is exactly the case
`res.ok` does not catch.

`TICKET: Validate the PokéPaste proxy response the way createPokePaste already does | priority: High | confidence: high`
File: `src/lib/utils/pokepaste.ts:22-23` (conflict_risk: false). One `typeof data.paste !== "string"` throw.

---

### RISK-3 — `cacheGet<T>`'s unchecked `raw as T` still serves stale Redis shapes

`src/lib/cache.ts:29,35` · `src/app/api/champions/meta/route.ts:31` · `src/app/api/share/[id]/route.ts:193`

```ts
export async function cacheGet<T>(key: string, schema?: ZodType<T>): Promise<T | null> {
  const raw = await r.get<unknown>(key);
  if (!schema) return raw as T;        // ← the repo's only dangerous unconstrained generic
```

**Third report in a row carrying this finding, still unchanged.** VGC-146 added the `schema`
parameter precisely to close it; **1 of 6** call sites passes one (`og-image.ts:64`). The
dangerous caller is `cacheGet<ChampionsMetaResult>(CACHE_KEY)` — after any change to
`ChampionsMetaResult`, Redis serves the old shape for a full TTL, typed as valid, with no error
anywhere. `MetaSnapshot.tsx:38` then re-casts the route's own response
(`await res.json() as ChampionsMetaResult`), so there is no second checkpoint either.
`cacheGet<unknown>`, `<{spotlight: unknown}>`, `<string>` and `<{reports: unknown[]; …}>` are
harmless.

`TICKET: Require a Zod schema on cacheGet; rename the unchecked path cacheGetUnchecked | priority: Medium | confidence: high`
Files: `src/lib/cache.ts`, `src/app/api/champions/meta/route.ts`, `src/app/api/share/[id]/route.ts`, `src/components/champions/MetaSnapshot.tsx` (all conflict_risk: false).

---

### RISK-4 — `diff-state.ts` checks array-ness and not element shape, in front of the 447 MB table

`src/lib/utils/diff-state.ts:101-103`

```ts
function asArray(value: unknown): SerializedMatchupPlan[] {
  return Array.isArray(value) ? (value as SerializedMatchupPlan[]) : [];
}
```

Unchanged across three audits. Feeds `matchupPlansChanged` → `normalize(p)`, which reads
`p.opponentLabel` / `p.gamePlans` unguarded. A `null` or primitive element throws inside the
version diff, and that diff is what gates whether a `share_versions` snapshot row is written —
the table that consumed 447 MB of the 512 MB Neon free tier in July 2026 and whose coalescing
logic (`src/app/api/share/route.ts:400-410`) depends on this comparison returning honestly. A
thrown or wrong diff is a save failure or a storage incident, not just a bad render.
`SerializedMatchupPlanSchema` is already exported from `url-codec.schemas.ts` and is exactly the
right validator.

`TICKET: Validate matchup-plan elements in diff-state.asArray with SerializedMatchupPlanSchema | priority: Medium | confidence: high`
File: `src/lib/utils/diff-state.ts:101-103` (conflict_risk: false).

---

### RISK-5 — `migratePlan` indexes an `any` and produces a `[number|null, …]` tuple from it

`src/lib/utils/normalize-report.ts:64-65`

```ts
} else if (Array.isArray(plan.selectedIndices)) {
  bring = [ plan.selectedIndices[0] ?? null, plan.selectedIndices[1] ?? null,
            plan.selectedIndices[2] ?? null, plan.selectedIndices[3] ?? null ];
```

`bring` is declared `[number | null, number | null, number | null, number | null]`. The array-ness
is checked; the **element type is not**, and the elements are `any` (DB JSONB row). A legacy row
with `selectedIndices: ["0", "1"]` produces strings typed `number`, which are then used as roster
indices by `MatchupPlanSlide` — `yourPokemon["0"]` happens to work, `yourPokemon[0.5]` or
`yourPokemon[-1]` silently yields `undefined`, and the bring slot renders empty. Silent data loss
on the user's own game plans, on the DB read path, with no error. Lower than RISK-4 because it
degrades rather than throws.

`TICKET: Coerce selectedIndices elements to number|null in migratePlan | priority: Medium | confidence: med`
File: `src/lib/utils/normalize-report.ts:60-67` (**conflict_risk: true**).

---

## 2. The Champions legality module has an `any` in its SP budget check

`src/lib/validation/champions-legality.ts:284,321`

Prior reports assert *"`champions-legality.ts` contains **zero** type assertions and **zero**
non-null assertions"* — true, and it is why nobody looked further. The type-checker pass finds
**20 `any`-typed expressions in this file**, all from two lines:

```ts
const total = Object.values(p.evs).reduce((a, b) => a + b, 0);   // :284 → total: any
...
for (const [stat, value] of Object.entries(p.evs)) {             // :321 → value: any
  if (value > 252) { ... }
```

`StatSpread` is an interface with six declared `number` members and **no index signature**, so it
does not match `Object.values`' `{ [s: string]: T }` overload and TypeScript falls through to
`values(o: {}): any[]`. `total` is `any`, so **every comparison in the Reg M-A/B/C SP budget check
is an `any` comparison** — `total > CHAMPIONS_TOTAL_SP` (66), `total > 510`, `total < 510`,
`value > 252`. If a non-number ever reached `p.evs`, `a + b` would concatenate and `"0252" > 66`
would be a string/number comparison: a legal team flipped illegal, or an illegal one passed, with
the compiler silent. `Object.values` would also sum any extra key.

**Not reachable today** — `ParsedPokemon.evs` is always `defaultEvs()` + `Object.assign(evs,
parseStatLine(...))`, and `parseStatLine` writes only through `statMap` behind an `if (key)`;
share JSON carries `paste` as a *string* that is re-parsed, so deserialised data never becomes a
`StatSpread` directly. So: latent, not live.

What makes it worth fixing is that **the correct pattern is in the file next door**.
`stat-calculator.ts:318,354` both open with `const stats: StatName[] = ["hp","atk","def","spa","spd","spe"]`
and index through it — which is type-safe, extra-key-proof, and `any`-free. Two lines in
`champions-legality.ts` to match its own collaborator, and the only `any` in the Champions
legality path disappears.

`TICKET: Iterate StatName[] instead of Object.values/entries in the Champions budget check | priority: Medium | confidence: high`
File: `src/lib/validation/champions-legality.ts:284,321` (conflict_risk: false). Pattern to copy: `src/lib/analysis/stat-calculator.ts:318`.

---

## 3. The DB boundary — VGC-373 confirmed, with the smallest fix measured

### 3.1 Confirming the count and sizing the fix

| | count |
|---|---:|
| Non-test `as` assertions (excl. `as const`) | **426** |
| ↳ in `src/app/api/**` | 215 |
| ↳ DB-shaped targets repo-wide (`string` 154, `Record<string, unknown>` 46, `Date` 39, `number` 24, + `string[]`, `string \| undefined`, `Array<Record<string, unknown>>`) | **~290** ✅ |
| `any` property/index reads **with** an `as`/`Number()`/`String()`/`!` at the read | 231 |
| `any` property/index reads with **nothing** | **411** |

VGC-373 says ~290 and that is still accurate. What the ticket does not say, and what changes the
fix, is the **411**: for every three annotated row reads there are four with no annotation at all.
So this is not a cosmetic-cast cleanup — roughly 60% of the boundary is currently *unmarked*.

**Smallest real fix, in priority order:**

1. **One line in `src/lib/db.ts`.** Narrow the client's row type so `unknown` replaces `any`:
   ```ts
   type UnknownRow = Record<string, unknown>;
   export type SqlClient = NeonQueryFunction<false, false> &
     ((strings: TemplateStringsArray, ...params: unknown[]) => Promise<UnknownRow[]>);
   export function getDb(): SqlClient { return neon(process.env.DATABASE_URL!) as SqlClient; }
   ```
   This changes **no runtime behaviour at all** and keeps the ~290 existing casts compiling
   unchanged (they become load-bearing instead of decorative). It converts the 411 silent reads
   into compile errors — a bounded, mechanical fix list, concentrated in
   `src/app/api/discord/route.ts` (66), `cron/daily-ops` (32), `cron/weekly-report` (20),
   `share/route.ts` (18). **Do this first and alone**; it is the whole value of the ticket.
2. **Then** a `rows<T>(query, schema)` helper that Zod-parses once per query site, rolled out
   per-route, turning ~290 assertions into ~40. That is the `L`-effort half and should not block
   step 1. It is also the prerequisite for ever enabling `noUncheckedIndexedAccess`.

**Not a soundness hole, verified:** the routes are defensively coded by convention even though the
compiler checks nothing. `COUNT(*)` without `::int` returns a **string** over the Neon HTTP wire,
and every consumer I traced wraps it in `Number()` — `user/analytics/route.ts:141-172` (13 sites),
`cron/weekly-report/route.ts:77-79`, `creator/[name]/route.ts:96`. `RETURNING` reads are guarded
by `rows.length > 0` at `share/route.ts:372`, `versions/route.ts:159-162`, `oembed/route.ts:30`.
`share/route.ts:200`'s `oldRows[0].owner_id === authedUserId` is an `any === any` **authorization**
comparison — I checked whether a NULL `owner_id` could equal a null `authedUserId` and grant
ownership, and it cannot: `:155` returns 401 before it. All fine — and all fine *by hand*, which
is the argument for step 1.

`TICKET: (VGC-373, do not re-file) Narrow getDb()'s row type to Record<string, unknown> as step 1 | priority: High | confidence: high`
Files: `src/lib/db.ts` (conflict_risk: false) first; then the ~411 reads it surfaces, led by `src/app/api/discord/route.ts`, `src/app/api/cron/daily-ops/route.ts`, `src/app/api/cron/weekly-report/route.ts`, `src/app/api/share/route.ts` (all conflict_risk: true).

### 3.2 `linearQuery` returns `any` and infects every Linear caller

`src/lib/linear.ts:59-64` — `const data = await res.json(); … return data.data;` with no return
type, so `linearQuery` is `Promise<any>` and 24 downstream reads are `any`:
`labelsData.team.labels.nodes` (`:162`), `createLabel.issueLabelCreate.issueLabel.id` (`:178`),
`teamData.team.states.nodes.find(...)` (`:206`), `teamData.team.projects.nodes.find(...)` (`:210`),
`result.issueCreate.issue` (`:246`). A Linear GraphQL schema change or a partial-error response
(where `data.data.team` is `null` beside a populated `errors`) throws
`Cannot read properties of null` **four levels deep inside a cron**. Blast radius is limited to
`posthog-errors` / `daily-ops` / the feedback→Linear path, not user-facing, which is why this is
Medium.

`TICKET: Give linearQuery a generic return and narrow the Linear GraphQL reads | priority: Medium | confidence: high`
File: `src/lib/linear.ts` (**conflict_risk: true**).

### 3.3 Two double casts exist only because a helper has no return type

`src/lib/spreads/species-spreads.ts:331,413` —
`(await buildSpeciesSpreadQuery(getDb(), species)) as unknown as Array<Record<string, unknown>>`.
`buildSpeciesSpreadQuery` (`:301`) has **no declared return type**, so it infers Neon's
`NeonQueryPromise`, and awaiting it gives `Record<string, any>[]`, which needs `as unknown as` to
reach `Record<string, unknown>[]`. Annotate the helper and both double casts collapse to nothing.
These are 2 of only **7 non-test double casts in the entire repo** (the others:
`webhooks/clerk/route.ts:78`, `dex-subset.ts:104`, `i18n/index.ts:84`, `CommonModesSlide.tsx:108`,
`useSlideSystem.ts:56`).

`TICKET: Annotate buildSpeciesSpreadQuery's return type and drop both `as unknown as` | priority: Low | confidence: high`
File: `src/lib/spreads/species-spreads.ts:301,331,413` (**conflict_risk: true**).

---

## 4. The `ShareableState` boundary — RISK-1 of the last three reports is now *provably* closed, and the enforcing fix is free

`src/lib/sharing/url-codec.ts:132` · `src/hooks/useShareUrl.ts:98,116`

The 16-11 report's headline finding was that `ShareableStateSchema` and the `ShareableState`
interface **"do not actually match today"** (`CalcEntrySchema = z.unknown()` inferring
`unknown[]` against a declared `CalcEntry[]`), making the three `as ShareableState` casts
*"a lie, not a no-op"*.

**That divergence is fixed.** `url-codec.schemas.ts` now carries a real normalising
`CalcEntryListSchema` (`:88-96`) built on `normalizeCalcEntry`/`normalizeCalcCategory`, which
drops unrenderable entries and coerces unknown categories — with a long comment naming the exact
white-screen bug it closes (VGC-343).

**I verified the match mechanically rather than by eye.** Compiling, against the repo tsconfig,
both directions of assignability between `z.infer<typeof ShareableStateSchema>` and
`ShareableState` — including `calcs`, `commonModes.combinations`, `mvpIndex`, `matchupPlans`,
`spriteSettings`, and `tags` against `ReportTags` — produced **zero errors**. The two types are
now *mutually* assignable. The three casts are genuinely no-ops today.

Which makes the remaining fix unusually attractive: nothing enforces the match, but the annotation
that would enforce it **cannot break the build right now**, because the types already agree.

```ts
export const ShareableStateSchema: z.ZodType<ShareableState> = z.object({ … });
```

One annotation, verified green before it is written, and the compiler permanently owns a
relationship that has drifted at least once and caused a white screen. Every future drift becomes
a type error in CI instead of a render-pass `TypeError` in a stranger's browser. The three casts
can then be deleted.

`TICKET: Pin ShareableStateSchema to ShareableState with z.ZodType and delete the three casts | priority: High | confidence: high`
Files: `src/lib/sharing/url-codec.schemas.ts` (**conflict_risk: true**), `src/lib/sharing/url-codec.ts:132` (conflict_risk: false), `src/hooks/useShareUrl.ts:98,116` (**conflict_risk: true**).

---

## 5. Lower-severity and structural

### 5.1 Exported `src/lib/` functions with no explicit return type — now 26 (was 23)

The three new ones are all **shared helpers added in the last 30 days**, which is the worst place
for an inferred signature because CLAUDE.md now tells every route to use them:

| Site | Why it leaks |
|---|---|
| `src/lib/api/report-summary.ts:7` `reportSummaryFields` | CLAUDE.md: *"`reportSummaryFields` for `user/*` list rows."* Its inferred shape **is** the JSON contract of every `user/*` list endpoint, including documented key order. A body edit silently reshapes several public API responses. **conflict_risk: true** |
| `src/lib/api/search-vector.ts:21` `weightedSearchVector` | Returns Neon's `SqlTemplate` for interpolation into another `sql` tag. I checked this works and is tested (`__tests__/search-vector.test.ts` compiles both forms and asserts identical SQL + params) — but the contract "this is a composable fragment, not a promise to await" is the one thing a reader needs and the one thing the signature does not say. **conflict_risk: true** |
| `src/lib/collaboration-access.ts:45` `collaborationAccess` (was `:31` — another swarm agent added `hasPendingInvite` above it mid-audit; that new function *does* declare `Promise<boolean>`, so it is not a finding) | A **security** helper returning `{error: NextResponse} \| {sql, userId}`, narrowed by callers with `"error" in access`. Sound today only because the success branch happens to have no `error` key. Add one optional `error?` anywhere and `in`-narrowing silently stops discriminating — on the 400/401/403 gate for every collaboration route. Declare an explicit discriminated union. **conflict_risk: true** |
| `src/lib/spreads/species-spreads.ts:301` `buildSpeciesSpreadQuery` | §3.3 — directly causes two double casts. **conflict_risk: true** |

The 7 domain-math sites from the prior report are **all still unannotated** and still matter:
`analysis/damage-calculator.ts:34` (`survival`/`description` widen from literals, so no consumer
can switch exhaustively), `analysis/spread-builder.ts:8,9,40,69` (`:40` `spreadStats` returns
`@smogon/calc`'s `StatsTable` — **a third-party type is the public return type of a `src/lib`
function**, so any `@smogon/calc` bump reshapes `SpreadBuilder.tsx` silently),
`analysis/threat-matrix.ts:31,43` (`:31` relies on TS 5.5 inferred type predicates to strip
`null`, i.e. a compiler-version-dependent public signature). All conflict_risk: false.
Remaining 15 are I/O glue: `discord-bot.ts:53`, `email.ts:32/81/183/324`, `i18n/index.ts:47/97`,
`notifications.ts:10/32`, `posthog-server.ts:31`, `sharing/quick-share.ts:7/12/13`,
`web-push.ts:5/13`.

`TICKET: Annotate return types on the four new src/lib/api shared helpers, collaborationAccess as a discriminated union | priority: Medium | confidence: high`
Files: `src/lib/api/report-summary.ts`, `src/lib/api/search-vector.ts`, `src/lib/collaboration-access.ts`, `src/lib/spreads/species-spreads.ts` (all **conflict_risk: true**).

`TICKET: Annotate the 7 domain-math exports in src/lib/analysis | priority: Low | confidence: high`
Files: `src/lib/analysis/damage-calculator.ts:34`, `src/lib/analysis/spread-builder.ts:8,9,40,69`, `src/lib/analysis/threat-matrix.ts:31,43` (all conflict_risk: false).

### 5.2 Non-null assertions — 30 in production, **0 dangerous** (re-verified)

Every one traced to its guard. Re-checked this run, including the two the prior report left open:
`PokemonDropdown.tsx:54,59,83,94` — all four `selectedIndex!` sit inside `selected ? … : …`, and
`selected` is non-null only when `selectedIndex !== null` (`:50`). **Sound**, and the sibling
`speciesLabels?.[…]` is optional-chained anyway. `SpeedTierChart.tsx:204` `mon.itemBoost!` is
guarded by a `hasSpeedBoost` boolean (correct, but a boolean does not narrow — inline it as
`mon.itemBoost?.stat === "spe" ? mon.itemBoost.multiplier : 1`). `SpreadBuilder.tsx:54-55` is
still the worst-smelling: **8 assertions on 2 lines**, because `{outcome.stats && …}` narrows
`stats` but not its siblings `before`/`wasted` — fix with an `ok: true`/`ok: false` discriminant.
`stat-calculator.ts:225` `groups.get(key)!` (key from `[...groups.keys()]`),
`sharing/collaboration.ts:33` `char.codePointAt(0)!`, `rate-limit.ts:24` `redis!` are all provable.
`db.ts:4` `process.env.DATABASE_URL!` is an env contract — `neon()` throws anyway, but an explicit
throw would give a better message.

### 5.3 Structural: `PokemonType` is still hand-duplicated 8 times

Unchanged. `PokemonType` is a hand-written 18-literal union in `src/lib/types/pokemon.ts`, re-listed
by hand in `data/type-chart.ts` (`TYPE_CHART` keys), `data/type-chart.ts:219` (`allTypes`),
`utils/type-colors.ts` (`TYPE_COLORS` keys), `parser/showdown-parser.ts:5` (`POKEMON_TYPES`), and
`ALL_TYPES` in `DefensiveCoverageChart.tsx` / `OffensiveCoverageChart.tsx` / `CompareContent.tsx`.
Nothing derives from anything, so the compiler can check none of them against the others. This is
what keeps `type-chart.ts:225`'s `const profile = {} as Record<PokemonType, number>` alive (it
claims all 18 keys exist, then trusts the hand-copied `allTypes` to fill them — add a type without
touching the literal and every read of the new key is `undefined` typed `number`, i.e. `NaN`
effectiveness multipliers in a silently wrong defensive profile), and what
`showdown-parser.ts:131`'s `TERA_TYPES.includes(tt as TeraType)` teaches. Fix:
`export const POKEMON_TYPES = [...] as const;` + `export type PokemonType = typeof POKEMON_TYPES[number];`
then derive the other seven. Retires `type-chart.ts:225` and the `includes` cast together.

`TICKET: Derive PokemonType from one POKEMON_TYPES const and delete the 7 hand-copied lists | priority: Low | confidence: high`
Files: `src/lib/types/pokemon.ts`, `src/lib/data/type-chart.ts`, `src/lib/utils/type-colors.ts`, `src/lib/parser/showdown-parser.ts`, `src/components/report/DefensiveCoverageChart.tsx`, `src/components/report/OffensiveCoverageChart.tsx`, `src/components/compare/CompareContent.tsx` (all conflict_risk: false).

### 5.4 13 files the compiler never sees — the only *implicit* `any` in the repo

`"exclude": ["node_modules", "cypress"]` plus an `include` listing `**/*.ts`, `**/*.tsx`, `**/*.mts`
but **not** `**/*.mjs`:

- **4 × `scripts/*.mjs`** (17 untyped params), including **`scripts/build-dex-subset.mjs`** — the
  emitter whose positional tuple layout `dex-subset.ts:104`'s `rawSubset as unknown as
  PackedDexSubset` double cast trusts. The *only* thing tying the emitter's layout to
  `PackedSpecies` is a hand-bumped `SCHEMA_VERSION = 2` integer checked in `ensureSchema()`
  (`:143`). Reorder two tuple slots without bumping it and **every base stat in the fallback dex
  is silently wrong**. `allowJs: true` is already set, so adding `**/*.mjs` to `include` starts
  checking the emitter against the type it is supposed to satisfy. Expect churn from
  `eslint.config.mjs` / `postcss.config.mjs` being pulled in.
- **9 × `cypress/**/*.ts`** (16 untyped params). A spec can reference a renamed export and CI stays
  green: `ci.yml` runs `typecheck`/`lint`/`test`, and Cypress is in neither. Fix:
  `cypress/tsconfig.json` + its own `tsc --noEmit` step.

`TICKET: Add **/*.mjs to tsconfig include so build-dex-subset.mjs is checked against PackedSpecies | priority: Medium | confidence: high`
Files: `tsconfig.json` (conflict_risk: false), `scripts/build-dex-subset.mjs` (conflict_risk: false), `src/lib/data/dex-subset.ts:100-104` (conflict_risk: false).

`TICKET: Type-check cypress/ in CI with its own tsconfig | priority: Low | confidence: high`
Files: `cypress/tsconfig.json` (new), `.github/workflows/ci.yml` (**conflict_risk: true**).

### 5.5 Small residuals, all re-verified still live

- `src/app/api/webhooks/clerk/route.ts:78` `event.data as unknown as ClerkUserCreatedData` — the
  closest thing in the repo to a genuinely **unavoidable** boundary cast (Clerk's `WebhookEvent`
  union is wider than the handled case). Narrow on `event.type` first, then one `as`. conflict_risk: true.
- `src/lib/i18n/index.ts:84` + `CommonModesSlide.tsx:108` + `useSlideSystem.ts:56` —
  `t as unknown as Record<string, string | undefined>`, the same workaround written three times to
  read a `commonModesTitle` key `TranslationKeys` does not declare. No runtime risk (the `Proxy`
  at `i18n/index.ts:83-91` falls back to English). Add the key; all three vanish. `priority: Low`.
- `src/lib/utils/paste-edit.ts:106` `labels[stat as keyof typeof labels]` over
  `Object.entries(spread)` — same `Object.entries`-over-an-interface root cause as §2. Unreachable
  today (all callers pass a literal `StatSpread`); fix by iterating `StatName[]`. `priority: Low`.
- `src/lib/sharing/team-graphic-image.tsx:92,96-100` — `(data.paste as string) ?? ""` etc. over a
  raw JSONB column; `??` catches null, not a wrong type. A non-string `paste` → `.split` → 500 on
  `/api/team-graphic` and the publish-time og:image pre-render. Degraded unfurl card, not a wrong
  stat. `priority: Low`. conflict_risk: true.
- `src/app/api/webhooks/posthog/route.ts:123` `typeof r[2] === "string" ? JSON.parse(r[2]) : …` —
  unvalidated `JSON.parse` of a PostHog HogQL cell, inside a try/catch that returns `[]`. Benign.

### 5.6 Explicitly assessed and found SOUND (so nobody re-audits them)

- **`stat-calculator.ts` / the whole SP-vs-EV path.** `isSpFormSpread` (`:317`) and
  `convertToChampionsSp` (`:353`) both iterate an explicit `const stats: StatName[]`; `:58,74`
  `result as StatSpread` is a `Partial<StatSpread>` accumulator provably filled over all six
  `StatName`s on the line above (lazy, not dangerous — returning the literal directly is cleaner).
- **`showdown-parser.ts`.** `parseStatLine` (`:21-38`) matches
  `/^(\d+)\s+(HP|Atk|Def|SpA|SpD|Spe)$/i` and writes only through `statMap` behind `if (key)`, so
  it **cannot** inject a key into a `StatSpread`. `:84` `genderMatch[1] as "M" | "F"` — the regex
  is `/\s+\(([MF])\)\s*$/`.
- **`redact-paste.ts` — the prior report's RISK-3 is FIXED and fixed well.**
  `normalizePrivateFields` now takes `unknown`, has a real `Array.isArray` check, and
  **fails closed** (`return [...ALL_PRIVATE_FIELDS]`) on a present-but-malformed value, with a
  comment explaining that degrading to "nothing is private" leaked exactly what the creator hid.
  Better than the one-line fix that was recommended. `:30` `f as PrivateField` is guarded by
  `VALID_FIELDS.has(f)`.
- **`explore/chronological-cursor.ts`** (new, in the 30-day window) — fully typed, explicit return
  types, `Number.isNaN(Date.parse(...))` and `Number.isFinite(parseInt(...))` guards on every
  parse, tolerant of three legacy wire formats. No findings. Model for the rest of the repo.
- **`src/lib/import/limitless.ts`** — parses HTML strings into typed results, no `any`, no casts.
- **`src/lib/sharing/og-sprite.ts`** — zero `as`, zero `!`.
- **`src/lib/api/json-body.ts`** returns `{body: unknown}` (correct). **17 route files** use
  `readJsonBody`; the only raw `request.json()` sites are
  `user/collaborations/route.ts:72`, `share/[id]/collaborators/route.ts:95,207` (all
  `.catch(() => null)` then schema-parsed) and `webhooks/posthog/route.ts:277`
  (`const raw: unknown = await request.json()`). The body boundary is in good shape.
- **`useShareUrl.ts`'s fetch path** — `parseFetchedShareState()` (`:89-118`) runs
  `ShareableStateSchema.safeParse` with a documented legacy-tolerant retry, and the conflict
  baseline is seeded from the **validated** value, not the raw body, with a long comment on why.
  The prior report's DANGEROUS-4 is properly closed.
- **`src/lib/consent.ts:22`** — `JSON.parse` of a cookie, inside try/catch, then
  `Array.isArray(value?.categories)`. Sound.
- **`asPokemonTypes`** (prior RISK-4) — **deleted**. `toPokemonTypes` at
  `pkmn-dex-fallback.ts:52` is now the only narrow and is used at `:103` and `:171`.
- **Zod → widening:** only 2 `z.infer` sites in the repo (`og-image.ts:33`,
  `api/feedback/route.ts:40`), neither widened. 45 `safeParse` call sites, all checked. No schema's
  inferred type is widened away other than the `ShareableState` case in §4.

---

## 6. Previously reported, now resolved

Verified against the current tree, not taken on trust.

| Prior finding | Report | Status now |
|---|---|---|
| **RISK-1** `ShareableStateSchema` ≠ `ShareableState` (`CalcEntrySchema = z.unknown()` → `calcs` typed `CalcEntry[]` from `unknown[]`; crafted `#data=` link → `TypeError` in the React render pass) | 16-11 | **RESOLVED.** `CalcEntryListSchema` (`url-codec.schemas.ts:88`) normalises and drops unrenderable entries. I compiled both assignability directions schema↔interface: **0 errors, mutually assignable.** Only the three unenforced casts remain — §4, now a free fix. |
| **RISK-2** `migrateCalcEntries` passed any non-empty garbage `category` through, silently losing the user's calc | 16-11 | **RESOLVED.** `normalize-report.ts:28` now calls the shared `toCalcCategory` from the new `src/lib/utils/calc-category.ts`, with `DEFAULT_CALC_CATEGORY`. The two copies of the migration now agree, and the comment names the vanishing-calc bug. |
| **RISK-3** `normalizePrivateFields(data.privateFields as string[])` with no `Array.isArray` → redaction silently skipped, creator's hidden spreads/IVs/items served to public viewers | 16-11 | **RESOLVED, better than proposed.** Parameter is now `unknown`, `Array.isArray` is real, and a malformed value **fails closed** to all-private instead of returning `[]`. |
| **RISK-4** `asPokemonTypes` — exported, correctly named, correctly documented, did no narrowing, 0 callers; a loaded gun aimed at the just-fixed `MissingNo.` crash | 16-11 | **RESOLVED.** Deleted. `toPokemonTypes` is the only narrow. |
| **DANGEROUS-1** `entry.types as PokemonType[]` → `TypeBadge` crash on `MissingNo.` | 26-10 | **RESOLVED** (confirmed still fixed): `pkmn-dex-fallback.ts:52` filter + `TypeBadge` `?? NEUTRAL_TYPE_COLORS`. |
| **DANGEROUS-2** `[types[0]]` fabricating a `[undefined]` tuple | 26-10 | **RESOLVED** (still): returns `null` at 0 types. |
| **DANGEROUS-4** `state as ShareableState` on the API fetch path | 26-10 | **RESOLVED** (still): `parseFetchedShareState()`. |
| `i18n/index.ts:84` listed as one of three `t as unknown as` copies | 16-11 | **Partly resolved.** That line is now `en as unknown as Record<string, string>` inside the English-fallback `Proxy` — a different, benign cast. The `t as unknown as` workaround survives in `CommonModesSlide.tsx:108` and `useSlideSystem.ts:56` only (2 sites, not 3). |
| 23 `src/lib` exports missing return types | 16-11 | **Regressed to 26** — the 23 are unchanged and 3 new shared helpers joined them (§5.1). |
| "`any` is completely absent, 0 explicit and 0 implicit" | 26-10, 09-11, 16-11 | **Incorrect as stated** — true syntactically, false by type. 1,558 non-test `any`-typed expressions (§0). |

**Still live, unchanged, third report running:** `cache.ts:35` `raw as T` (RISK-3 here /
DANGEROUS-3 there), `diff-state.ts:102` `asArray` (RISK-4 / #8), `type-chart.ts:225`
`{} as Record<PokemonType, number>` (#7), `dex-subset.ts:104` double cast (#8),
`showdown-parser.ts:131` `tt as TeraType` (#10), `paste-edit.ts:106` (#11),
`webhooks/clerk/route.ts:78` (#12), `team-graphic-image.tsx:92` (#9), the `PokemonType`
duplication (§5.3), and the 13 unchecked files (§5.4).

---

## 7. tsconfig — strict-family flags

**Already ON:** `strict: true` (⇒ `strictNullChecks`, `noImplicitAny`, `strictFunctionTypes`,
`strictBindCallApply`, `strictPropertyInitialization`, `useUnknownInCatchVariables`,
`alwaysStrict`, `noImplicitThis`) plus VGC-261's five, each individually measured at 0 errors:
`noImplicitOverride`, `noFallthroughCasesInSwitch`, `noUncheckedSideEffectImports`,
`allowUnreachableCode: false`, `allowUnusedLabels: false`.

**Note on `noImplicitAny`:** the tsconfig comment credits it with the 0 `any` count. It is doing
less than advertised — it catches *implicit* `any` from untyped params, and **every one of the
1,558 `any` expressions in §0 is explicit in a `.d.ts`**, which `noImplicitAny` does not police
and `skipLibCheck: true` makes invisible. The flag is right to be on; the inference drawn from it
in three reports is not.

**Still OFF.** I did not flip any flag this run, so I am not restating the prior reports' measured
costs as if re-measured. The one thing I can say with new evidence: **`noUncheckedIndexedAccess`
remains gated on §3.1**, and the 411 unannotated `any` row reads are *why* — while rows are
`Record<string, any>`, indexed access returns `any` and the flag has almost nothing to narrow in
the API layer. Do `getDb()` first; re-measure NUIA after. `noImplicitReturns` is still the only
near-miss at 2 errors (`NotificationBell.tsx`, `useShareUrl.ts`). `verbatimModuleSyntax` measures
0 but changes import-elision *emit*, so it needs its own commit behind a real `next build`.

---

## 8. Recommended order

1. **RISK-1** — safe-storage, 5 files (§1.1). Highest real-user risk, mechanical, CLAUDE.md-mandated.
2. **RISK-2** — one `typeof` guard in `pokepaste.ts` (§1.2). Minutes; the idiom is 25 lines below.
3. **§4** — `ShareableStateSchema: z.ZodType<ShareableState>`. One annotation, **verified green
   before writing**, and the compiler permanently owns a relationship that has already shipped a
   white screen. Best value-per-line in the report.
4. **§3.1 step 1** — narrow `getDb()`'s row type in `src/lib/db.ts`. Zero runtime change;
   converts 411 silent `any`s into a bounded fix list. Land it alone.
5. **RISK-3 / RISK-4** — `cacheGet` schemas; `diff-state` element validation.
6. **§2** — `StatName[]` iteration in `champions-legality.ts`; **§5.1** — return types on the four
   new shared helpers.
7. **§5.4** — `**/*.mjs` in `include` (protects the dex-subset tuple contract); then §5.3, §5.5.

**Conflict-risk summary** (vs `.swarm/main-changed-files.md`, main's last 30 days): clean of
recent churn — RISK-2, RISK-3, RISK-4, §2, §3.1 step 1, §5.3, §5.4, and
`src/lib/utils/session-id.ts` / `src/lib/i18n/index.ts` / `WhatsNewModal.tsx` / `SwipeHint.tsx`.
Touching recently-changed files — `PasteInput.tsx` (RISK-1), `normalize-report.ts` (RISK-5),
`url-codec.schemas.ts` + `useShareUrl.ts` (§4), `linear.ts` (§3.2), `species-spreads.ts` (§3.3),
the four new `src/lib/api` helpers (§5.1), `ci.yml` (§5.4), `team-graphic-image.tsx` and
`webhooks/clerk/route.ts` (§5.5), and the four big API routes in §3.1's follow-up.
