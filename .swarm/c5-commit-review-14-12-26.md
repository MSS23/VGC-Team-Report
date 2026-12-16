# C5 — Commit review, last 20 commits on `origin/main` (14-12-26)

Window: `645263d … 062c22c` (`git log origin/main -20`). Read-only; no edits, no git state changes, no build.

History shape: 4 squashed nightly/PR merges (`062c22c`, `9f5d768`, the `cleanup/2026-11` chain `645263d…bb965c4`, the sprite-security chain `87b9ae3…cc951d2`) plus 2 GitHub merge commits. Reviewed by risk, not line count: auth/share-privacy/DB/API/cron paths first.

**PostHog credentials are absent from this container**, so nothing here is correlated with real error volume. Where a finding would normally be sized by event counts (the rage-click dedupe, the webhook swallow), severity is argued from the code path alone and said so.

Conflict risk is against `.swarm/main-changed-files.md`.

Prior-report items now FIXED (do not re-file):
- `user/reports/[shareId]` PATCH now calls `removeShareOgImage` on a public→private flip (`route.ts:104`). Prior finding #1 closed.
- `removeShareOgImage` now falls back to `del(blobPath(shareId))` when the Redis pointer is gone (`og-image.ts:68-79`). Closed.
- `share-flow.test.ts` no longer `describe.skipIf(!DATABASE_URL)` — it runs on PGlite. Prior finding #6 closed (but see §5).
- `31d72c4` deleted the "VGC-295 IS ONLY HALF-FIXED" banner from `chronological-cursor.ts` claiming the SQL half landed. **Verified true**: `explore/route.ts:197-238` now truncates and tiebreaks on `s.id` in both WHERE and ORDER BY. The claim is accurate.

---

## 1. PostHog webhook: the in-memory dedupe is never rolled back, so a Linear outage permanently swallows the first error of each fingerprint — `062c22c`

**File:** `src/app/api/webhooks/posthog/route.ts:220-228` (`isDuplicate`), claimed at `:306`, released only for Redis at `:433-434`.

> Re-verified against the working tree at the end of this review: another agent is concurrently editing this file and has renamed `issueCreated` → `issueMayExist` (a separate, sensible fix for ambiguous Linear outcomes). That change does **not** touch `recentTickets`, so the finding below stands unchanged; only the line numbers moved.

`062c22c` added a careful rollback for the *new* Upstash key:

```ts
} finally {
  if (dedupeKey && !issueCreated) await cacheDel(dedupeKey);
}
```

It did not add the same rollback for the *older* in-memory window, which `isDuplicate` claims one line earlier and which covers **every** event type, exceptions included:

```ts
function isDuplicate(fingerprint: string): boolean {
  ...
  if (recentTickets.has(fingerprint)) return true;
  recentTickets.set(fingerprint, now);   // claimed here, never released
  return false;
}
```

Failure scenario (concrete):
1. Linear is down / the API key is rotated. A `$exception` arrives: `TypeError: e.replace is not a function` at `/s/ab12cd34`.
2. `isDuplicate` writes `exc:TypeError: e.replace…:/s/ab12cd34` into `recentTickets` and returns false.
3. `linearFetch` times out at 5 s → the timeout branch returns `{ ok: false, error: "timeout" }` with **status 200**, so PostHog records a success and never retries.
4. `finally` deletes the rage-click Redis key — but rage-click keys are the only thing it tracks, and this was an exception, so `dedupeKey` is null. The in-memory entry survives.
5. For the next **60 minutes** on that warm instance, every delivery of that exception returns `{ skipped: true, reason: "duplicate within dedup window" }` at `:307`. No ticket is ever created for it, even after Linear recovers.

Same path for the "Linear not configured" early return, the `issueCreate.success === false` branch, and the outer catch — all return 200 and all leave the claim behind. The commit's own comment ("If creation then fails, `finally` deletes the key so the next alert retries instead of being swallowed") states the intended invariant; it holds for 1 of the 2 dedupe layers.

Smallest fix: split `isDuplicate` into `isRecentlyTicketed(fp)` (read-only) and `markTicketed(fp)`, call the latter only once the issue is known to exist; or, minimally, add `fingerprint` to the `finally`: `if (!issueCreated) recentTickets.delete(fingerprint);`. The route has a test file (`__tests__/route.test.ts`, 136+108 lines added in the window) so the regression test belongs there and should name "Linear failure must not consume the dedup window".

`conflict_risk: true` (`src/app/api/webhooks/posthog/route.ts`, `src/app/api/webhooks/posthog/__tests__/route.test.ts`)

