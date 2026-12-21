# C2 — TypeScript strictness audit (21 Dec 2026)

Read-only audit. Baseline `tsc --noEmit --incremental false` (cold): **0 errors**.
Scope order: `src/lib/**` → `src/app/api/**` → components/hooks.

## Headline

This codebase has **zero explicit `any`** and **zero `@ts-ignore`/`@ts-expect-error`** in
non-test source. That is not an accident: `eslint-config-next/typescript` sets
`@typescript-eslint/no-explicit-any` to **error**, and `npm run check` fails on lint
errors. The ban works.

The consequence is the whole story of this audit: **because `any` cannot be written,
the unsoundness moved to where it is never written — the implicit `any` that
`res.json()` and `JSON.parse()` hand back, and the `as T` cast used to launder it.**
There are 0 explicit `any` and 228 `as`-casts. The lint rule sees none of them.
VGC-410 is not an outlier; it is the shape of every remaining type hole here.

---

## 1. `any` / implicit `any`

**Explicit `any` in non-test source: 0.** Confirmed across `src/`, `scripts/`,
`cypress/`, and `*.d.ts` (the only `.d.ts` is the generated `next-env.d.ts`).
No suppression comments. Nothing to file.

**Implicit `any` (the real population).** Two lib signatures return `any` and every
caller inherits it silently:

- `Response.json(): Promise<any>` — 76 call sites in non-test source.
- `JSON.parse(): any` — 22 call sites in non-test source.

Dangerous vs benign is decided entirely by what happens *next*, so they are
classified in §2 rather than counted here. The honest summary: ~30 of the 98
reach a typed slot with no runtime check; the rest are either zod-validated,
guarded with `typeof`, or immediately narrowed inside a `try` that returns a 400.

**In-repo precedent.** `src/hooks/useCollaborativeSync.ts:91-110` already documents
this exact class in a comment and does it correctly — parse to `unknown`, guard the
object, then zod-validate before anything typed sees it. That is the reference
implementation; the findings below are the files that did not follow it.

---

## 2. Unvalidated boundary parses — PRIORITY

### Helpers that already exist and should have been used

| Helper | Covers | Status |
|---|---|---|
| `src/lib/api/json-body.ts` (`readJsonBody`) | Inbound `request.json()` → `{body: unknown}` + 400 | Good: returns `unknown`, forcing a zod parse. Widely used. |
| `src/lib/sharing/url-codec.ts` (`parseFetchedShareState`, `ShareableStateSchema`) | Any `ShareableState` arriving from the network | Exists, lazily imported, **inconsistently applied** (F-1, F-2). |
| `src/lib/cache.ts` (`cacheGet<T>(key, schema?)`) | Redis payloads | Optional schema; `cache.ts:35` `return raw as T` when omitted. Documented (VGC-146). |

**The inbound direction is in good shape.** 22 API routes zod-`safeParse` their
bodies, and `readJsonBody` makes the `unknown` → schema step the path of least
resistance. **The outbound direction — responses we fetch — has no helper at all,
and that is where every finding below lives.**

### F-1 (CRITICAL) — unvalidated 409 body becomes editor state

`src/hooks/useShareUrl.ts:388` and `src/hooks/useShareUrl.ts:481`

```ts
const body = await res.json();                                    // any
if (res.status === 409 && body.state && Number.isInteger(Number(body.version)))
  setConflict({ state: body.state, version: Number(body.version) });
```

`setConflict` is typed `{ state: ShareableState; version: number }`. The only check
on `body.state` is **truthiness** — `"x"`, `42`, `[]` all pass. Blast radius, traced:

```
409 body.state (unvalidated any)
  → setConflict → conflictRef.current
  → resolveConflict("remote")            useShareUrl.ts:152-157
  → applyRemoteState(state)              useHomePage.ts:471-474
  → setPaste(state.paste); parseTeam(state.paste)   useHomePage.ts:438-439
  → autosave writes it back to Neon
```

