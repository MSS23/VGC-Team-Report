# C5 — Code review of the last 20 commits on `main` — 07-12-26

Window: `645263d` (2026-11-24) … `062c22c` (2026-12-03), read-only review.
Prior C5 reports consulted: `.swarm/c5-commit-review-23-11-26.md`, `.swarm/c5-commit-review-16-11-26.md`
(both predate every commit in this window except the `cleanup/2026-11` wave, and neither
covers any commit reviewed here). Conflict risk: `.swarm/main-changed-files.md` — overlaps
flagged per finding.

---

# PART 1 — ROOT CAUSE: rage-click dedupe does not dedupe (`062c22c`, VGC-380..384)

## Verdict

**Hypothesis 1 is correct — "dedupe state held in module-level memory that does not
survive serverless cold starts" — but by an indirect route that makes it invisible.**

The commit *looks* like it replaced the module-level map with cross-instance Upstash
dedupe. It did not. The Upstash call it added **silently reports success when Upstash is
not configured**, which leaves the pre-existing module-level `Map` as the only dedupe in
effect — and that map dies on every cold start.

## The two lines

```
src/lib/cache.ts:82-83
    const r = getRedis();
    if (!r) return "acquired";          // ← no Redis configured ⇒ "you own the key"
```

```
src/app/api/webhooks/posthog/route.ts:306-314
    if (isRageclick(event)) {
      const key = rageclickDedupeKey(properties);
      const claim = await cacheSetIfAbsentResult(key, RAGECLICK_COOLDOWN_SECONDS).catch(() => "error" as const);
      if (claim === "exists") {  return NextResponse.json({ ok: true, deduped: true }); }
      if (claim === "acquired") dedupeKey = key;          // ← line 312
      else console.warn("PostHog webhook: rage-click dedupe unavailable, …");
    }
```

`cacheSetIfAbsentResult` has three outcomes and the route handles only two meaningfully.
`"acquired"` conflates **"I claimed the key in Redis"** with **"there is no Redis, so
nothing was claimed"**. In the second case line 312 stores a key name that was never
written anywhere, the ticket is created, and the `console.warn` on line 313 never fires —
so the failure produces no log line, no metric and no behavioural difference from success.
`src/lib/cache.ts:63-68` documents this conflation deliberately ("Redis is not configured
… so the caller's side-effect should still run"), and `src/lib/cache.ts:98-109` even warns
in prose that *"Any caller whose side-effect must NOT be silently dropped (webhook
idempotency guards) must call `cacheSetIfAbsentResult` and handle `"error"`
deliberately."* The new caller handles `"error"` and misses the other half of the warning.

With the Redis layer inert, the only remaining dedupe is:

```
src/app/api/webhooks/posthog/route.ts:203-204
    const recentTickets = new Map<string, number>();
    const DEDUP_WINDOW_MS = 60 * 60 * 1000; // 1 hour
```

…which is per-instance, per-lifetime, and additionally keyed on the **full `$current_url`**
(`route.ts:212-214`), not the path. Two deliveries landing on two Lambdas, or more than an
hour apart, or on a recycled instance, each open a ticket. That is exactly the observed
pattern: three `/tools/ev-to-sp` tickets in two days, then one more on a cold day.

## Hypotheses ruled out (with evidence)

| Hypothesis | Ruled out because |
|---|---|
| Keyed on something that varies per event | `rageclickDedupeKey` (`route.ts:242-253`) strips query/hash, lowercases and caps the path. For `/tools/ev-to-sp` the key is byte-identical across events. Correct as written. |
| Dedupe window too short | 24 h (`route.ts:234`). Long enough. |
| Ticket creation actually happens in the cron | No. `src/app/api/cron/posthog-errors/route.ts` only reads PostHog **error_tracking** groups and titles them `[PostHog] <error description>` (`:122-126`). The observed titles `Rage clicks on /tools/ev-to-sp` can only be produced by `formatEventTitle`'s `$rageclick` case at `route.ts:421-427`. The webhook is the creator. The cron is also weekly (Mon 08:00, `vercel.json`), which does not fit tickets dated Wed/Thu/Sun. |
| Linear-side duplicate detection never consulted | True but not the cause — the webhook never queries Linear at all, by design. The cron does (`posthog-errors/route.ts:82-109`); the webhook deliberately relies on its own key. |
| Wrong event name, so the dedupe branch is skipped | Ruled out: if `event` were not `$rageclick`/`rageclick`, `formatEventTitle` would fall to its `default:` branch and the titles would read `Rage Click`, not `Rage clicks on /tools/ev-to-sp`. |