`TICKET: PostHog webhook keeps the in-memory dedup claim after a failed Linear create, swallowing that error for an hour | priority: High | confidence: high`
Files: `src/app/api/webhooks/posthog/route.ts`, `src/app/api/webhooks/posthog/__tests__/route.test.ts`

---

## 2. VGC-391 CONFIRMED, and the privacy half is the serious half — `pre-window, untouched by `9f5d768`/`062c22c``

**File:** `src/app/api/share/route.ts:470-509` (the dedup-update branch).

The branch UPDATEs `data`, `version`, `is_public`, `is_unlisted` and `search_vector`, invalidates both caches, deletes the resumed draft — and never touches the og:image card. Compare the two sibling write paths, which both do: the normal update at `:426` and the create at `:576`.

Two failure scenarios, and the ticket title only captures the first:

- **Publish direction (cosmetic).** Owner has a private share with paste P. They hit Share again with `isPublic: true`; the dedup SELECT at `:459` matches on `data->>'paste'`, so the branch flips `is_public = true` and returns. No card is published. Mitigated: `/s/[id]`'s `generateMetadata` calls `scheduleOgImageBackfill` at `src/app/s/[id]/page.tsx:152-154`, so the first crawler hit renders it. Net effect is a cold first unfurl.
- **Unpublish direction (privacy, NOT mitigated).** Owner has a public share with a rendered card at `og/<id>.png` (Vercel Blob, `access: "public"`, `addRandomSuffix: false`, a path derived from the share id that has already circulated). They re-share the same paste with `isPublic: false`. The dedup branch sets `is_public = false`, **and nothing revokes the card**. The backfill at `page.tsx:152` only fires for public/unlisted reports, so no path ever reconciles it again; once the Redis `og:<id>` pointer expires, only the `blobPath` fallback could find it — and that is reachable only from code paths this branch does not call. The PNG (species, items unless `privateFields` hid them, placement, creator name) stays publicly fetchable indefinitely.

Smallest fix: add the same call the sibling branches make, immediately before the `return` at `:502`:

```ts
schedulePublishShareOgImage(dup.id, state as Record<string, unknown>, {
  isPublic: effectiveIsPublic,
  isUnlisted: effectiveIsUnlistedDup,
});
```

`publishShareOgImage` already routes `!isPublic && !isUnlisted` to `removeShareOgImage` (`og-image.ts:91-94`), so one call covers both directions. Test belongs in `src/app/api/share/__tests__/` and should name the unpublish direction.

Also noted in passing on this branch (separate, lower-priority): it skips the `expectedVersion` optimistic-lock check the normal update enforces at `:368`, and it writes no `share_versions`/`edit_changelog` row, so a dedup re-share silently overwrites a concurrent teammate edit with no history. Worth a line in the same ticket, not its own.

`conflict_risk: true` (`src/app/api/share/route.ts`, `src/app/api/share/__tests__/share-flow.test.ts`)

`TICKET: VGC-391 — dedup-update branch of POST /api/share never publishes or revokes the og:image card (public→private leaves a public PNG) | priority: High | confidence: high`
Files: `src/app/api/share/route.ts`, `src/app/api/share/__tests__/share-flow.test.ts`

---

## 3. VGC-392 CONFIRMED, and account deletion has the same hole — `pre-window, untouched`

**File:** `src/app/api/cleanup/route.ts:40-72`; same gap at `src/app/api/user/delete/route.ts`.

`runCleanup` collects ids, runs `buildShareSatellitePurge` in a transaction, then `DELETE FROM shares WHERE id = ANY(...)`. Neither the route nor `purge-satellites.ts` imports anything from `@/lib/sharing/og-image` (verified: `removeShareOgImage` has exactly three non-test call sites, all in `user/reports/[shareId]/route.ts` and `og-image.ts` itself).

Failure scenario: an anonymous public share `ab12cd34` is created, gets a card at `og/ab12cd34.png`, then goes untouched for 90 days. The 03:00 cron's stale branch (`owner_id IS NULL`, `:59-64`) hard-deletes the row. The Blob object remains public forever, and `removeShareOgImage` can no longer be called for it because the id is gone from the database — there is no code path left that knows the blob exists. Up to 500 orphans per branch per run, twice daily. Over months this is both a privacy residue and an unbounded Blob bill.

Same shape in `src/app/api/user/delete/route.ts`: the account hard-delete purges `shares` and all satellites and never removes the cards.

Smallest fix: in both routes, after the ids are collected and before/after the `DELETE`, `await Promise.allSettled(ids.map(removeShareOgImage))`. `removeShareOgImage` already early-returns when `ogImageEnabled()` is false and already swallows Blob errors, so 500 ids is a bounded, non-fatal fan-out. `src/app/api/cleanup/__tests__/route.test.ts` exists — the regression test goes there and should name the orphan.