`parseTeam(undefined)` throws in the parser; worse, a partially-shaped object is
accepted and **persisted over the user's real report**.

This is not an oversight the file is unaware of. Twenty lines above, at
`useShareUrl.ts:276-299`, the load path carries a comment that states the invariant
explicitly: *"The conflict baseline is captured from the VALIDATED state, never from
`state` (the raw body)"* — and `useCollaborativeSync.ts:103-106` says a shape
*"rejected as corrupt on page load cannot be injected into a live editor instead."*
**The 409 path violates both, in the same file, for the same `conflictRef`.**

Fix: `parseFetchedShareState(body.state)` (already imported in this file) and drop
the conflict if it returns null.

### F-2 (HIGH) — version-compare response cast straight to `ShareableState`

`src/components/home/HomePageClient.tsx:363`

```ts
const { data: oldData, editorName: versionEditor } =
  await res.json() as { data: ShareableState; editorName?: string | null };
```

Same remote shape as F-1, same schema available, no validation. Feeds
`computeVersionDiff(currentState, oldData, …)`. Lower blast radius than F-1 — it
renders a diff rather than replacing live state — but it crashes the version-compare
modal on any shape drift, and it is the second of three `ShareableState`-from-network
paths where only one validates.

### F-3 (HIGH) — archetype twin in the team-link fetch

`src/lib/utils/team-links.ts:44-45`

The exact VGC-410 shape: `const data = await res.json()` → `return { paste: data.paste, … }`
against a declared `Promise<TeamLinkResult>` with `paste: string`, no check.

**Fixed on disk mid-audit** (another swarm agent); the file now reads
`if (typeof data.paste !== "string") throw …` at line 48 with a VGC-410 reference.
Recorded as **confirmed and resolved** — do not re-file. Note the fix also tightened
`title` to a `typeof` check, which the original did not have.

### F-4 (MEDIUM) — declared-type laundering in server code

- `src/app/api/cron/posthog-errors/route.ts:68` — `const data: PostHogErrorResponse = await res.json();`
  **The purest VGC-410 instance left**: a type annotation, not even a cast, on an
  untyped parse. `data.results ?? []` softens it, but every field read downstream is
  unchecked. Third-party API (PostHog), so drift is outside our control. Cron-only
  → a failed Monday ticket sync, not user-facing.
- `src/app/api/cron/weekly-report/route.ts:19` — `return (await res.json()).data;` then
  `completed.team.issues.nodes` at :36-38. Three unchecked hops; a Linear GraphQL
  error response (which returns `{errors}` and `data: null`) throws `TypeError` on
  `.team`. The whole digest is inside a try/catch, so it degrades to a missing
  Discord post.
- `src/lib/linear.ts:59-62` — `data.errors?.length` / `data.errors[0].message` on an
  untyped body. Optional-chains the probe then indexes unguarded.
- `src/lib/email.ts:93` — `{ ok: true, data: await res.json() }`. `data` escapes as
  `any` into callers. Resend response is not read for fields today; cheap to fix,
  low urgency.

### F-5 (MEDIUM) — component fetches cast to their display type

- `src/components/champions/MetaSnapshot.tsx:38` — `await res.json() as ChampionsMetaResult`
- `src/components/social/CommentSection.tsx:59` — `res.json() as Promise<{ comments: Comment[]; nextCursor: string | null }>`
- `src/components/explore/ExploreContent.tsx:113` — `res.json() as Promise<{…}>`

All three call our own API, so drift requires us to break our own contract — but
these are the sites that make such a break a white screen instead of a caught error.
Same-origin keeps this at medium.

### F-6 (MEDIUM) — `localStorage` reads are typed but never validated

- `src/lib/utils/safe-storage.ts:160` — `JSON.parse(stored) as T | null`
- `src/lib/utils/safe-storage.ts:184` — `JSON.parse(stored) as T` (session variant)