## Why the test suite is green

`src/app/api/webhooks/posthog/__tests__/route.test.ts:8-18` replaces the whole `@/lib/cache`
module with a hand-written `Set` that **always** persists:

```ts
const redisStore = new Set<string>();
vi.mock("@/lib/cache", () => ({ cacheSetIfAbsentResult: vi.fn(async (key) => { … }) , … }));
```

The seven new tests therefore verify that the route *calls* the helper with the right key
and TTL. They cannot observe the production outcome, because the unconfigured-Redis path
is mocked out of existence. The tests assert the implementation, not the behaviour — and
would still pass if Upstash were deleted from the project. The commit also carries a
`APPROVE_WITH_NITS` from an independent reviewer, so the review did not catch it either.

Two secondary mechanisms can also produce same-path duplicates **even when Upstash is
healthy**, and should be fixed in the same pass:

1. **The idempotency key is released on an ambiguous outcome.**
   `route.ts:356-362` catches `AbortError` from the 5 s `linearFetch` and returns
   `{ ok: false, error: "timeout" }` with `issueCreated` still `false`; `route.ts:407`
   (`finally { if (dedupeKey && !issueCreated) await cacheDel(dedupeKey); }`) then deletes
   the claim. A Linear mutation that timed out client-side very often **did** create the
   issue. The next rage click on that page then opens a second one. The timeout branch is
   also the most likely one in practice: the handler already spends up to 5 s on
   `fetchSessionTimeline` (`route.ts:320-322`) before Linear is called, and the description
   can be 20 000 characters.
2. **Unbounded key cardinality.** `/s/cBf71DEr` (VGC-389) keys on the share id, so every
   share page is its own dedupe bucket and rage clicks on shared reports can never be
   deduped as a class.

## Timeline caveat the implementing agent must know

`062c22c` landed **2026-12-03 13:15 UTC**. VGC-385 (12-02) and plausibly VGC-386/387/388
(12-03) predate it, so most of the "it did not work" evidence is pre-fix noise from the
module-level map alone. The only unambiguously post-fix ticket is **VGC-389 (12-06), on
`/s/cBf71DEr`** — a path the per-page key could never have suppressed (mechanism 2).

That does **not** exonerate the commit, but it changes the priority order: the *proven*
post-fix defect is key cardinality; the *fail-open* is the defect that makes the whole
feature unverifiable either way. Also note that merging to `main` only produces a Vercel
**preview**; production needs a manual Promote (CLAUDE.md "Deploy model"). Whether
`062c22c` is live on `pokemonvgcteamreport.com` could not be checked from this container
(no Vercel MCP, no PostHog credentials — see `.swarm/posthog-insights.md`). **The human
should confirm the promote and confirm `UPSTASH_REDIS_REST_URL`/`_TOKEN` are set in the
Vercel *Production* environment before anyone concludes the new fix worked.**

## Concrete fix (NOT implemented — for tonight's implementing agent)

**1. Stop conflating "no Redis" with "claimed".** Add a fourth outcome to
`SetIfAbsentResult` in `src/lib/cache.ts:69` and return it at `:83`:

```ts
export type SetIfAbsentResult = "acquired" | "exists" | "error" | "unconfigured";
// cache.ts:82-83
const r = getRedis();
if (!r) return "unconfigured";
```

Keep every existing caller's behaviour by treating `"unconfigured"` exactly as they treat
`"acquired"` today (`cacheSetIfAbsent` at `:110-112` becomes
`=== "acquired" || === "unconfigured"` only if its current fail-closed contract is
preserved — check each of the three callers, and update `src/lib/__tests__/cache.test.ts:57-64`,
which currently pins `"acquired"` for the unconfigured case).

**2. Do not rely on an optional cache for correctness.** Neon is a hard dependency; Upstash
is optional. Move the rage-click claim to Postgres:

```sql
-- new table in ensureTable(), src/lib/db.ts
CREATE TABLE IF NOT EXISTS webhook_dedupe (
  key        TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

Claim with `INSERT … ON CONFLICT (key) DO NOTHING RETURNING key` after deleting rows older
than the cooldown; zero rows returned ⇒ duplicate ⇒ return `{ ok: true, deduped: true }`.
One row per path per day is a few hundred bytes — safe against the 512 MB Neon guardrail —
and the existing `cleanup` cron (daily 03:00) should purge `created_at < NOW() - INTERVAL '7 days'`.
If a DB-backed table is judged out of scope, the minimum acceptable alternative is to keep
Upstash but **fail closed on `"unconfigured"`** (skip ticket creation and log loudly), so
the failure is visible instead of silent.

**3. Never release the claim on an ambiguous Linear outcome.** At `route.ts:356-362`,
on `AbortError` set a `claimUncertain = true` flag and change `route.ts:407` to
`if (dedupeKey && !issueCreated && !claimUncertain) await cacheDel(dedupeKey);`.
Releasing the key is correct only for `success: false` (`:366-369`) and
"Linear not configured" (`:332-335`), where no issue can exist.

**4. Normalise high-cardinality paths before keying** (`route.ts:242-253`): collapse
`/s/<id>` → `/s/:id`, `/champions/<slug>` → `/champions/:slug`, `/explore/spreads/<x>` →
`/explore/spreads/:species`. Add a unit test per pattern.

**5. Make the next failure diagnosable.** Log the resolved dedupe key and the claim result
on every rage-click delivery (`route.ts:306-314`). There is currently no way to tell a
working dedupe from an inert one from the logs.

**6. Fix the test's blind spot.** Add one case in
`src/app/api/webhooks/posthog/__tests__/route.test.ts` that uses the **real** `@/lib/cache`
with `UPSTASH_REDIS_REST_URL`/`_TOKEN` unset (`vi.unmock` / a separate file, since the
module mock at `:9` is file-wide) and asserts that two same-path rage clicks produce **one**
`linearFetch` call. That test must fail against today's code — if it passes, the fix is not
in place.

**Conflict risk:** `src/app/api/webhooks/posthog/route.ts` and its test are both on
`.swarm/main-changed-files.md`. `src/lib/cache.ts` is **not**, but it has three other
callers (`api/views`, the og-image render lock, `api/user/export`) — any change to
`SetIfAbsentResult` must be made with `src/lib/__tests__/cache.test.ts` in the same commit.

---

# PART 2 — other findings

## F1 — HIGH — `TeamCardExport` asks `/api/sprite` for a parameter it has never supported — every Team Card sprite is a 400
**PREVIOUSLY-REPORTED** (`.swarm/c5-review-18-05-26.md:74`), but misdiagnosed there as a
CORS/`html2canvas` problem. The real cause is a parameter-name mismatch:

- `src/components/ui/TeamCardExport.tsx:153` and `:295` →
  `src={`/api/sprite?species=${encodeURIComponent(species)}`}`
- `src/app/api/sprite/route.ts:76-79` reads **only** `u` and returns
  `new NextResponse("Missing u", { status: 400 })` for anything else.

`git log -S"species" -- src/app/api/sprite/route.ts` returns **nothing**: the route has
never accepted `species`. So the "Download Team Card" flow in `ShareModal.tsx:401` and
`:629` renders six broken sprites and burns six rate-limited 400s per export (the new
600/min limit at `route.ts:73` counts them). This is pre-existing, not introduced by this
window — but `6362536` and `18f4e44` hardened this exact route and added 125 lines of tests
without noticing that its only non-`FallbackSprite` caller is broken, which is the kind of
thing a diff-scoped agent review misses.

Two local `<img>` copies here are also the pattern CLAUDE.md explicitly bans ("Use one of
these, not a local `<img>` fallback copy"). **Fix:** replace both with
`<FallbackSprite … proxied />`, which already builds `?u=` correctly
(`src/components/report/FallbackSprite.tsx:41`). NEW as a diagnosis; the symptom was
reported in May. No conflict risk (neither file is on the changed-files list).

## F2 — MEDIUM — the sprite proxy re-serves third-party bytes from our origin with no `nosniff`, and defaults an absent content-type to `image/png`
`18f4e44`'s message says the SVG-carrying-script risk was addressed. The allowlist at
`src/app/api/sprite/route.ts:13,135` does block `image/svg+xml`, but:

- `route.ts:134` — `const contentType = upstream.headers.get("content-type") ?? "image/png";`
  An upstream response with **no** content-type header is assumed to be a PNG and its bytes
  are re-served from our origin unvalidated. The `isPng` magic-byte check that
  `src/lib/sharing/og-sprite.ts:33-35` applies for exactly this reason is not applied here.
- `route.ts:144-150` — the response sets no `X-Content-Type-Options: nosniff`, and echoes
  the **raw** upstream header (including any `; …` parameters) rather than the normalised
  allowlisted value it just validated.

Risk is low while `ALLOWED_HOSTS` is a single Showdown host, but this is a same-origin
byte-reflector and the mitigations are one line each. **Fix:** add
`"X-Content-Type-Options": "nosniff"`, serve the normalised allowlisted type, and reject a
missing content-type instead of defaulting it. Nit in the same function: `route.ts:114`
checks `hop >= MAX_REDIRECTS` *after* the fetch, so up to `MAX_REDIRECTS + 1` upstream
requests are made. NEW. No conflict risk.

## F3 — MEDIUM — the `npm run check` gate can exit 0 having run nothing, and `--clean` is a silent no-op without `build`
`scripts/check.mjs` is the pre-commit gate for every commit in this repo (CLAUDE.md:
"Pre-commit gate — every commit, no exceptions"), so holes in it invalidate the evidence
behind every other commit.

- `check.mjs:91` — `process.exit(results.every((r) => r.ok) ? 0 : 1)`. With
  `--only=build --no-build` the step list is empty, the loop never runs, `results` is `[]`,
  `[].every(…)` is `true`, and the script prints a header with no rows and **exits 0**.
  A gate that reports PASS for zero work is worse than no gate. **Fix:** `process.exit(2)`
  with a message when the resolved step list is empty.
- `check.mjs:84` — `if (infosBefore && opts.clean) cleanBuildOutput(infosBefore);` and
  `:79` set `infosBefore` only for the `build` step, so `--no-build --clean` or
  `--only=test --clean` accepts `--clean` and cleans nothing, without saying so. On the
  nearly-full disk CLAUDE.md describes, an agent that trusts `--clean` leaves `.next`
  behind. **Fix:** warn when `--clean` is passed without `build` in the step list.

NEW. **Conflict risk: `scripts/check.mjs` and `scripts/__tests__/check.test.mjs` are both
on `.swarm/main-changed-files.md`** — coordinate before touching.

## F4 — LOW-MEDIUM — comments and commit messages that claim more than the code does
Three in this window, all the "agent wrote the intent, not the result" shape:

1. `src/lib/api/ids.ts:22` — `/** Exactly the ids generateAlphanumericId(8) produces. Used
   by share, fork, versions, sync, collections. */` on `STRICT_SHARE_ID_RE`. **Collections
   do not use it**: collection ids are 10 characters
   (`src/app/api/user/collections/route.ts:89`) and validated by a locally-declared
   `CollectionIdSchema` at `src/app/api/user/collections/route.ts:17`. Per the CLAUDE.md
   Architecture map, `src/lib/api/ids.ts` is the home for "share/collection ids" — so this
   is also the repeated local-copy-of-a-shared-helper problem, caught early (one copy so
   far). **Fix:** move `CollectionIdSchema`/`COLLECTION_ID_RE` into `src/lib/api/ids.ts`
   and correct the comment. (`87b9ae3` is otherwise a clean commit — it correctly reuses
   `ShareIdSchema` and `readJsonBody`, and 8-char draft ids do match the schema, so there
   is no regression there.)
2. `src/app/api/webhooks/posthog/route.ts:196` — "Rage clicks are also deduped per page for
   24h across instances via Upstash." True only when Upstash is configured; see Part 1.
3. `6634512`'s message — "the branch patterns that created most of the recent canceled
   preview builds". `vercel.json`'s `deploymentEnabled` block covers `swarm-nightly-*`,
   `claude-dev`, `ccr-*`, `feat/*`, `fix/*` — but **not `chore/*` or `docs/*`, and not
   `dev`**, the long-lived integration branch CLAUDE.md describes. Two of the PRs merged in
   this very window came from `chore/…` branches. Cheap follow-up: add `chore/*`, `docs/*`,
   `test/*` and decide explicitly about `dev`.

NEW. `src/lib/api/ids.ts` and `src/app/api/user/collections/route.ts` are not on the
changed-files list; `vercel.json` is not either.

## F5 — LOW — weak and magic-delay Cypress assertions, and four specs skipped rather than deleted
`d5ec80f` ("Cypress specs match the current UI"):

- `cypress/e2e/team-report.cy.ts:115-119` —
  `cy.goToSlide("Team Analysis"); cy.wait(500); cy.contains("Team Analysis").should("be.visible")`.
  The assertion matches the nav label the test just clicked, so it passes whether or not
  the slide renders anything. It would pass if `SpeedTierChart` were deleted. Assert on
  chart content instead.
- `cypress/e2e/home.cy.ts:33,57,63` and `cypress/e2e/team-report.cy.ts:122` — four
  `it.skip`s. Each carries an honest comment explaining the UI is gone, which is far better
  than the usual silent skip, but a permanently-skipped spec for removed UI is dead code:
  delete them.
- `cy.wait(500)` fixed delays appear throughout the edited specs; prefer an assertion-based
  wait.

NEW. No conflict risk (Cypress specs are not on the changed-files list).

## F6 — LOW — new usage hub is indexable while it renders its empty state after every deploy
`src/app/explore/spreads/page.tsx:20-25` states plainly: *"The production build has no
DATABASE_URL, so the build-time HTML is the empty state; an hour keeps that window short
after each deploy."* The page sets `revalidate = 3600` and a full canonical/OG metadata
block, but **no `robots: { index: false }` for the empty/`unavailable` case** — so for up to
an hour after each promote, an SEO-targeted page can be crawled with no content. The
`[species]` pages have a `MIN_INDEXABLE_REPORTS` noindex threshold; the hub has no
equivalent. **Fix:** emit `robots: { index: false }` (or serve 503-ish messaging) when
`getSpeciesUsage()` returns `unavailable: true` or zero rows. Possibly R6-SEO's territory —
coordinate. **Conflict risk: `src/app/explore/spreads/page.tsx` is on
`.swarm/main-changed-files.md`.**

---

# Things checked and found sound (so nobody re-reviews them)

- **`src/hooks/useCollaborativeSync.ts:156-175`** (the new `end` handler). Cleanup is
  correct: `disposed` is checked after `es.close()` and before scheduling, and the effect
  teardown at `:196-200` sets `disposed`, closes the stream and clears `retryTimer`. The
  terminal-vs-retry split matches the server's reason vocabulary. The `catch {}` at `:161`
  is a deliberate, documented "treat an unparseable reason as expired". No leak, no
  double-connect, no missing dependency — `[enabled, shareId, applyRemote]` is complete
  and `applyRemote` is memoised upstream. The only soft spot: an `end: "expired"` loop
  resets `retryCount = 0` every cycle (`:173`), so there is no backoff ceiling if the
  server ever ends streams immediately; with `MAX_STREAM_MS = 90_000` that is ~1 reconnect
  per 90 s, which is fine as configured. Not worth a ticket today.
- **`src/app/api/sync/[id]/route.ts`** (`maxDuration = 120` / 90 s stream cap / self-
  scheduling non-overlapping poll / idempotent `cleanup` run from both `start` and
  `cancel`). This is genuinely good work; the `POLL_TIMEOUT_MS` race ends the stream rather
  than stacking polls, and the comment explains why `Promise.race` cannot cancel the query.
  The `catch {}` at `:179-180` swallows DB errors per cycle without logging — pre-existing
  behaviour, and arguably right for a 5 s poll, but a counter that ends the stream after N
  consecutive failures would be an improvement.
- **`ph-no-rageclick` (the other half of `062c22c`) is real, not invented.** Verified
  against the installed library: `node_modules/posthog-js/dist/module.js` defines
  `[".ph-no-rageclick", ".ph-no-capture"]` as the default `css_selector_ignorelist` and
  consults it on the `$rageclick` path. posthog-js 1.392.0. The comment in
  `src/components/report/__tests__/rageclick-optout.test.tsx:1-8` is accurate. Coverage is
  partial, though — only `/tools/ev-to-sp` inputs, slide prev/next and the spread sliders
  are opted out, so `/` and `/s/*` (VGC-388, VGC-389) are untouched.
- **`src/lib/sharing/og-sprite.ts` and `src/app/champions/[pokemon]/og-sprite.ts` are not
  duplicates** — the latter is a 12-line slug mapper over `MEGA_BY_SLUG`. Correctly
  factored. `resolveOgSprite` memoises successes only and shares in-flight promises; the
  byte-level `isPng` check is the right call for `next/og`.
- **`src/lib/spreads/species-spreads.ts`** — the `getSpeciesUsage` / `rankSpeciesUsage`
  split is a clean refactor with a pure function under test, a deterministic tie-break, and
  an `unavailable` flag that is genuinely consumed by both consumer pages
  (`explore/spreads/page.tsx:165`, `explore/spreads/[species]/page.tsx:207`).
- **`87b9ae3`** reuses `@/lib/api/ids` and `@/lib/api/json-body` as CLAUDE.md requires, and
  its regression tests assert "the DB was never touched", which is behaviour, not
  implementation. Model commit for this repo.