`conflict_risk: false` for `src/app/api/cleanup/route.ts` and `src/app/api/user/delete/route.ts`; `conflict_risk: true` for `src/app/api/cleanup/__tests__/route.test.ts`.

`TICKET: VGC-392 — cleanup cron and account hard-delete orphan public og:image blobs | priority: High | confidence: high`
Files: `src/app/api/cleanup/route.ts`, `src/app/api/user/delete/route.ts`, `src/app/api/cleanup/__tests__/route.test.ts`

---

## 4. VGC-390 CONFIRMED exactly as written — `062c22c`

**File:** `src/app/api/webhooks/posthog/route.ts:306-314`.

```ts
const claim = await cacheSetIfAbsentResult(key, RAGECLICK_COOLDOWN_SECONDS).catch(() => "error" as const);
if (claim === "exists") return NextResponse.json({ ok: true, deduped: true });
if (claim === "acquired") dedupeKey = key;
else console.warn("PostHog webhook: rage-click dedupe unavailable, creating issue without it");
```

`cacheSetIfAbsentResult` already returns `"error"` on an Upstash throw (`src/lib/cache.ts:86-95`), and the `.catch()` is belt-and-braces. The `else` branch then proceeds to create the Linear issue. With Upstash down, every rage-click delivery for every page opens a fresh ticket again — exactly the flood VGC-380..384 was closing. The ticket is accurate; nothing to re-file.

Worth recording on the ticket when it is picked up: the direction is defensible (`cache.ts:98-112` documents fail-open as the deliberate choice for "side-effect must not be silently dropped" callers), so the right fix is probably not to flip it to fail-closed but to degrade — e.g. fall back to the in-memory `recentTickets` window keyed by pathname for the duration, or cap tickets-per-hour per label. Two smaller accuracy notes on the same code:
- `MAX_DEDUPE_PATH = 200` truncation (`:251`) means two paths sharing a 200-char prefix collide, silently suppressing one for 24 h. Pathnames on this site are far shorter, so this is theoretical.
- The in-memory fingerprint for rage-clicks is the full `$current_url` (`:213`) while the Redis key is the pathname only (`:242-252`), so the two layers dedupe at different granularities. Intentional per the comment, but it means the in-memory layer cannot serve as a fallback without a key change.

Severity: cannot be sized without PostHog data (no credentials in this container), so leaving the ticket at its filed priority.

`conflict_risk: true` (`src/app/api/webhooks/posthog/route.ts`, `src/lib/cache.ts` not listed)

`TICKET: VGC-390 (confirmed, no re-file) — add a degraded fallback rather than flipping to fail-closed | priority: Medium | confidence: high`
Files: `src/app/api/webhooks/posthog/route.ts`, `src/lib/cache.ts`

---

## 5. VGC-396 CONFIRMED and understated: the schema-fidelity test mirrors a schema that does not exist — `2a5cacd`-era, still current

**File:** `src/app/api/share/__tests__/share-flow.test.ts:80-94` (CREATE TABLE), `:179-187` and `:246-254` (the "verbatim" UPDATEs).

The file's header says *"The CREATE TABLE below mirrors the real `shares` table — `ensureTable()` in …"* and the dedup test says the SQL is *"reproduced verbatim from route.ts"*. Both are false, in **two opposite directions**:

- **Missing `search_vector`.** The real INSERT (`route.ts:524`) and both real UPDATEs (`:367`, `:482`) set `search_vector = ${weightedSearchVector(sql, searchFields)}`. The test's table has no such column and its UPDATEs omit the assignment. This is the half VGC-396 names.
- **Inventing `species`.** The test's table declares `species TEXT[] DEFAULT NULL` (`:93`) and both UPDATEs set `species = ${extractSpecies(SAMPLE_PASTE)}` (`:185`, `:252`). That column **was dropped**: `src/lib/db/migrations/drop-species-column.sql` (VGC-218), and `species-spreads.ts:6-15` documents why. `ensureTable()` in `src/lib/db.ts` has no `species` column (grep: zero hits), and `share/route.ts` never writes it (grep: zero hits). The test therefore asserts a write the route does not perform, against a column production does not have.

Failure scenario: someone changes the weighting in `weightedSearchVector`, or renames a search field, or drops the `search_vector` assignment from one of the three write paths. `share-flow.test.ts` — the one suite whose stated job is SQL column correctness — passes green, because it never issues that part of the statement. Conversely, anyone reading this test concludes `species` is live and writes new code against it.

