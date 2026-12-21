# C5 — Commit review, last 20 on `origin/main` (21 Dec 2026)

Range reviewed: `bc1982e..9667a5f` (tip `9667a5f`, 20 commits).
Working tree `src/` is identical to `origin/main`, so all line numbers below are live.

**PostHog error data was NOT available this run** (credentials absent from the container), so
nothing here is cross-referenced against production errors. No production-error claims are made.

Verification performed: read every non-merge diff; grepped all 20 commits (merges diffed against
`^1`) for `TODO`/`FIXME`/`HACK`/`ponytail:`/`@ts-expect-error`/`eslint-disable`/`@ts-ignore`/`as any`
— **zero introduced**; ran the four most-affected test files (98 tests, all pass).

## 0. Shape of the window

Eleven real commits and nine merges. The merges pull in three already-reviewed swarm branches
(`swarm-nightly-2026-11-30`, `-12-07`, `-12-14`, PRs #99/#102/#103) plus the 2026-12-17 release
merge; that imported content was reviewed in its own runs and is out of scope here except where a
later commit touched it. The review below is of the eleven directly-authored commits.

Two process notes, not code problems:
- CLAUDE.md says a feature branch is "squashed to ONE commit, merged into `dev` locally". These
  landed as real merge commits (`Merge branch 'feat/reg-m-d' into dev`, etc.), and `a7a7bfb` is a
  `dev`-into-`dev` self-merge. History is non-linear and `git log --oneline` no longer reads as one
  commit per change. Worth either relaxing the doc or tightening the flow — right now they disagree.
- `9779a2b` and `9667a5f` are consecutive same-day `fix:` commits touching the same four files
  (`PokemonCard.tsx`, `usePokemonDetailModel.ts`, `StatsPanel.tsx`, `HomePageClient.tsx`). That is
  the classic "first fix didn't hold" signature. Having read both: it is not a failed fix — `9779a2b`
  added report-wide EV/SP switching, `9667a5f` then generalised the Mega toggle into form previews
  and deduplicated the two copies of the Mega logic. Sequential, not corrective. Flagged only so the
  pattern isn't mistaken for churn later.

## 1. Commit-by-commit notes

### `9667a5f` fix: preview Mega and battle forms across team report slides
The best commit in the window and the one with the most to say about it.

Genuinely good: `PokemonCard.tsx` lost ~130 lines of Mega-resolution logic that was a hand-maintained
duplicate of `usePokemonDetailModel.ts`. The card now calls the same hook as the detail slide, so the
two can no longer drift. That is the right fix and it is in scope for the commit (previews have to
agree across card and slide), not a drive-by refactor.

Also good: `src/components/report/FormPreview.tsx` keeps previews in a context above the keyed slide
container, deliberately separate from editable team data, so a preview never writes to the user's
paste. The commit comment says so and the code holds to it. `isReadOnly` no longer gates
`onToggleMega` (`HomePageClient.tsx:1104`) — correct, because `previewMega` only touches local
preview state now. I verified all 14 battle-form groups resolve through `lookupPokemon`; none fall
back silently today.

Concerns:

- **All memoisation was dropped.** The old hook had six `useMemo`s; the new one has none
  (`usePokemonDetailModel.ts:16-50`). `lookupPokemon` runs up to three times and `statsFor` up to
  twice *per render*, and the hook is now called by six `PokemonCard`s as well as the slide, inside a
  `HomePageClient` that re-renders on note keystrokes. `lookupPokemon` allocates a fresh object for
  every Mega key (`pokemon.ts:3451-3460`), so this is real allocation churn, not just arithmetic.
  Each individual call is cheap; the concern is that careful memoisation was removed wholesale rather
  than deliberately, and nothing documents the decision. Should-fix (perf), not a correctness bug.
- **Two kinds of value share one `string` type.** `previews` maps a Pokémon to either the sentinels
  `"base"`/`"mega"` (`HomePageClient.tsx:264`) or a real species name (`FormSelector`). Nothing in the
  types prevents them mixing; `usePokemonDetailModel.ts:34-35` then calls
  `lookupPokemon(preview.selected)` and falls back to `base` when it returns null, which silently
  swallows the mistake. Safe today only because no Mega-capable species is in the battle-form table.
  A discriminated union would make it safe by construction.
- `useState(new Map<PreviewPokemon, string>())` (`HomePageClient.tsx:244`) allocates a Map on every
  render and discards it after the first. Use the lazy initialiser.
- `displayAbility` can carry a trailing `" *"` for an already-Mega card flipped to base
  (`usePokemonDetailModel.ts:41`) and is then fed to `getItemStatBoost` (`:49`), which string-matches
  abilities. Only Protosynthesis/Quark Drive are matched and no Mega has them, so this cannot fire
  today — but it is a latent mismatch between a display string and a lookup key.
- Behaviour change worth confirming with Manraj: an already-Mega paste in an explicitly
  non-Champions reg (`Charizard-Mega-Y` in Reg I) now renders as the Mega. The old code rendered the
  base form there. The new reading ("show what was pasted") is defensible, but it is a change and no
  test pins the non-Champions already-Mega case.
- The 14-group battle-form table lives in a component (`FormPreview.tsx:28-43`). Per the architecture
  map, dexes/mega lists/base stats live in `src/lib/data/`. Four of the 14 groups are exercised by the
  new tests; nothing asserts that every form in the table resolves.

Tests: 34 lines added, covering the equipped-Mega-only rule, base selection in shared reports, the
Reg I gate, and four of the form groups. Good coverage for the behaviour that changed.

### `9779a2b` fix: align Champions rosters and add report-wide EV and SP switching
Large (31 files) and genuinely two changes — roster/data alignment and a new EV↔SP display toggle —
but they share the `explicitSp` plumbing, so I would not call it unfocused.

- **The biggest behavioural change in the window: restricted legendaries are no longer legal in
  Champions.** `champions-legality.ts:190-199` replaced the old "restricted legends are allowed even
  if not dex-listed" rule with a flat `dex.has(key)` check. I confirmed no restricted legendary
  appears anywhere in `champions-dex.ts`, so every Kyogre/Groudon/Calyrex Champions team now errors
  with "not available in Champions format". The commit flipped two tests from
  `allows exactly 2 restricted` to `rejects off-roster restricted`, so this was deliberate and
  sourced to the official roster pages. **But the max-2 machinery was left in place**: the same team
  now shows an error *and* an info pill `Restricted Pokemon (1/2)` (`:326-331`), the file docstring
  still says "Max 2 restricted Pokemon" (`:6`), and CLAUDE.md still describes
  `champions-legality.ts` as "restricted (max 2)". Code, comment, UI copy and project doc now
  disagree. This is my sharpest finding.
- **`REG_J_MYTHICALS` (`detect-regulation.ts:56`) duplicates `MYTHICAL_POKEMON`** — which is imported
  into the same file at line 51 and used at line 156. The new set is the canonical one minus Celebi,
  Victini, Genesect, Marshadow and Zeraora, with nothing saying why those five are out. It also uses
  a bespoke key (`parsed.species.split("-")[0].toLowerCase()`, `:126`) where the restricted branch
  four lines later uses the shared `getRegulationLookupKey`. Textbook local re-implementation of a
  shared helper.
- `restrictedHolders.length === 2 ? "Reg I" : "Reg G"` (`:140`) silently maps *three or more*
  restricted to Reg G. No reg allows three; a diagnostic signal would be more honest than a guess.
- Base-stat corrections (`pokemon.ts`): Palafin was carrying Palafin-Hero's stats
  (100/160/97/106/87/100 → 100/70/72/53/62/100) and Indeedee-F's SpD was 115 → 105. **Both are correct
  fixes**, and both are pinned by assertions in `champions-dex-reg-md.test.ts`. Credit where due:
  silent data corrections are exactly the kind of thing that normally lands untested, and these
  didn't.
- `lookupPokemon` gained a hardcoded `key === "starmie-mega" ? { ...data.baseStats, atk: 100 }`
  patch (`pokemon.ts:3457`). A data correction implemented as a conditional inside a lookup function
  rather than in the data table. It is tested, so it will not rot silently, but the next such
  correction will be tempted to join it.
- `analyze-team.ts:22` passes `parsed.evs` straight to `calculateAllChampionsStats` when
  `explicitSp`, bypassing `convertToChampionsSp`, which CLAUDE.md names as the single SP derivation
  path. Behaviourally identical (`convertToChampionsSp(evs, true)` returns `{...evs}`), so this is
  stylistic drift, not a bug.
- `useReportSpread` (`ReportUnits.tsx:17-33`) puts EV↔SP conversion branching in a component file.
  The EV budget appears as a bare `510` (`:39`) while the SP budget correctly uses
  `CHAMPIONS_TOTAL_SP`.
- Parser, `redact-paste`, and `paste-edit` were all updated together for `SPs:`/`Stat Points:` lines,
  with a matching `it.each` in `redact-paste.test.ts`. That is the thorough version of this change —
  the easy mistake would have been teaching only the parser about the new label and leaving redaction
  to leak SP spreads marked private. It wasn't made.

Tests: additions to five test files covering explicit SP, Battle Bond, Assault Vest as M-D-only, the
32-SP per-stat cap, and roster-key resolution. This commit respects the test rule well.

### `b3e438d` fix: simplify Explore filters and make team lineups easier to scan
UI only, net −28 lines, no logic. Regulation and placement chip rows became two `<select>`s; the
sticky filter bar became a card. Accessibility held up: `aria-pressed` kept, `role="group"` +
`aria-label` added, 44px targets kept, and several `text-text-tertiary` → `text-text-secondary`
contrast bumps. Two new hardcoded English strings (`"Format"` `:255`, `"Rank"` `:264`) in a
seven-locale app — the surrounding strings were already untranslated, so this widens an existing gap
rather than opening one. The regulation `<option>` omits `value` and relies on text content
(`:256`); works, but inconsistent with the placement select two lines down.

### `a0b07d8` feat(import): Champions team photo import with the user's own Gemini key
Well-built: no server-side key, no image stored, CSP `connect-src` widened to
`generativelanguage.googleapis.com` only with a test pinning that (`next-config-csp.test.ts`), and
both logic modules (`gemini.ts`, `validate.ts`) have tests beside them. Catch blocks all convert to
user-facing messages; none are swallowed.

One convention break: the key is stored under a locally-declared literal
`const KEY_STORAGE = "vgc-gemini-key"` (`TeamPhotoImport.tsx:9`). The component correctly uses
`readStorage`/`writeStorage`/`removeStorage`, but CLAUDE.md requires every key to live in
`STORAGE_KEYS`. I checked: this is the **only** production localStorage key in the repo not in the
registry. Storing an API key in localStorage is XSS-exfiltratable, but it is the user's own key,
opt-in, privacy-documented and flag-gated — treating that as an accepted tradeoff, not a finding.

### `4aaa93e` feat(import): PokeBin links and every PokePaste URL form
The strongest route in the window. `src/app/api/pokebin/route.ts` gets host allowlisting via
`parseTeamLink`, fetches `link.canonicalUrl` rather than the user string, `redirect: "manual"` so a
redirect cannot walk to another host, `AbortSignal.timeout` instead of `fetchWithTimeout` *with a
comment explaining that the latter's timer stops at the headers*, a size cap, a rate limit, a zod
discriminated union on the response, and distinct user-facing messages per failure mode. 174 lines of
route tests plus 95 for `team-links.ts`. Only nit: the final `catch` (`:71`) collapses every
unexpected error into one 502 with no logging, so a novel failure is undiagnosable — and with PostHog
unavailable this run I cannot say whether it is firing.

### `31f52d4` fix(theme): don't throw when window.matchMedia is missing at module load
Model regression fix. Names the offending commit (`556c1b2`) in both the message and an inline
comment, fixes the module-load throw with a `typeof` guard, and adds 48 lines of tests. Exactly what
CLAUDE.md asks for.

### `b25dc7e` feat(report): Copy for Showdown button (VGC-415)
233 test lines for a 64-line component, all seven locales updated in the same commit. Clean.

### `aa17b0e` feat(flags) / `e93b9d6` docs(privacy) / `059547d` test(flags)
Correct sequencing: privacy copy, then the flag, then a test that the gate is honoured on
`HomePageClient` itself. `TeamPhotoImport` also became a dynamic import, keeping the disabled feature
out of the main bundle. The only snag is the test-rule one below.

### `5ae1c4e` chore(ci): gate takes the machine-wide heavy lock
`scripts/with-heavy-lock.mjs` deliberately degrades to a direct spawn when `fleet-ops` is absent, so
CI and other machines are unaffected — good. Two nits: no `'error'` handler on the spawned child, so
an ENOENT surfaces as an unhandled error rather than a clean exit code; and `q()` escapes `"` as
`\"`, which is not how `cmd.exe` escapes quotes. The `&`-in-path case this repo actually hits is
handled (the arg gets wrapped in quotes), and the `node` fast path bypasses the shell entirely, so
this is latent fragility rather than a live break.

## 2. Findings table

| # | Severity | File:line | What's wrong | Suggested fix |
|---|----------|-----------|--------------|---------------|
| S1 | should-fix | `src/lib/validation/champions-legality.ts:190-199`, `:326-331`, `:6` | Restricted legendaries now fail the roster check, but the max-2 counter, its info pill and the file docstring all still describe them as legal-up-to-2. A Kyogre team gets an error *and* `Restricted Pokemon (1/2)`. CLAUDE.md's "restricted (max 2)" is stale too. | Decide which is true. If the roster genuinely excludes them, delete the max-2 check and info pill, fix the docstring, and update CLAUDE.md. If not, add the restricted keys to the dex. Either way one test should name the chosen rule. |
| S2 | should-fix (perf) | `src/components/report/pokemon-detail/usePokemonDetailModel.ts:16-50` | Six `useMemo`s removed; `lookupPokemon` (which allocates per Mega key) runs up to 3× and `statsFor` up to 2× per render, now across 6 cards plus the slide. | Re-wrap `base`/`evolved`/`alternate` and the two `statsFor` calls in `useMemo`, or state in a comment why per-render is fine. |
| S3 | should-fix | `src/lib/analysis/detect-regulation.ts:56-59`, `:126` | `REG_J_MYTHICALS` duplicates `MYTHICAL_POKEMON`, which the same file already imports (`:51`), minus five entries with no stated reason; and uses a bespoke species key where `getRegulationLookupKey` is used 14 lines later. | Derive it: `MYTHICAL_POKEMON` minus a named, commented exclusion set. Use `getRegulationLookupKey` for the lookup. |
| S4 | should-fix | `src/components/input/TeamPhotoImport.tsx:9` | `"vgc-gemini-key"` is a local literal; CLAUDE.md requires every key in `STORAGE_KEYS`. Only unregistered production key in the repo. | Add `geminiKey: "vgc-gemini-key"` to `STORAGE_KEYS` and reference it (same string — do not rename). |
| S5 | should-fix | `src/components/report/FormPreview.tsx:28-43` | 14-group battle-form data table sits in a component; architecture map puts dex data in `src/lib/data/`. 4 of 14 groups tested; nothing asserts every form resolves. | Move to `src/lib/data/battle-forms.ts` with a test mirroring `champions-dex-reg-md.test.ts`'s "resolves stats for every roster key". |
| S6 | should-fix | `FormPreview.tsx:16-19`; `HomePageClient.tsx:244`, `:264`; `usePokemonDetailModel.ts:34-35` | Preview values are `string`, holding either `"base"`/`"mega"` sentinels or a species name; a wrong value degrades silently via `lookupPokemon(...) ?? base`. Safe only because no Mega-capable species is in the form table. | Type as `{ kind: "mega" | "base" } | { kind: "species"; species: string }`. |
| N1 | nit | `usePokemonDetailModel.ts:41`, `:49` | `displayAbility` can end in `" *"` and is passed to `getItemStatBoost`, which string-matches ability names. Unreachable today. | Pass the raw ability to the lookup and keep `" *"` for display only. |
| N2 | nit | `src/components/home/HomePageClient.tsx:244` | `useState(new Map(...))` allocates every render. | `useState(() => new Map(...))`. |
| N3 | nit | `src/components/report/ReportUnits.tsx:39` | EV budget hardcoded `510` beside `CHAMPIONS_TOTAL_SP`. | Export an `EV_TOTAL_BUDGET` from `stat-calculator.ts`. |
| N4 | nit | `scripts/with-heavy-lock.mjs:18-25` | No `'error'` handler on the child; `q()` uses backslash quote-escaping, which `cmd.exe` does not use. | Add `child.on('error', …)`; drop `q()` in favour of `shell: false` with an explicit argv. |
| N5 | nit | `src/components/explore/ExploreFilters.tsx:255`, `:264` | New hardcoded `"Format"`/`"Rank"` in a 7-locale app (widens an existing gap). | Fold into the i18n cleanup ticket (T5). |
| N6 | nit | `src/lib/feature-flags.ts` | New `src/lib` module with no `__tests__` beside it. Behaviour is covered by component tests. | Either a two-line test or an explicit CLAUDE.md carve-out for env-only modules. |
| N7 | nit | `src/lib/analysis/analyze-team.ts:22` | Bypasses `convertToChampionsSp`, the documented single SP derivation path. Identical output. | `convertToChampionsSp(parsed.evs, true)` for one obvious path. |
| N8 | nit | `src/lib/analysis/detect-regulation.ts:140` | 3+ restricted silently reports Reg G. | Emit a "no regulation permits N restricted" signal. |
| N9 | nit | `src/app/api/pokebin/route.ts:71` | Final catch collapses all unexpected errors to one 502, unlogged. | Log the cause server-side before returning. |
| N10 | nit | `src/lib/data/champions-dex.ts:369-377` | Plain `Floette` was removed from the dex (only `floette-eternal` is eligible, correctly), but `Floettite` and `floette-mega` stay legal, so `Floette @ Floettite` errors with a flat "not available" and no hint. `/champions/mega-floette` still says "legal in Reg M-A" without mentioning Eternal Flower. | Either fold `floette` → `floette-eternal` in `championsSpeciesKey`, or special-case the message. |
| N11 | nit | `usePokemonDetailModel.ts:24` | Already-Mega paste in an explicitly non-Champions reg now renders as Mega; it previously rendered base. Untested either way. | Confirm intent with Manraj, then pin it with a test. |
| N12 | nit | git history | Merges are not squashed; `a7a7bfb` is a `dev`-into-`dev` self-merge. CLAUDE.md documents "squashed to ONE commit". | Align the doc or the flow. |

**Counts: 6 should-fix, 12 nits, 0 blocking.**

## 3. Missing-test list

The rule: new logic in `src/lib/` gets a vitest test beside it in `__tests__/`; every regression fix
gets a test naming the bug. Checked every commit in the window against it.

**Strictly broken — 1 commit:**
- `aa17b0e` → `src/lib/feature-flags.ts` is a new `src/lib` module with no `src/lib/__tests__/feature-flags.test.ts`. Mitigating: the gate's behaviour *is* tested, in `TeamPhotoImport.test.tsx` (+13 lines in the same commit) and again in `059547d` directly against `HomePageClient`. The rule is broken on the letter, not the intent.

**Borderline — logic placed outside `src/lib`, where the rule does not reach:**
- `9779a2b` → `useReportSpread` (`src/components/report/ReportUnits.tsx:17-33`) is EV↔SP conversion branching — library-shaped logic in a component file. Covered only by the 20-line "Report EV/SP controls" block in `PokemonCard.test.tsx`; the over-budget-trim and flipped-unit paths are not exercised directly.
- `9667a5f` → the battle-form table and `useFormPreview` (`src/components/report/FormPreview.tsx`). 4 of 14 groups tested; no assertion that every form resolves through `lookupPokemon`. I verified manually that all 14 resolve today — nothing keeps that true.

**Thin but not absent:**
- `9779a2b` → `championsSpeciesKey` and `requiresRegMD` (`champions-dex.ts:369-387`) have no direct unit test; both are covered indirectly (Battle Bond and Assault Vest cases in `champions-legality.test.ts`, Raichu-Mega in `detect-regulation.test.ts`). The hardcoded `MD_ITEMS` list in particular is asserted only via Assault Vest — the other seven items are unexercised, and that list is the thing most likely to be wrong.

**Rule respected — worth recording so it isn't assumed otherwise:**
- `31f52d4` is the only regression fix in the window and it has 48 lines of tests naming `556c1b2`.
- Every silent data correction in `9779a2b` (Palafin, Indeedee-F, Starmie-Mega atk) is pinned by an assertion.
- `b25dc7e` and `4aaa93e` both ship more test lines than implementation lines.

## 4. Follow-up ticket candidates (ranked)

**T1 — Reconcile restricted legendaries with the Champions roster check.**
`champions-legality.ts:190-199` now rejects every restricted legendary, while `:326-331` still prints
`Restricted Pokemon (n/2)` as info and `:6` still documents a max-2 rule — as does CLAUDE.md's
architecture map. Decide the truth, then make code, comment, UI copy and CLAUDE.md agree, and name
the chosen rule in a test. Highest-ranked because it is user-visible contradictory output in the live
format, it silently reverses a previously-tested behaviour, and it leaves the project doc wrong.
Self-contained.

**T2 — Restore memoisation in `usePokemonDetailModel`.**
Wrap `base`/`evolved`/`alternate` and the two `statsFor` calls in `useMemo` (`:16-50`). The hook went
from six memos to none in `9667a5f` and simultaneously became the engine for six `PokemonCard`s as
well as the detail slide, inside a component that re-renders on note keystrokes. If per-render is
genuinely fine, say so in a comment so the next reviewer doesn't re-litigate it.

**T3 — Move the battle-form table into `src/lib/data/` and cover all 14 groups.**
`FormPreview.tsx:28-43` → `src/lib/data/battle-forms.ts`, with a test in the shape of
`champions-dex-reg-md.test.ts`'s "resolves stats for every roster key". All 14 resolve today; this
locks it so a future roster edit can't break a form preview silently. Also makes the table
discoverable from the architecture map.

**T4 — Derive `REG_J_MYTHICALS` from `MYTHICAL_POKEMON`.**
`detect-regulation.ts:56-59` duplicates a set the same file already imports, minus five entries, and
`:126` uses a bespoke key instead of `getRegulationLookupKey`. Express it as the canonical set minus a
commented exclusion list, switch to the shared key helper, and add a test for one excluded mythical
(e.g. Celebi should not yield Reg J).

**T5 — Register `vgc-gemini-key` in `STORAGE_KEYS`, and sweep Explore's untranslated strings.**
Two small conventions in one pass: add the key to the registry (same string, no rename)
(`TeamPhotoImport.tsx:9`), and route `"Format"`/`"Rank"` (`ExploreFilters.tsx:255`, `:264`) and the
neighbouring hardcoded labels through i18n.

**T6 — Type the form-preview selection as a discriminated union.**
Replace the `string` that is sometimes `"base"`/`"mega"` and sometimes a species name
(`FormPreview.tsx:16-19`, `HomePageClient.tsx:244`/`:264`, `usePokemonDetailModel.ts:34-35`) with a
tagged union, so a bad value is a type error rather than a silent fall back to the base form.

**T7 — Cover the rest of `MD_ITEMS`.**
`champions-dex.ts:380-384` lists eight items as M-D-only; only Assault Vest is tested. One
`it.each` over all eight against M-C and M-D. Cheap, and it is the list most likely to contain a
roster-research mistake.

**T8 — Confirm and pin the already-Mega-in-a-non-Champions-reg rendering.**
`usePokemonDetailModel.ts:24` silently changed which form shows. Get Manraj's call, then test it.

## 5. What's genuinely good (don't "clean this up")

- **The `PokemonCard` → `usePokemonDetailModel` deduplication (`9667a5f`).** Two hand-maintained
  copies of Mega resolution became one. Keep the single source even though the hook is now doing more
  work per render — the answer to T2 is memoisation, not re-splitting the logic.
- **`src/app/api/pokebin/route.ts` is the reference pattern for an outbound-fetch route.** Host
  allowlist, fetches the canonical URL rather than the user's string, `redirect: "manual"`,
  whole-body `AbortSignal.timeout` *with a comment saying why `fetchWithTimeout` is wrong here*, size
  cap, rate limit, zod discriminated union, specific per-failure user messages. Copy this for the next
  such route; don't simplify it.
- **Preview state is deliberately kept out of the user's paste.** `FormPreview` lives above the keyed
  slide container precisely so a form preview never mutates team data, which is also why dropping the
  `isReadOnly` gate on `onToggleMega` is correct rather than sloppy. Keep that separation.
- **The `SPs:`/`Stat Points:` label was taught to the parser, the redactor *and* the paste editor in
  one commit**, with an `it.each` in `redact-paste.test.ts`. The easy version of that change leaks
  private SP spreads; this one doesn't.
- **Silent data corrections came with pinned assertions.** Palafin, Indeedee-F and Starmie-Mega are
  all locked by tests in `champions-dex-reg-md.test.ts`.
- **`31f52d4` is the house style for a regression fix**: offending commit named in the message *and*
  an inline comment, plus tests.
- **Accessibility was maintained, not merely not-broken, in every new control.** `aria-pressed` on
  every toggle, `role="group"` + `aria-label` on each group, 44px targets (`size-11`, `min-h-11
  min-w-11`), `focus-visible` rings throughout `FormSelector`, `SpreadUnits` and the rebuilt Explore
  filters, plus several `text-text-tertiary` → `text-text-secondary` contrast bumps.
- **Zero `TODO`/`FIXME`/`HACK`/`@ts-expect-error`/`eslint-disable`/`as any` introduced across all 20
  commits.** The four `ponytail:` markers in the repo (`useTeamReport.ts:27`,
  `api/user/delete/route.ts:122`, `api/webhooks/linear/route.ts:79`, `data/type-chart.ts:189`) all
  predate this window (Sep–Oct 2026) and remain valid backlog candidates, but none belong to these
  commits.