The central helper every storage read goes through, so the blast radius is the whole
app. It is **deliberate and documented** (:144-153: *"The result is not validated
beyond nullishness; callers that migrate or check shape still must"*), and the
docblock records a real past incident — a stored literal `"null"` returned as `T`
crashed `useTeamMeta` reading `meta.roles`. Note the session variant at :184 is
missing the `?? fallback` nullish guard that was added to :160 after that incident,
so a stored `"null"` still escapes as `T` from `readSessionStorageJSON`. **That
asymmetry is a real, small, isolated bug** — worth a ticket on its own.

The caller contract is honoured unevenly. Good: `useDamageCalcs.ts:54,75` runs
`migrateCalcs()`. Bad: `src/hooks/useMatchupPlans.ts:120` —
`const parsed: LegacyPlan[] = JSON.parse(raw);` then `.map(migratePlan)`. Declared-type
laundering again, and `.map` on a non-array throws. Caught by the caller's try/catch
at :139, so it degrades to empty plans rather than crashing. Medium.

### F-7 (LOW) — remaining boundary reads, classified benign

- `src/hooks/useCollaborativeSync.ts:145` — `const { collaborators: count } = JSON.parse(e.data)` →
  `setCollaborators(count)`. Unvalidated, but the surrounding `version` handler in the
  same file is the model implementation. Renders a presence count; inconsistent with
  its own neighbour, trivial to fix. **Lowest-effort/highest-symbolism fix in the file.**
- `src/app/api/discord/route.ts:124` — `JSON.parse(rawBody)` **after** tweetnacl
  signature verification and a staleness check (:119-123). Trusted signer; uses
  `body.data?.name`. Benign.
- `src/app/api/quick-share/route.ts:17` — `validateQuickPaste(JSON.parse(body).paste)`
  inside a try that returns 400. Benign (this is the correct shape).
- `src/lib/consent.ts:22` — guarded with `Array.isArray(value?.categories)` and a
  catch. Benign.
- `src/app/api/cron/weekly-report/route.ts:102` — `JSON.parse(readFileSync(package.json))`.
  Our own build artifact. Benign.
- `src/app/api/webhooks/posthog/route.ts:288` — `const raw: unknown = await request.json();`
  **Correct**: annotated `unknown`. Use as the in-repo example of the right habit.
- `src/lib/import/team-photo/gemini.ts:125-149` — zod `GeminiResponseSchema` then
  `PhotoTeamSchema` on an LLM response. **Best-in-repo**; the least trustworthy
  boundary in the product is the most carefully validated one.

### Env vars and DB rows

Env: only two `process.env.X!` in non-test source, both `DATABASE_URL`
(`src/lib/db.ts:4`), and `src/lib/db-availability.ts` exists specifically to handle
its absence. Clean.

DB rows: `getDb()` returns `NeonQueryFunction<false,false>`, whose rows are
`Record<string, unknown>`, so **every column read is an `as` cast** — ~100 sites,
the bulk of the 228. Pattern `(row.created_at as Date).toISOString()` appears ~20
times (`src/app/api/user/reports/route.ts:47-48`, `drafts/route.ts:50-51,73-74`,
`spotlight/route.ts:68-69`, `collaborations/route.ts:46-49`, `saved/route.ts:43-44`,
`collections/route.ts:59-60`, `feed/route.ts:31`, `notifications/route.ts:66`).
Correct today — the Neon driver parses `timestamptz` to `Date` — but it is an
unchecked assumption repeated 20 times, and `.toISOString()` on a string throws.
`src/app/q/[id]/page.tsx:28` casts the same column class as `string`
(`new Date(row.expires_at as string)`), so **one of the two is lying**; it survives
only because `new Date(aDate)` happens to work. Worth one typed row-mapper, not 20
tickets.

---

## 3. Missing return types on exported functions

Measured via the TypeScript AST (exported `function` decls and exported
arrow/function-expression consts, non-test files).

**Total: 356.** Breakdown:

- **84 are Next.js route handlers** (`export async function GET/POST/PATCH/DELETE`).
  Framework-constrained, inferred `Promise<NextResponse>`. Ignore.
- **~247 are React components and `page.tsx`/`layout.tsx` exports.** Conventional.
  Ignore.
- **25 are in `src/lib/`** — the only ones that matter, since these are the
  cross-module contracts of the correctness-critical core:

```
src/lib/analysis/damage-calculator.ts:34   calculateReportDamage
src/lib/analysis/spread-builder.ts:8       spreadTotal        (const)
src/lib/analysis/spread-builder.ts:9       spreadRules
src/lib/analysis/spread-builder.ts:40      spreadStats
src/lib/analysis/spread-builder.ts:69      evaluateSpread
src/lib/analysis/threat-matrix.ts:31       findCoverageGaps
src/lib/analysis/threat-matrix.ts:43       defensiveWeaknesses
src/lib/api/report-summary.ts:7            reportSummaryFields
src/lib/api/search-vector.ts:21            weightedSearchVector
src/lib/collaboration-access.ts:45         collaborationAccess
src/lib/discord-bot.ts:53                  postFeedbackEmbed
src/lib/email.ts:103                       sendCommentNotificationEmail
src/lib/email.ts:348                       buildWeeklySummaryHtml
src/lib/feature-flags.ts:2                 isPhotoImportEnabled   (const)
src/lib/i18n/index.ts:46                   I18nProvider
src/lib/i18n/index.ts:96                   useTranslation
src/lib/notifications.ts:10                createNotification
src/lib/notifications.ts:32                notifyFollowers
src/lib/posthog-server.ts:31               captureServerEvent
src/lib/sharing/quick-share.ts:7           validQuickId       (const)
src/lib/sharing/quick-share.ts:12          newQuickToken      (const)
src/lib/sharing/quick-share.ts:13          hashQuickToken     (const)
src/lib/spreads/species-spreads.ts:301     buildSpeciesSpreadQuery
src/lib/web-push.ts:5                      pushConfiguration
src/lib/web-push.ts:13                     sendSocialPush
```

Highest value of these: the five `spread-builder.ts` / `threat-matrix.ts` exports
(SP/EV spread evaluation and type coverage are the product's core claims — an
inferred return type here changes silently when the body changes) and
`collaboration-access.ts:45 collaborationAccess`, which is an **authorization**
boundary returning a 400/401/403-or-pass union that should be stated, not inferred.
24 of the 25 remaining `src/lib` hooks and helpers are plain mechanical annotations.

Note `noImplicitReturns` is **not** what catches these — it measures 2 errors (§5).

---

## 4. Unsound generics and unsafe casts

**Non-null `!` assertions: 9 in non-test source.** Remarkably low. Assessed:

| Site | Verdict |
|---|---|
| `src/components/report/FormPreview.tsx:24` | **Genuinely unsound.** `choices.find(c => c.species.toLowerCase() === species)!.species` — `find` can return `undefined`. The `!choices` guard on :23 proves the map has an *entry*, not that the entry *contains* this species. A form table where a species key maps to a list not containing itself throws on render. Worst of the nine. |
| `src/components/report/SpeedTierChart.tsx:22` | Safe — `if (!has) set(…, [])` immediately above. Idiomatic. |
| `src/components/report/SpeedTierChart.tsx:204` | Safe — gated by `hasSpeedBoost = mon.itemBoost?.stat === "spe"` on :203. |
| `src/components/report/TeamStats.tsx:32` | Safe — `.filter(p => p.data?.baseStats)` on :31. |
| `src/components/report/SpreadBuilder.tsx:54,55` | Safe — `outcome.stats &&` / `outcome.wasted &&` guards in the same expression. |
| `src/components/report/MatchupPlanSlide.tsx:286` | `mon.calculatedStats![stat]` — needs a look; guard not local to the line. |
| `src/components/explore/ReportCard.tsx:293` | `report.tags!.eventType` — needs a look; `tags` is optional on `ExploreReport`. |
| `src/lib/import/team-photo/validate.ts:153` | Safe — `sp` narrowed earlier in the function. |

**Unsound generics: 3**, all documented and deliberate:
- `src/lib/cache.ts:35` — `if (!schema) return raw as T` (VGC-146). Schema is opt-in;
  the callers that skip it are accepting the cast knowingly.
- `src/lib/utils/safe-storage.ts:160,184` — see F-6; `:184` is the one with a real gap.

**Double casts (`as unknown as`): 2 in non-test source** —
- `src/lib/data/dex-subset.ts:104` — `rawSubset as unknown as PackedDexSubset`. A
  build-time JSON artifact reinterpreted as packed tuples. Mitigated by
  `SCHEMA_VERSION = 2` bumped in lockstep with `scripts/build-dex-subset.mjs` and
  `src/lib/data/__tests__/dex-subset.test.ts`. Acceptable, but note the version
  constant is declared and the cast does not check it at this line.
- `src/app/api/webhooks/clerk/route.ts:79` — `event.data as unknown as ClerkUserCreatedData`
  then `data.email_addresses.find(…)` on :81. Double cast on a **third-party webhook
  payload**, bypassing the type system entirely. Post-svix-verification so the sender
  is trusted, and `!primaryEmail?.email_address` guards the result, but
  `data.email_addresses` itself is unguarded — a Clerk payload change throws
  `TypeError` and returns 500, which svix then retries. **Medium.**

`src/lib/spreads/species-spreads.ts:331,421` also use `as unknown as Array<…>` on raw
SQL results — the DB-row story from §2, not separate findings.

---

## 5. tsconfig posture

`strict: true`, plus `noImplicitOverride`, `noFallthroughCasesInSwitch`,
`noUncheckedSideEffectImports`, `allowUnreachableCode: false`, `allowUnusedLabels: false`,
`noUnusedLocals`, `noUnusedParameters`. This is already a well-above-average posture,
and the inline comments show flags were **measured, not assumed** (VGC-261, VGC-367).

I re-measured every remaining strict-family flag **cold**, via CLI flags only — no
file was modified:

| Flag | Errors | Assessment |
|---|---:|---|
| `noImplicitReturns` | **2** | `src/components/ui/NotificationBell.tsx:78`, `src/hooks/useShareUrl.ts:215`. **Exactly matches the tsconfig comment** — the note is accurate and current. Two fixes from free. **Turn this on.** |
| `exactOptionalPropertyTypes` | **91** | Concentrated in UI prop-spreading: `HomePageClient.tsx` (10), `useHomePage.ts` (7), `TeamReport.tsx` (7), `TeamOverview.tsx` (7), `TournamentMode.tsx` (6). Only 8 in `src/lib`. Real but low-yield — mostly `{...(x && {k: x})}` spread idioms, not bugs. Defer. |
| `noUncheckedIndexedAccess` | **738** (322 non-test) | See below. |
| `noPropertyAccessFromIndexSignature` | **872** | Mostly stylistic (`obj.foo` → `obj["foo"]`). Poor value for the churn. **Do not enable.** |
| `verbatimModuleSyntax` | **0** | Confirms the tsconfig comment. Still correctly held back — it changes import-elision *emit*, not just diagnostics, so it needs its own commit behind a real `next build`, which I am not permitted to run. |

**`noUncheckedIndexedAccess` is the one with correctness teeth, and it points
straight at the parser and stat calculator.** 416 of the 738 are in test files
(noise). The non-test hits cluster exactly where this audit was told to look:

```
src/lib/parser/showdown-parser.ts      8   (:35,36,88,89,104,105,124,219)
src/lib/utils/paste-edit.ts            7
src/lib/utils/random-accent.ts         7   (all one unguarded `palette`, :99-107)
src/lib/import/team-photo/validate.ts 10
src/lib/analysis/stat-calculator.ts    3   (:218,219,221)
src/lib/analysis/detect-regulation.ts  1   (:126)
src/lib/data/pkmn-dex-fallback.ts      2
```

Spot-checked, these are mostly regex-capture reads that are safe in practice because
the regex guarantees the group — e.g. `showdown-parser.ts:35` `parseInt(match[1], 10)`
after `/^(\d+)\s+(HP|Atk|…)$/` matched. But two are worth reading properly:

- `src/lib/analysis/stat-calculator.ts:212-224` — the Champions SP remainder
  redistribution indexes `trimmed[s]` / `remainder[stat]` on
  `Record<string, number>` and uses `groups.get(key)!` at :225. Hand-rolled
  largest-remainder apportionment over the 66-SP budget. The indexed reads are keyed
  by the same `stats` array that populated them so they hold, but this is the single
  most correctness-critical function in the product and it is the one place where
  `!` and unchecked indexing meet.
- `src/lib/analysis/detect-regulation.ts:126` — `parsed.species.split("-")[0].toLowerCase()`.
  `split` always yields ≥1 element, so it is safe; flagged only for completeness.

Enabling the flag repo-wide is a 322-site change and not worth it as one commit.
`champions-legality.ts` — the legality core — has **zero** hits, which is a genuinely
good signal.

**Recommendation on posture:** enable `noImplicitReturns` (2 fixes). Leave the rest,
and record the measured numbers above in the tsconfig comment block so the next
audit does not re-measure. The existing comment convention there is excellent and
should be extended rather than replaced.

---

## Ranked summary (by blast radius, not count)

| # | Finding | file:line | Impact |
|---|---|---|---|
| 1 | Unvalidated 409 body → `ShareableState` → editor → DB | `src/hooks/useShareUrl.ts:388`, `:481` | **Corrupts and persists a user's report.** Violates the invariant stated at `:284` in the same file. |
| 2 | `res.json() as { data: ShareableState }`, no validation | `src/components/home/HomePageClient.tsx:363` | Version-compare modal crashes on shape drift. |
| 3 | `find(...)!.species` — `find` can be `undefined` | `src/components/report/FormPreview.tsx:24` | Render crash on a form table the guard does not actually cover. |
| 4 | Double cast on third-party webhook payload | `src/app/api/webhooks/clerk/route.ts:79` | 500 + svix retry storm on a Clerk payload change. |
| 5 | `readSessionStorageJSON` missing the `?? fallback` its sibling got | `src/lib/utils/safe-storage.ts:184` | Stored `"null"` escapes as `T`; the exact bug already fixed at `:160`. |
| 6 | Declared-type laundering, server-side | `posthog-errors/route.ts:68`, `weekly-report/route.ts:19,36`, `linear.ts:59` | Cron degradation only. |
| 7 | `JSON.parse` → declared `LegacyPlan[]` | `src/hooks/useMatchupPlans.ts:120` | Caught by caller; degrades to empty plans. |
| 8 | `(row.x as Date).toISOString()` ×20, contradicted by `q/[id]/page.tsx:28` | see §2 | Latent; one of the two casts is wrong. |
| 9 | 25 `src/lib` exports with inferred return types | see §3 | Silent contract drift. |
| 10 | `noImplicitReturns` off at 2 errors | `tsconfig.json` | Free win. |

**Resolved during the audit:** `src/lib/utils/team-links.ts:44` (F-3), the direct twin
of VGC-410, was fixed on disk by a concurrent agent. Confirmed, not re-filed.

## Single highest-value recommendation

Add one helper — `fetchJson<T>(url, schema)` in `src/lib/api/` — that parses a
`Response` to `unknown` and zod-validates it, as the outbound mirror of
`readJsonBody`'s inbound `unknown`. Every finding above except #3, #5 and #10 is the
same missing helper, and the repo already has the schema (`ShareableStateSchema`),
the lazy-import pattern (`parseFetchedShareState`), and a written-out reference
implementation (`useCollaborativeSync.ts:91-110`) — it just has no single place to
put them, so each call site re-decides and most decide wrong.

Then migrate `useShareUrl.ts:388,481` first. That one file both contains the worst
instance and documents, 100 lines earlier, exactly why it is wrong.