Smallest fix: add `search_vector tsvector` to the CREATE TABLE and the `search_vector = …` clause to both UPDATEs and the INSERT (PGlite supports `tsvector`/`to_tsvector`, which is what `weightedSearchVector` emits); delete the `species` column and both `species = …` assignments. Then the "verbatim" claim is true and a drift in either direction fails.

`conflict_risk: true` (`src/app/api/share/__tests__/share-flow.test.ts`, `src/app/api/share/route.ts`)

`TICKET: VGC-396 (confirmed, extend) — share-flow test schema omits search_vector AND invents the dropped species column | priority: Medium | confidence: high`
Files: `src/app/api/share/__tests__/share-flow.test.ts`, `src/lib/db.ts`, `src/lib/api/search-vector.ts`

---

## 6. VGC-370 CONFIRMED — the game-plan result feature is wired end to end and then dropped on the floor

**File:** `src/components/report/MatchupPlanSlide.tsx:456` (destructured), `:441` (prop type), `:415` (parent passes it). Three occurrences in the whole file; **zero call sites in the component body** (verified by scanning 456-760 and by `grep -c`).

The chain is complete up to that point: `useMatchupPlans.ts:267` `updateGamePlanResult` → `HomePageClient.tsx:1063` → `TeamReport.tsx:383` → `MatchupPlanSlide.tsx:415` → `GamePlanSection` → nothing. `GameResult` (`"W" | "L" | "T" | null`) and `GamePlan.result` exist in the model (`useMatchupPlans.ts:7,13`) and are persisted, but no UI control ever produces one.

Failure scenario: a user opens a matchup plan expecting to record Game 1 as a win. There is no control to do it; `result` is permanently `undefined` for every game plan ever created. Any downstream consumer of `result` (export, stats) reads only nulls.

Smallest fix: render a three-state W/L/T segmented control in `GamePlanSection`'s header — `role="radiogroup"`, three 44×44 `role="radio"` buttons, `aria-checked` from `gamePlan.result`, each calling `onResultChange(value)` and the selected one calling `onResultChange(null)` to clear. That is the whole feature; the state plumbing is already there. Per the UI standards this needs `ui-checklist-reviewer` before merge.

`conflict_risk: true` (`src/components/report/MatchupPlanSlide.tsx`)

`TICKET: VGC-370 (confirmed) — MatchupPlanSlide destructures onResultChange and never calls it; no W/L/T control exists | priority: Medium | confidence: high`
Files: `src/components/report/MatchupPlanSlide.tsx`, `src/hooks/useMatchupPlans.ts`

---

## 7. VGC-360 CONFIRMED and now broader: the fixed sleep got *shorter*, and `9f5d768` added a new one with 100 ms of slack

**Files:** `src/hooks/__tests__/useShareUrl-collaboration.test.ts:19`, `src/hooks/__tests__/useShareUrl-baseline-order.test.ts:39`, `src/hooks/__tests__/useCollaborativeSync.test.ts:301,312`.

The `setTimeout(resolve, 50)` VGC-360 names is now `setTimeout(resolve, 20)` — the margin was *reduced*, not removed, and the same pattern was copied into `useShareUrl-baseline-order.test.ts:39`. The dynamic `await import("@/lib/sharing/url-codec.schemas")` the ticket blames is unchanged, so a cold zod import under parallel vitest workers still has to land inside 20 ms.

Worse, `9f5d768` introduced a new instance with a quantified margin problem. `useCollaborativeSync.ts:331` reconnects with jitter:

```ts
retryTimer = setTimeout(connect, 1000 + Math.random() * 2000);
```

and the new test (`useCollaborativeSync.test.ts:301`) waits:

```ts
await wait(3100); // 1s + up to 2s jitter
```

Failure scenario: `Math.random()` returns 0.999 → the reconnect timer fires at 2998 ms. On a loaded CI runner, a 3100 ms `setTimeout` routinely resolves 50-200 ms late relative to the timer it is racing, but it can also resolve first; either way the margin is ~100 ms against two independently-scheduled real timers. When it loses, the assertion that fails is `expect(FakeEventSource.instances).toHaveLength(2)` — which reads like a reconnect bug, not a timing one. `:301`'s sibling at `:312` is the generic `wait(ms)` helper, so the pattern will spread.

Smallest fix, both cases: `vi.useFakeTimers()` plus `await vi.advanceTimersByTimeAsync(3000)` — deterministic and instant, and `FakeEventSource` is already a test double so nothing real depends on wall-clock. Where fake timers fight the dynamic import, poll instead: loop `await act(async () => {})` until `FakeEventSource.instances.length === 2`, capped at ~50 iterations.

`conflict_risk: true` (`src/hooks/__tests__/useCollaborativeSync.test.ts`, `src/hooks/useCollaborativeSync.ts`); `conflict_risk: false` (`useShareUrl-collaboration.test.ts`, `useShareUrl-baseline-order.test.ts`)

`TICKET: VGC-360 (confirmed, extend) — replace every fixed-sleep race in the sync/share-url tests with fake timers; 9f5d768 added a 100 ms-margin one | priority: Medium | confidence: high`
Files: `src/hooks/__tests__/useCollaborativeSync.test.ts`, `src/hooks/__tests__/useShareUrl-collaboration.test.ts`, `src/hooks/__tests__/useShareUrl-baseline-order.test.ts`

---

## 8. VGC-395 CONFIRMED but the count is wrong by ~4×, and five files can throw — `51bab0d`, `c767712`

**Files:** 38 raw `localStorage.{get,set,remove}Item` call sites across **15 non-test files** (the ticket says 10 call sites).

`c767712` registered every key in `STORAGE_KEYS`/`STORAGE_KEY_BUILDERS` (`safe-storage.ts:15-52`) and `51bab0d` migrated hooks to the helpers — but left raw calls behind in five of the very files it edited (`useTeamReport.ts:57-61`, `useDarkMode.ts:16`, `useWalkthrough.ts:139,147`, `useDamageCalcs.ts:53,74`, `PasteInput.tsx:132-362`). CLAUDE.md states the rule plainly: *"Use for all localStorage access; never rename a key."*

Two distinct severities inside the ticket:

**(a) Duplicate key literals (low).** `useTeamReport.ts`, `useDarkMode.ts`, `useWalkthrough.ts`, `useDamageCalcs.ts`, `StatColorNote.tsx`, `CommentSection.tsx`, `BrowserPushSettings.tsx`, `PasteInput.tsx` each define their own `STORAGE_KEY`/inline literal that duplicates a `STORAGE_KEYS` entry. All have try/catch, so the risk is drift: change `STORAGE_KEYS.teamPaste` and these silently keep reading the old key. `PasteInput.tsx` is the worst — four bare literals (`"vgc-visited"`, `"vgc-paste-hint-seen"`, `"vgc-champions-banner-dismissed"`) all of which exist in `STORAGE_KEYS`.

**(b) Unguarded access that throws (the real bug).** Five files have **no try/catch at all** around `localStorage`:
- `src/lib/i18n/index.ts:53` (in a mount effect) and `:65` (in the `setLanguage` click handler)
- `src/lib/utils/session-id.ts:5,8`
- `src/components/ui/SwipeHint.tsx:17,29,36`
- `src/components/ui/InstallPrompt.tsx:20,97`
- `src/components/ui/WhatsNewModal.tsx:63,64,76,81,207`

Failure scenario: Safari Private Browsing, or Chrome with "Block third-party cookies and site data", makes `localStorage.getItem` throw `SecurityError` rather than return null. A first-time visitor on that configuration mounts `I18nProvider` → `:53` throws inside `useEffect` → React unwinds to the nearest boundary → `src/app/global-error.tsx`. The whole app is a blank error page, not a degraded one. `session-id.ts:5` is on the view-count/analytics path and throws the same way. This is precisely the SSR/throw case `safe-storage.ts` was written for (`readStorage` returns null and swallows).

Smallest fix: replace each of the five unguarded files' calls with `readStorage`/`writeStorage`/`removeStorage` from `@/lib/utils/safe-storage`, using the already-registered `STORAGE_KEYS` entries (`reportLang`, `sessionId`, `swipeHintSeen`, `installDismissed`, `whatsNewSeen`, `hasVisited`) — no new keys needed, so no migration risk. Group (a) is a follow-up chore. `src/lib/utils/__tests__/safe-storage.test.ts` exists; add a lint rule (`no-restricted-properties` on `localStorage`) so the next partial migration fails CI rather than being discovered a third time.

`conflict_risk: true` (`src/components/input/PasteInput.tsx`, `src/hooks/useTeamReport.ts`, `src/hooks/useDarkMode.ts`, `src/hooks/useWalkthrough.ts`, `src/hooks/useDamageCalcs.ts`, `src/hooks/useHomePage.ts`, `src/lib/utils/safe-storage.ts`); `conflict_risk: false` (`src/lib/i18n/index.ts`, `src/lib/utils/session-id.ts`, `SwipeHint.tsx`, `InstallPrompt.tsx`, `WhatsNewModal.tsx`, `CommentSection.tsx`, `BrowserPushSettings.tsx`, `StatColorNote.tsx`)

`TICKET: VGC-395 (confirmed, re-scope) — 38 raw localStorage call sites, 5 files unguarded and able to blank the app in private browsing | priority: High | confidence: high`
Files: `src/lib/i18n/index.ts`, `src/lib/utils/session-id.ts`, `src/components/ui/SwipeHint.tsx`, `src/components/ui/InstallPrompt.tsx`, `src/components/ui/WhatsNewModal.tsx`, `src/components/input/PasteInput.tsx`, `src/lib/utils/safe-storage.ts`, `eslint.config.mjs`

---

## 9. `/api/sync` abandons a hung poll without a rejection handler — `9f5d768` (ddbf469)

**File:** `src/app/api/sync/[id]/route.ts:167-186`.

```ts
const timedOut = new Promise<"timeout">((resolve) => {
  timeout = setTimeout(() => resolve("timeout"), POLL_TIMEOUT_MS);
});
try {
  if ((await Promise.race([poll(), timedOut])) === "timeout") {
    shutdown("timeout");
    return;                 // ← poll() is still pending, now unobserved
  }
} catch { /* DB error — skip this cycle */ }
```

The commit's comment is explicit that the abandoned poll is tolerated (*"the abandoned poll can then only reach send() and shutdown(), which are no-ops once closed"*) — true for its *resolution* path, but not for its *rejection* path. Once `Promise.race` settles with `"timeout"` and the function returns, nothing is attached to the `poll()` promise. If the hung Neon query then errors (which is the likely end state of a query slow enough to trip an 8 s timeout — a connection reset, a statement timeout), it rejects with no handler.

Failure scenario: Neon has a connection blip during a 90 s SSE stream. The poll at t=5 s hangs; at t=13 s `POLL_TIMEOUT_MS` fires, the stream closes cleanly with `end: {reason:"timeout"}` and the client reconnects (good). At t=30 s the abandoned `sql` promise rejects → `unhandledRejection` in the Node runtime. On Vercel this surfaces as a function-level error log at best and can terminate the instance at worst, which would also kill any *other* SSE streams sharing it.

Smallest fix: observe it before returning —

```ts
const inflightPoll = poll();
inflightPoll.catch(() => {});            // abandoned polls must not reject unobserved
if ((await Promise.race([inflightPoll, timedOut])) === "timeout") { shutdown("timeout"); return; }
```

`src/app/api/sync/[id]/__tests__/route.test.ts` already simulates a 7 s and a 20 s poll (`:310`, `:334`); the regression test is a third fixture whose slow query *rejects* after the timeout, asserting no unhandled rejection.

`conflict_risk: true` (`src/app/api/sync/[id]/route.ts`, `src/app/api/sync/[id]/__tests__/route.test.ts`)

`TICKET: /api/sync abandons a timed-out poll with no rejection handler (unhandledRejection on a Neon blip) | priority: Medium | confidence: med`
Files: `src/app/api/sync/[id]/route.ts`, `src/app/api/sync/[id]/__tests__/route.test.ts`

---

## 10. `/explore/spreads` ships an empty page to crawlers for an hour after every deploy — `9f5d768` (ca6a155)

**File:** `src/app/explore/spreads/page.tsx:25` (`revalidate = 3600`), `:163-176` (empty state), `src/app/sitemap.ts` (+2 lines adding the URL).

The page's own comment states the problem and accepts it: *"The production build has no DATABASE_URL, so the build-time HTML is the empty state; an hour keeps that window short after each deploy."* But the page is simultaneously added to the sitemap, linked from `ExploreHero.tsx`, given a `summary_large_image` card and seven SEO keywords — and `metadata` is a static object with no `robots` directive. The JSON-LD `ItemList` is correctly suppressed when empty (`:75`), which shows the author thought about thin content for structured data but not for the page itself.

Failure scenario: a production promote happens; Googlebot crawls `/explore/spreads` within the hour and indexes a page whose only body content is *"Not enough public team reports yet to rank Pokémon by usage."* under an `<h1>Most-Used Pokémon</h1>` that the title tag promises is a ranking. For an SEO-critical surface this is the exact thin-content pattern the `getSpeciesWithSpreadData` doc comment says the sitemap avoids for `[species]` pages — applied inconsistently to their parent.

Smallest fix: convert `metadata` to `generateMetadata()`, wrap `getSpeciesUsage` in React `cache()` so the page and the metadata share one DB read per render, and emit `robots: { index: rows.length > 0, follow: true }`. Three lines plus the `cache()` wrapper, no behaviour change when data is present.

`conflict_risk: true` (`src/app/explore/spreads/page.tsx`, `src/app/sitemap.ts`, `src/lib/spreads/species-spreads.ts`, `src/app/explore/spreads/__tests__/page.test.tsx`)

`TICKET: /explore/spreads is sitemapped and indexable while serving its empty state for an hour after each deploy | priority: Medium | confidence: med`
Files: `src/app/explore/spreads/page.tsx`, `src/lib/spreads/species-spreads.ts`, `src/app/sitemap.ts`

---

## 11. Explore's keyset pagination sorts on an expression, so no index can serve it — `pre-window; surfaced by `31d72c4``

**File:** `src/app/api/explore/route.ts:201`, `:219`, `:238`.

Flagged because `31d72c4` removed the banner that told the next reader to measure this. Every branch now orders by `date_trunc('milliseconds', s.created_at) DESC, s.id DESC`. That is correct (it is what fixed VGC-295) but it is an *expression*, so `idx_shares_created_at` cannot satisfy the sort — Postgres must seq-scan `shares` and sort. The deleted banner said the edit was gated on *"an `EXPLAIN` against a real database … Explore is a hot, cached path and index behaviour matters, so it must not be a blind edit."* The edit landed; there is no evidence in the tree that the EXPLAIN was run, and `31d72c4` replaced that instruction with "Keep the two in step".

No DATABASE_URL in this container, so this is unverified by measurement — stated as a risk, not a finding.

Smallest fix: `CREATE INDEX idx_shares_created_ms_id ON shares (date_trunc('milliseconds', created_at) DESC, id DESC) WHERE deleted_at IS NULL;` — a matching expression index, so the planner can use it for both the WHERE tuple comparison and the ORDER BY. `src/lib/db/migrations/` is hand-applied, so this is a migration file plus a line in `ensureTable()`. Run `EXPLAIN (ANALYZE, BUFFERS)` on the chronological branch before and after.

`conflict_risk: false` (`src/app/api/explore/route.ts` is not listed; `src/lib/explore/chronological-cursor.ts` is also not listed)

`TICKET: EXPLAIN the Explore keyset queries and add the matching expression index for date_trunc ordering | priority: Medium | confidence: low`
Files: `src/app/api/explore/route.ts`, `src/lib/db/migrations/`, `src/lib/db.ts`

---

## 12. Four Cypress specs were skipped rather than deleted — `d5ec80f`

**File:** `cypress/e2e/home.cy.ts:33,57,63`, `cypress/e2e/team-report.cy.ts:122`.

A commit titled *"Cypress specs match the current UI"* converted four specs to `it.skip`. To its credit each carries a one-line reason, and every reason is a genuine UI removal (the "Load sample" button, the home Community section, the feature pills, the SpeedTierChart "Base" legend). These are the only four skipped specs in the repo.

Why it is still worth a ticket: a spec that can never pass again is dead code, not disabled coverage. Left as `it.skip` it shows up in every run's summary as "4 pending", which trains the reader to ignore pending counts — and the next genuinely-flaky spec gets the same treatment with less justification. The commit message also reads as if the specs were updated, when four of them were switched off.

Smallest fix: delete all four blocks. If the assertions still describe behaviour that should exist somewhere (the `/explore` link, now in the navbar), move the assertion into `navbar.cy.ts` rather than deleting it.

`conflict_risk: true` (`cypress/e2e/home.cy.ts`, `cypress/e2e/team-report.cy.ts`, `cypress/e2e/navbar.cy.ts`)

`TICKET: Delete the four permanently-skipped Cypress specs instead of leaving them pending | priority: Low | confidence: high`
Files: `cypress/e2e/home.cy.ts`, `cypress/e2e/team-report.cy.ts`, `cypress/e2e/navbar.cy.ts`

---

## 13. Small things, one ticket — `9f5d768`, `18f4e44`, `98961e0`

Each too small to stand alone; all low-risk and cheap.

- **`src/app/api/sprite/route.ts:11-13`** — the comment says *"Sprites are PNG or GIF"* while `ALLOWED_TYPES` is `png/gif/webp`. `18f4e44` added webp and did not update the line above it. One-line fix.
- **`src/app/api/sprite/route.ts:144-150`** — the proxy re-serves third-party bytes from our own origin with the upstream `Content-Type` echoed verbatim (params included) and no `X-Content-Type-Options: nosniff`. The allowlist makes this safe today (Showdown only, three image types, PNG magic bytes are not checked here but are at `og-sprite.ts:33`), but `nosniff` is the standard belt for a byte-proxy and costs one header.
- **`src/app/champions/[pokemon]/og-sprite.ts`** — a 12-line helper (`megaGuideSpecies`) sharing its filename with `src/lib/sharing/og-sprite.ts`, which `opengraph-image.tsx:2-3` now imports side by side. `98961e0`/`9f5d768` left two different "og-sprite" modules one import line apart. Rename to `mega-sprite-species.ts`.
- **`src/hooks/share-path.ts`** — added by `51bab0d` with no test beside it, against CLAUDE.md's *"New logic in `src/lib/` gets a vitest test"*. It is one branch reading `window.location.pathname`, and the SECURITY note in `useHomePage` is what it guards, so a 5-line test is worth having.

`conflict_risk: true` (`src/app/api/sprite/route.ts`, `src/hooks/share-path.ts`, `src/app/champions/[pokemon]/og-sprite.ts`, `src/app/champions/[pokemon]/opengraph-image.tsx`)

`TICKET: Sprite-proxy nosniff + stale comment, rename the duplicate og-sprite module, test share-path | priority: Low | confidence: high`
Files: `src/app/api/sprite/route.ts`, `src/app/champions/[pokemon]/og-sprite.ts`, `src/app/champions/[pokemon]/opengraph-image.tsx`, `src/hooks/share-path.ts`

---

## Checked and clean

Recorded so the next reviewer does not redo it.

- **`ph-no-rageclick` is real.** Verified against the installed `posthog-js`: `dist/module.js` ships `fs = [".ph-no-rageclick", ".ph-no-capture"]` as the default `css_selector_ignorelist`. The four opt-out classes added by `062c22c` are honoured; the mitigation is not a no-op.
- **No TODO/FIXME/HACK/XXX/`ponytail:` introduced** anywhere in `src/` across the 20-commit window (`git diff 645263d~1..062c22c -- src/ | grep '^+.*\(TODO\|FIXME\|HACK\|XXX\|ponytail:\)'` → empty).
- **No empty `catch {}` introduced.** Every new catch either logs, returns a typed fallback, or carries a comment saying why swallowing is correct.
- **`87b9ae3`** (collectionId/draftId validation) is correct and tested on both routes — zod `safeParse` before SQL, 400 on failure, tests added in the same commit.
- **`6362536`/`18f4e44`/`cc951d2`** (sprite proxy) are solid: https-only, host+path allowlist re-checked on **every** redirect hop, encoded-separator rejection, explicit default-port check, 5 MB streaming cap with `reader.cancel()`, 3 s abort, 600/min rate limit, Node runtime. 125 lines of tests. Only the two nits in §13.
- **`9f5d768`'s `og-sprite.ts`** is well built — per-fetch and whole-chain deadlines, PNG magic-byte check before handing bytes to satori, in-flight coalescing, byte-capped LRU memo, successes-only caching. 197 lines of tests. `renderTeamGraphic` became `async` and both call sites (`og-image.ts:102` awaits, `team-graphic/route.tsx:94` returns from an async handler) are correct.
- **`removeShareOgImage`/`publishShareOgImage`** use `after()`, not bare floating promises, so the writes are not cancelled when the lambda freezes.
- **`src/lib/spreads/species-spreads.ts`** refactor (`getSpeciesUsage`, `rankSpeciesUsage`) is clean, pure-function-extracted, documents its Neon cost, and is tested (86 lines).
- **Test discipline in this window is genuinely good**: `2a5cacd` added 19 route test files (1605 lines) pinning auth gates, cron auth and the malformed-JSON 400; `9f5d768` and `062c22c` each shipped tests beside their changes. The CLAUDE.md "new logic gets a test" rule was followed everywhere except `src/hooks/share-path.ts` (§13).
- **No fail-open in `rate-limit.ts`**: the Upstash path falls back to a per-instance in-memory limiter rather than allowing unconditionally.
- **No copy-paste duplication found between the new route handlers** — `2a5cacd`'s tests share helpers, and the window's routes consistently use `@/lib/api/*` (`ids`, `json-body`, `display-name`, `search-vector`, `report-summary`) and `collaboration-access`. That refactor (`c174280`…`31db436`, just before this window) looks complete at the API layer; the incomplete one is `safe-storage` (§8).

## Not assessable in this container

- **PostHog**: no credentials, so §1 and §4 cannot be sized against real event volume, and no error data was available to correlate with any finding. No root cause anywhere in this report is inferred from PostHog.
- **Neon**: no `DATABASE_URL`, so §11's index claim is reasoning about the query plan, not a measured `EXPLAIN`.
- **Linear**: VGC-401 ("three small cleanups") could not be opened, so its three items are neither confirmed nor re-filed here. Everything above was derived from the tree and git history only.
