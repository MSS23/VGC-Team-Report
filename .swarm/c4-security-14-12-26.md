# C4 — Security audit, 14 Dec 2026

Read-only. Base: `swarm-nightly-2026-12-14` (tip `d9549af`, on top of `main` @ `062c22c`).
Scope: `npm audit` reachability, secret scan (tree + 149-commit history, blob level), OWASP
review of all 58 `src/app/api/**` handlers, webhook signature verification.
No edits, no commits, no builds, no outbound sends, no probing of any live host.

**PostHog caveat (stated, not worked around):** no PostHog credentials in this container, so
there is no exception/replay data to cross-reference. Every reachability claim below is from
code and the dependency graph only.

Prior reports read to avoid repeats: `.swarm/c4-security-23-11-26.md`, `-16-11-26.md`,
`-09-11-26.md`. Everything the 23 Nov report marked "verified fixed, do not re-report" was
spot-checked and is still fixed; it is not restated here.

---

## 0. Headline

**No P0. No committed secret.** The one history hit that looked like a real Linear API key is
the guard test's own synthetic fixture — proof in §2.

Two previously-High findings are now **fixed** (fork redaction bypass, and VGC-253's missing
owner column). The top finding tonight is a **residual of the VGC-253 fix**: the ownership
binding is per exact-case `name`, but every read matches on `LOWER(name)`, so a
differently-cased row still takes over a verified creator's public page.

---

## 1. Findings, ordered by exploitability

### H-1 — Verified-creator page takeover survives the VGC-253 fix, via name casing

`src/app/api/user/profile/route.ts:99-114` · `src/app/api/creator/[name]/route.ts:64-95` ·
`src/lib/db.ts:90-108`

The VGC-253 fix is real and I confirmed it: `creator_profiles` now has a `user_id` column
(`db.ts:108`) and the `ON CONFLICT (name) DO UPDATE` carries
`WHERE creator_profiles.user_id IS NULL OR creator_profiles.user_id = ${user.id}`
(`profile/route.ts:112`), returning 409 when the row belongs to someone else. The plain
overwrite is closed.

It is still bypassable, because **the ownership guard is keyed on the exact-case primary key
while every read matches case-insensitively**:

- `creator_profiles.name` is `TEXT PRIMARY KEY` (`db.ts:91`) — case-**sensitive**. So
  `"MANRAJ"` and `"Manraj"` are two different rows and `ON CONFLICT (name)` never fires
  between them. The attacker's `INSERT` therefore *succeeds outright*; the `WHERE` that
  protects the victim is never evaluated.
- The public read selects `WHERE LOWER(name) = ${creatorName.toLowerCase()}` with
  `ORDER BY (user_id IS NULL), name LIMIT 1` (`creator/[name]/route.ts:71-77`). Both rows
  match. The first sort key is a tie (both claimed), so **`ORDER BY name` decides**, and the
  attacker picks the casing that sorts first. ~10 candidate casings, each one PUT and then
  fetched; the 60 s cache (`:10`) is the only delay.
- The verified badge is resolved independently, `LOWER(name)` against `verified_creators`
  (`creator/[name]/route.ts:65`, same pattern at `explore/route.ts:286` and
  `spotlight/route.ts:51`), so it renders for the attacker's row.

Result: attacker-controlled `bio`, `twitter`, `discord`, `youtube` and `avatarUrl` under a
**verified badge on the production domain** — the same phishing primitive VGC-253 was filed to
remove. Authenticated, no tooling, minutes. The code comment at `:66-70` shows the
two-rows-differing-only-in-case case was *seen* and answered with a deterministic tiebreak;
determinism is what makes it reliably winnable rather than flaky.

Secondary, same root cause: a verified creator who has **never saved a profile** has no row at
all, so the first claim is unconditional. The `user_id IS NULL` legacy path at `:112` is
documented as deliberate, but combined with a name in `verified_creators` it is a free
takeover with no casing trick needed.

Fix shape: make the identity key case-insensitive and single — a unique index on
`LOWER(name)` (plus a one-off collapse of existing case-variant rows), so the conflict target
and the read key are the same thing. Refusing a save whose `LOWER(name)` matches a
`verified_creators` row the caller does not already own is the cheap partial.

`TICKET: Verified-creator page takeover still reachable via name casing (VGC-253 residual) | priority: High | confidence: high`
Files: `src/app/api/user/profile/route.ts` (`conflict_risk: true`),
`src/app/api/creator/[name]/route.ts`, `src/lib/db.ts`,
`src/lib/db/migrations/` (new unique index on `LOWER(name)`).

---

### H-2 — Rage-click dedupe fails open in a shared cache helper (VGC-390 — CONFIRMED, unchanged)

`src/lib/cache.ts:83` · `src/app/api/webhooks/posthog/route.ts:306-314, 407`

Re-verified line by line. `cacheSetIfAbsentResult` returns `"acquired"` when Redis is simply
not configured (`cache.ts:83`, `if (!r) return "acquired";`) — documented as intentional at
`cache.ts:62-64`, which is exactly the trap: the caller cannot distinguish "I claimed the key"
from "there is no store". `webhooks/posthog/route.ts:312` then sets `dedupeKey` for a key that
was never written and falls through to the module-level `Map`, which no serverless cold start
survives. VGC-390's root-cause analysis, line numbers, and the note that the 7 new tests mock
`@/lib/cache` with a perfect store (`__tests__/route.test.ts:9`) are all accurate.

Worth adding to the ticket: `cacheSetIfAbsentResult` has **two** callers, and the other one
(`webhooks/clerk/route.ts:62-74`) relies on the fail-open behaviour *on purpose*, with a long
justification at `:49-61`. So the fix cannot just flip the helper's default — it needs the
explicit `"unconfigured"` outcome VGC-390 proposes, with Clerk opting into open and PostHog
into closed. Do not re-file; add this note.

`TICKET: (VGC-390) add an explicit "unconfigured" outcome — Clerk opts open, PostHog opts closed | priority: High | confidence: high`
Files: `src/lib/cache.ts`, `src/app/api/webhooks/posthog/route.ts` (`conflict_risk: true`),
`src/app/api/webhooks/clerk/route.ts`.

---

### M-1 — A registered user's email address is written to Vercel logs (carried over, still open)

`src/app/api/webhooks/clerk/route.ts:100`:
`console.error("Failed to send welcome email to", primaryEmail.email_address);`

Unchanged since 23 Nov; `.swarm/new-tickets-23-11-26/04-pii-in-logs.md` was drafted but I find
no VGC number for it in `.swarm/tickets-14-12-26/`, so it appears never to have been filed.
`data.id` is already used for this purpose at `:85-87`. One line.

A full sweep of every `console.*` in `src/app/api/**` and `src/lib/**` found exactly one other
candidate: `src/lib/email.ts:67`, `console.error("Resend error:", res.status, text)` — the
Resend error body echoes the rejected recipient, so a bad-address failure logs the address too.
Same fix, same file family. Everything else logs counts, user ids, or the *absence* of an env
var. `src/lib/discord-webhook.ts` routes all four of its log lines through
`redactWebhookUrl()` — correct.

`TICKET: Clerk webhook and Resend error path log user email addresses | priority: Medium | confidence: high`
Files: `src/app/api/webhooks/clerk/route.ts:100`, `src/lib/email.ts:67`.

---

### M-2 — `og-sprite` follows redirects off the allowlisted host; the sprite route no longer does

`src/lib/sharing/og-sprite.ts:65-68`

`src/app/api/sprite/route.ts` was hardened in `6362536` to `redirect: "manual"` with every hop
re-checked (`:99-127`). `og-sprite.ts`, which fetches the *same* host for `next/og` renders,
still uses a bare `fetch` with default redirect-following, so a redirect response from
`play.pokemonshowdown.com` is followed to any host, server-side, from the Vercel function.

Bounded: the URL is built from a hardcoded `BASE` plus `resolveSlug()`, and I verified
`toSlug()` (`src/lib/utils/sprite-slug.ts:3-13`) collapses everything to `[a-z0-9-]` — no `/`,
no `.`, no `%` — so there is **no path traversal and no attacker-chosen initial host**. The
response must also pass `isPng()` magic-byte checks and a 512 KB cap, and lands only as a data
URL inside an OG image. So this needs a hostile or compromised Showdown CDN to matter: real
SSRF hardening debt, low exploitability. One line, and it buys parity with the route that was
already fixed.

`TICKET: og-sprite fetch should use redirect: "manual" like the sprite route | priority: Low | confidence: high`
Files: `src/lib/sharing/og-sprite.ts:65` (`conflict_risk: true`).

---

### M-3 — An Upstash outage turns into a 500 on every rate-limited route

`src/lib/rate-limit.ts:72-77`

When `redis` is truthy, `limiter.limit(key)` is awaited with no `try/catch`, so an Upstash
error propagates to the route's own catch and becomes a 500. The in-memory fallback at `:77`
is only reached when the env vars are *absent*, never on a live failure. Security-wise this
fails **closed**, which is the right direction and better than VGC-390's path — but it is an
availability cliff: one Upstash blip 500s most of the API. Wrapping the Upstash branch and
falling back to `isRateLimitedInMemory` keeps the limit enforced per-instance instead.

`TICKET: rate-limit should fall back to in-memory on an Upstash error, not 500 | priority: Low | confidence: high`
Files: `src/lib/rate-limit.ts:72-77` (`conflict_risk: true`).

---

### L-1 — CSRF validation in `src/proxy.ts` is still unreachable for every application route

`src/proxy.ts:97-119`. Unchanged from 23 Nov M-2, re-verified: `:97` already 403s the exact
condition `isTrueCrossOrigin` tests at `:117`, for every path except `/api/discord`,
`/api/webhooks/*` and `/api/setup`. Assurance finding, not a live hole — CORS is doing the
work. Either make the layering real or correct the comment at `:104-109`. Carry over, do not
re-file.

`TICKET: (carry-over) proxy.ts CSRF block is unreachable — fix the layering or the comment | priority: Low | confidence: high`
Files: `src/proxy.ts:97-119` (`conflict_risk: true`).

---

### L-2 — Informational: the PostHog project token sits in an OTel exporter URL query string

`src/instrumentation.ts:28`: `url: \`https://eu.i.posthog.com/i/v1/logs?token=${token}\``.
The value is `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` — public by design, it ships to every browser
— so this is **not** a secret leak. Noted only because a query-string credential lands in any
exporter error log, and because the same literal value appears in `.swarm/` (see §2). No action
beyond awareness; moving it to a header would be tidier.

No ticket.

---

## 2. Secret scan — clean, including the one history hit that looks real

### Working tree

Scanned the whole repo except `node_modules/`, `.next/`, `.git/` — `src/`, `scripts/`,
`.github/`, `docs/`, `cypress/`, `.planning/`, `.swarm/`, `.env.example`, `vercel.json`,
`next.config.ts`, all root config — for: `sk_live`/`sk_test`/`pk_live`/`pk_test`, `whsec_`,
`phc_`/`phx_`, `lin_api_`/`lin_wh_`, `ghp_`/`gho_`/`github_pat_`, `AKIA`, `AIza`, `xox[baprs]-`,
`npm_…`, PEM private-key banners, credentialed `postgres(ql)://user:pass@` URLs, Discord
webhook URLs with a real snowflake + 40+ char token, and `SECRET|TOKEN|API_KEY|PASSWORD|
PRIVATE_KEY|WEBHOOK_URL`-shaped assignments to any 16+ char literal.

**No live credential.** Every hit is a placeholder, a synthetic test fixture, or prose:

| file:line | what | verdict |
|---|---|---|
| `.env.example:10` | `postgresql://user:pass…` | placeholder |
| `.env.example:34` | `phc_xxxx…` | placeholder |
| `.env.example:87-88` | `https://discord.com/api/webhooks/xxxx/xxxx` | placeholder |
| `docs/STRIPE_PAID_REPORTS_ARCHITECTURE.md:335-338` | `sk_t…`, `pk_t…`, `whse…` + ellipsis | design doc |
| `src/app/api/webhooks/clerk/__tests__/route.test.ts:36` | `whse…` + "not_a_real_one" | test |
| `src/app/api/webhooks/clerk/__tests__/signature.test.ts:15-16` | `whse…` built from `Buffer.from(...)` | test |
| `src/app/api/webhooks/posthog/__tests__/route.test.ts:257` | `sk_l…` nested-secret fixture | test |
| `src/lib/api/__tests__/search-vector.test.ts:6` | `post…@example.invalid` | test |
| `src/lib/security/__tests__/no-hardcoded-secrets.test.ts:228-238` | the whole `FAKE` fixture block | synthetic, string-concatenated so the guard does not flag itself |
| `.swarm/r-clerk-webhook-18-05-26.md:39`, `.swarm/discord-failed-12-05-26.md:35` | `whse…`, `http…/…` | runbook placeholders |

**No literal Linear or Discord webhook signing secret anywhere in the tree.** Specifically
checked, since CLAUDE.md treats that as a P0.

### History — the `lin_api_` hit, resolved

Enumerated 2,916 objects → 1,494 blobs across all 149 commits of this (shallow) clone and
grepped every blob's bytes for the high-confidence shapes above. Hits: the `whse…xxxx`
placeholder (3 blobs), the `post…` placeholder (14 blobs), and **one 60-character
`lin_…`-prefixed string** in blob `8d8211fca5920b5a2894fe352b81f131bb10fc10`.

Resolved, and it is **not a credential**:

- The blob is an **earlier revision of `.swarm/c4-security-23-11-26.md`** (present in 4
  commits). The file's current text at `:50` reads
  "`lin_api_<52 chars — the guard test's own FAKE.linear fixture with "abcdef" spliced in
  mid-string; literal redacted, VGC-350>`" — i.e. a later commit redacted it deliberately.
- The literal's first four characters after the prefix are `9f3c`, which is exactly the start
  of `FAKE.linear` in `src/lib/security/__tests__/no-hardcoded-secrets.test.ts:231`
  (`"lin_" + "api_" + "9f3c…" + …`). The 60-char length is the 44-char fixture with the
  `WORD_BOUNDED_FILLER` (`:226`) spliced in — which is precisely what GAP-3 was demonstrating.

So: a **synthetic** fixture was pasted into a report, then redacted. Nothing to rotate.
(SHA-256 of the literal recorded locally only; not printed. First 4 chars shown above are the
whole disclosure.)

The pickaxe counts that look alarming — `lin_api_` 10 commits, `whsec_` 10, `AKIA` 8, `ghp_` 6,
`sk_live_` 7, `phx_` 4, `lin_wh_` 6 — are all the guard test plus the audit documents, same
conclusion the 09 Nov and 16 Nov reports reached. The single
`discord.com/api/webhooks/1…` commit (`debb381`) is a doc comment in
`src/lib/discord-webhook.ts:43`, not a URL.

**Standing caveat, unchanged:** `.git/shallow` exists, so pre-history is outside this clone and
cannot be cleared from here. VGC-305 (rotation) remains a human dashboard action.

### New, minor: PostHog event payloads in untracked ticket drafts

`.swarm/tickets-14-12-26/VGC-385.md:25`, `-386:25`, `-387:25`, `-388:25`, `-389:25`,
`-404:27`, `-405:27` each carry `token: "phc_…"` (the live **project** token — public by
design, it ships in `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`; same value as §L-2) and a
`distinct_id` UUID. Not a credential leak. But `.swarm/` **is tracked** (273 files) while
`tickets-14-12-26/` is currently untracked, so committing it as-is would put raw PostHog event
payloads — including a per-user `distinct_id` — into git permanently. Strip the `token` and
`distinct_id` lines from the auto-generated ticket bodies before any commit, or add
`.swarm/tickets-*/` to `.gitignore`.

`TICKET: Strip token/distinct_id from auto-filed PostHog ticket bodies before committing .swarm | priority: Low | confidence: high`
Files: `.swarm/tickets-14-12-26/*.md`, `.gitignore`.

### Guard-test gaps

The three GAP findings from 23 Nov (optional-quote env form, no `private[_-]?key` alternative,
unanchored `abcdef`/`1234567890` placeholder alternatives) are unchanged in
`src/lib/security/__tests__/no-hardcoded-secrets.test.ts` — still open, still correct, already
scoped under VGC-350. Not re-filed. (`conflict_risk: true`.)

---

## 3. `npm audit` — 25 advisories, and what actually reaches production

`npm audit --json`, registry reachable, `node_modules` installed.

| severity | count |
|---|---|
| critical | **1** |
| high | **4** |
| moderate | **20** |
| low | 0 |
| info | 0 |
| **total** | **25** |

### Every CRITICAL / HIGH, with the reachability verdict

**CRITICAL — `cross-spawn` 7.0.6** (`GHSA-ghv9-86vm-4v8m` command injection on Windows when
spawning batch files; plus two HIGH siblings `GHSA-m6qr-m48x-3xhh`, `GHSA-w3gc-668g-rf8f`,
CVSS 8.1). **Not reachable in production.** Two things close it independently: (a) all three
advisories are **Windows-only**, and production is Vercel's Linux runtime; (b) no application
code spawns a process — the parents are `eslint`, `execa` and `start-server-and-test/execa`,
all dev. One parent chain *is* flagged prod by the lockfile — `@vercel/oidc` →
`@vercel/cli-exec` → `execa` → `cross-spawn` — but `@vercel/cli-exec` is CLI plumbing that no
route imports, so it is never in a serverless bundle. **Residual: Manraj's Windows PC**, where
`eslint` and `cypress` do spawn through it during `npm run check`. That is a local-tooling
exposure requiring a hostile argument to reach `spawn`, not a production hole. `fixAvailable:
true` and in-range.

**HIGH — `dompurify` 3.4.17** (`GHSA-hrxw-jjj6-2g2j` + `GHSA-qm7q-q8h9-jg8q`,
`SAFE_FOR_TEMPLATES` bypass). **Prod dependency, advisory not reachable.** It ships to the
browser through two parents, `jspdf` and `posthog-js`. Both advisories require
`SAFE_FOR_TEMPLATES: true`. Nothing in `src/` imports or configures DOMPurify at all (grep:
zero hits outside the dependency itself). `jspdf` only pulls it in for `.html()`, which the app
never calls — `OTSSheetModal.tsx:29-30` and `src/lib/utils/export-report.ts:4-6` use vector
text and `addImage` only, and the one documented sanitiser-adjacent surface is html2canvas, a
different package. `posthog-js` uses it for survey rendering; `posthog.init`
(`PostHogProvider.tsx:111-120`) never enables surveys. **Patch anyway** — it is an in-range
bump on a prod, browser-shipped package, so the cost of being wrong about a future caller is
higher than the bump.

**HIGH — `follow-redirects` 1.16.1** (`GHSA-mrwp-f3q8-3g9p`, credentials follow redirects).
**Dev-only.** Chain: `start-server-and-test` → `wait-on` → `axios` → `follow-redirects`.
Lockfile marks the node `dev`. Reaches only `npm run test:e2e`.

**HIGH — `joi` 18.3.0** (`GHSA-4528-x5fx-h6hg`, quadratic-time `string().email({multiple:true})`
DoS, CVSS 7.5). **Dev-only.** Chain: `start-server-and-test` → `wait-on` → `joi`. Needs
attacker-supplied email input; `wait-on` validates its own CLI options.

**HIGH — `systeminformation` 5.33.1** (`GHSA-3f7j-7jwc-fxfj` Windows command injection in
`services()`, CVSS 7.8; plus a path-traversal and a prototype-pollution sibling).
**Dev-only.** Sole parent is `cypress`. Not bundled, not Linux-relevant for the headline
advisory.

### The 20 moderates, grouped

- **OpenTelemetry (8 packages, one root cause: `@opentelemetry/core` `GHSA-8988-4f7v-96qf`,
  unbounded memory in W3C Baggage propagation).** Prod dependencies, **advisory not
  reachable**: `src/instrumentation.ts` wires only `LoggerProvider` +
  `SimpleLogRecordProcessor` + `OTLPLogExporter`. No `TextMapPropagator`, no baggage
  propagator, nothing parsing inbound `baggage` headers. The fix is `isSemVerMajor: true`
  (`sdk-logs` 0.x → 3.1.2), so it is a real upgrade, not a patch — and the reachability
  verdict says it does not need to be tonight.
- **`protobufjs` 7.6.5** (unbounded recursion in `Any.fromObject`; malformed-input decoding).
  Prod, via `@opentelemetry/otlp-transformer`. **Not reachable**: the exporter is configured
  with `"Content-Type": "application/json"` (`instrumentation.ts:29-31`), and the app only
  *exports*, never decodes untrusted protobuf.
- **`cheerio` / `cheerio-select` / `css-select` / `css-what` (4 packages, 3 `css-what`
  advisories).** Prod — `cheerio` is the HTML parser for `/api/import/limitless`
  (`src/lib/import/limitless.ts:1`). **Not reachable**: all three advisories are about
  *selector* input (deeply nested selectors, re-emitted structural delimiters). Every selector
  in `limitless.ts` is a hardcoded literal (`:21,28-32,36,38,44,53-55,61`); no user input ever
  reaches `load()`'s selector argument. Note the "fix" npm offers is `cheerio@0.22.0`, a
  **major downgrade** — do not take it.
- **`typescript-eslint` family + `minimatch` (6 packages).** Dev-only, lint toolchain.

### Verdict on the npm tickets

**VGC-351 / VGC-248 / VGC-221 (advisory re-scoping) are accurate and the accept-and-document
disposition holds for all 25** — with the per-chain reasoning above recorded so the next audit
does not re-litigate it. One carve-out worth doing on its own: the **`dompurify` patch**, as
the only prod, browser-shipped HIGH, even though I could not find a reachable call path.

**VGC-354 is STALE — close it.** It describes "next advisory GHSA-f3mh reaching 6 edge routes,
in-range patch". `next` resolves to **16.4.6** (`node_modules/next/package.json`), the advisory
range was `16.0.0 - 16.4.4`, and **`next` no longer appears in `npm audit` at all** — the seven
moderates the 23 Nov report attributed to it are gone. Two independent reasons the finding is
moot: the version is patched, and the routes it named are no longer Edge (`cc951d2`, "sprite
proxy and Mega og:image run on the Node runtime", and `sprite/route.ts:5` is
`export const runtime = "nodejs"`). Close as fixed by the 16.4.6 bump; no code change.

`TICKET: Patch dompurify (only prod browser-shipped HIGH) and record the 25-advisory reachability table under VGC-351 | priority: Medium | confidence: high`
Files: `package.json` (`conflict_risk: true`), `package-lock.json` (`conflict_risk: true`).

`TICKET: Close VGC-354 — next@16.4.6 is out of the advisory range and the 6 routes are no longer Edge | priority: Low | confidence: high`
Files: none (ticket hygiene). Evidence: `package.json`, `src/app/api/sprite/route.ts:5`.

---

## 4. Webhook signature verification — all three checked

| route | mechanism | raw body? | constant-time? | replay |
|---|---|---|---|---|
| `webhooks/clerk/route.ts:41-47` | `verifyWebhook()` from `@clerk/nextjs/webhooks` (Svix) | yes — delegated, and `svix-id` is captured at `:39` *before* the body is read, specifically so verification still sees it | yes (Svix HMAC) | svix-id dedupe, 5 min, fail-OPEN by design (`:49-61`) |
| `webhooks/linear/route.ts:26-60` | HMAC-SHA256 over `await request.text()` with `LINEAR_WEBHOOK_SIGNING_SECRET` | **yes** | **yes** — length check then `timingSafeEqual` (`:55-58`) | yes — `webhookTimestamp` ±60 s, dropped with a 200 (`:81-86`), with the auto-disable reasoning documented |
| `webhooks/posthog/route.ts:263-275` | **static shared token** in `x-posthog-token` vs `POSTHOG_WEBHOOK_SECRET` | **no — not a signature at all** | yes — length check then `timingSafeEqual` (`:270-273`) | **none** |

Clerk and Linear are correct: raw body, constant-time, fail-closed on a missing secret
(Linear 401 at `:36-38`, Clerk 400 at `:33-36`), and Linear's 200-on-stale is a deliberate,
well-argued choice rather than a weak check.

**PostHog is the deviation and it should be recorded as such, not as a bug.** It is a bearer
token, not an HMAC over the body, so there is no body integrity and no replay protection —
anyone who ever observes one delivery can replay or forge arbitrary payloads indefinitely.
PostHog's Hog destinations do not offer HMAC signing, so a shared header secret is the only
mechanism available; the implementation does the right things within that constraint
(constant-time compare, length check, 401 when the secret is unset, and the body is **not
parsed until after** auth — `:277`). The honest mitigation is scope, not crypto: the handler's
only side effects are creating a Linear issue and posting to Discord, so a forged delivery is
ticket spam, and the dedupe that should bound it is the one broken in H-2.

Two things worth adding to the ticket trail: `personEmail` (`:290`) flows into the Linear
ticket description, so a forged payload can plant arbitrary text — including a chosen email
address — into the tracker; and there is no timestamp/nonce check to add even cheaply, because
PostHog does not send one.

`TICKET: Document that /api/webhooks/posthog authenticates with a static shared token, not a body signature | priority: Low | confidence: high`
Files: `src/app/api/webhooks/posthog/route.ts:255-275` (`conflict_risk: true`).

---

## 5. OWASP review — `src/app/api/**`, 58 handlers

### Re-verified fixed since 23 Nov — do not re-report

- **H-2 fork redaction bypass: FIXED.** `share/[id]/fork/route.ts:85-89` now computes
  `isSelfFork` and routes a non-self fork through `applyPrivateFieldRedaction(sourceData)`,
  spreading the redacted `copyableData`. `grep -c redact` on the file returns 8, up from 0.
  Correctly built, with the reasoning in the comment at `:80-85`.
- **H-1 creator-profile overwrite: FIXED**, with the residual in §H-1 above.
- **SQL injection: still zero surface.** All 58 handlers use `@neondatabase/serverless` tagged
  templates. Targeted searches for `sql.query(`, `sql.unsafe`, non-tagged `${}` in `db.ts`, and
  any `SELECT|INSERT|UPDATE|DELETE` followed by `+ identifier` across `src/` return **nothing**.
- **SSRF closed on the three user-URL routes** — `sprite` (host+path allowlist, per-hop
  re-check, `redirect: "manual"`), `pokepaste` (URL rebuilt against a hardcoded
  `https://pokepast.es` base), `import/limitless` (`normalizeLimitlessUrl`, `redirect: "error"`,
  2 MB cap, second-order `tournamentUrl` re-normalised). None of these three files changed
  since the 23 Nov audit (`git log --since`), so the earlier verification stands. The one
  outbound fetch that is *not* hardened to the same standard is `og-sprite.ts` — §M-2.
- **IDOR:** no exploitable instance. Every id-bearing route carries its ownership predicate in
  the SQL, which is the property that matters; `user/reports/[shareId]:45,62,89,148` and
  `user/collections/[id]`, `changelog/[shareId]`, `comments/*`, `share/[id]/versions/*`,
  `match-log` all confirmed again tonight.
- **XSS:** three `dangerouslySetInnerHTML` sites, all safe. `src/components/seo/JsonLd.tsx:5`
  escapes every `<` to `<` before serialising (and that is the only sink user-controlled
  creator names reach); `src/app/layout.tsx:96` is a static theme-bootstrap script with no
  interpolation; `src/app/changelog/data.ts:303` is a grep artefact (prose containing the
  word), not a sink. Creator socials render as `href={\`https://twitter.com/${handle}\`}` etc.
  (`CreatorProfile.tsx:143,154,253,264`) — path position only, so no scheme injection and no
  host escape via `../`.
- **Open redirects:** the only `NextResponse.redirect` in the codebase is
  `src/proxy.ts:75`, to a hardcoded `CANONICAL_HOST` with the path and query appended. No
  user-controlled destination. `oembed` validates with `SHARE_URL_ID_RE` and returns JSON
  rather than redirecting (`oembed/route.ts:3,16`).
- **Response header hygiene, with a correction:** `next.config.ts:76-108` applies
  `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, HSTS, `Referrer-Policy`,
  `Permissions-Policy`, `object-src 'none'`, `base-uri 'self'` and a full CSP to `source:
  "/(.*)"`. I verified in the built `.next/routes-manifest.json` that this rule compiles to
  `^(?:/(.*))(?:/)?$` — which **does** match `/api/*`, route handlers included. See §6 for why
  that matters to VGC-397.
- **Privileged endpoints:** `cron/*` ×4, `cleanup`, `keep-alive` via `isCronAuthorized`;
  `setup`, `migrate`, `bot` via `verifyBearer` (`bot/route.ts:1`). All timing-safe and
  fail-closed.
- **Rate limits:** `apiGuard` on 44 of 58. Of the 14 without it, 13 are the secret-gated
  cron/webhook/privileged set; the 14th, `feedback`, is Clerk-authenticated and calls
  `isRateLimitedAsync(\`feedback:${userId}\`, 3, 60_000)` directly (`:82-89`) — a per-user limit,
  which is stricter than the per-IP one `apiGuard` would apply. Defensible.
- **Input validation:** `readJsonBody` on 18 handlers. Three routes use raw `request.json()`:
  `share/[id]/collaborators` (`:95`, `:207`) and `user/collaborations` (`:72`). All three pair
  it with `.catch(() => null)` + a zod `safeParse`, so malformed JSON still yields 400 — the
  behaviour is right, the shared helper is just not used. §6.

### Still-open low-severity items, carried over unchanged, not re-filed

`match-log` POST takes an unvalidated `shareId` (self-only pollution);
`/api/sprite` is exempt from `src/proxy.ts:27-29`;
Discord interaction timestamps are verified but not checked for freshness
(`discord/route.ts:80-93`);
`getClientIp`'s fingerprint fallback is attacker-rotatable but unreachable on Vercel;
anonymous comments accept an arbitrary `displayName` (escaped, so impersonation not XSS);
view counts are inflatable via a client-supplied `sessionId`;
`user/export` has no rate limit.
All seven were accurately described on 23 Nov and none has regressed.

---

## 6. The three named tickets — accuracy verdicts

### VGC-397 (sprite content-type / nosniff) — **accurate as filed, already being fixed, and over-rated**

Both halves were true of the committed code: `sprite/route.ts:134` defaulted a missing
content-type to `image/png`, and echoed upstream's header text back at `:147`.

Two corrections:

1. **"sets no `nosniff`" is true of the handler but not of the response.** `next.config.ts:83-86`
   applies `X-Content-Type-Options: nosniff` to `/(.*)`, and the built
   `.next/routes-manifest.json` confirms that rule's regex matches `/api/sprite`. So the
   browser was already being held to the declared type, and the "stored-XSS shape" in the
   ticket body did not have its second half. The real pre-fix defect is narrower: **bytes
   served from our origin under a type nobody declared.** Low, not Medium.
2. **It is being fixed right now.** The working tree (uncommitted, not mine — I am read-only)
   already carries exactly the fix the ticket asks for: `normaliseContentType()` returning the
   app's own constant instead of upstream's string, a 502 when the header is absent, and an
   explicit `X-Content-Type-Options: nosniff` on the response. That is the correct shape, and
   the explicit header is right as belt-and-braces even though the global rule covers it.

`conflict_risk: true` on `src/app/api/sprite/route.ts` — on the changed-files list **and**
under active edit in this working tree.

### VGC-379 (hand-rolled checks + missing `ShareIdSchema`) — **accurate on item 2, mis-scoped on item 1**

**Item 2 — confirmed, all three sites.** `changelog/[shareId]/route.ts:18` and
`team-graphic/route.tsx` take their id straight from params, and
`share/[id]/collaborators/route.ts` never validates `shareId` in any of its four handlers
(`:35`, `:82`, `:164`, `:195`). `ShareIdSchema` / `STRICT_SHARE_ID_RE` already exist in
`src/lib/api/ids.ts:23,32`. Worth noting none of these is an IDOR — each carries its ownership
predicate in SQL — so this is hygiene plus cache-key discipline, which is how the ticket
already frames it.

**Item 1 — re-scope.** The ticket says `user/collaborations/route.ts:72` is "another
hand-rolled access check that should go through the shared helpers". Two things are off:
`:72` is `await request.json()`, not an access check (the check is at `:85-88`), and that
check **cannot** use `hasEditorAccess` or `isAcceptedCollaborator` — it deliberately matches
`COALESCE(status,'accepted') = 'pending'`, the invite-acceptance case, which neither helper
expresses (both require `'accepted'`). Routing it through them would *break* the endpoint.
Re-scope item 1 to: switch `:72` to `readJsonBody`, and if the pending-invite lookup is wanted
in the shared module, add a third helper rather than reusing the wrong one.

Separately, and belonging in the same ticket: `share/[id]/collaborators/route.ts:45-51` is a
genuine hand-rolled copy of `hasEditorAccess` — a `UNION` of the owner and accepted-collaborator
legs. I checked it against the helper and it is currently **semantically equivalent**, including
`deleted_at IS NULL` on the owner leg. It is the same copy whose *earlier* version had lost
that condition (the bug #99 fixed), which is the argument for deleting the copy rather than
re-auditing it every month. Lines `:95` and `:207` in the same file should move to
`readJsonBody` at the same time.

`TICKET: (VGC-379) re-scope item 1 — it is readJsonBody, not an access check; the real copy is collaborators:45-51 | priority: Medium | confidence: high`
Files: `src/app/api/user/collaborations/route.ts:72,85-88` (`conflict_risk: true`),
`src/app/api/share/[id]/collaborators/route.ts:35,45-51,82,95,164,195,207` (`conflict_risk: true`),
`src/app/api/changelog/[shareId]/route.ts:18` (`conflict_risk: true`),
`src/app/api/team-graphic/route.tsx` (`conflict_risk: true`).

### VGC-390 (rage-click dedupe fails open) — **accurate, line for line**

`cache.ts:83`, `webhooks/posthog/route.ts:306-314` (claim) and `:407` (release-after-timeout),
the module-level `Map` at `:203`, and the test-mock explanation at `__tests__/route.test.ts:9`
all check out exactly as written. The one thing to add is the Clerk caller constraint — §H-2.
Its "confirm the Promote actually happened and Production Upstash vars are set" caveat remains
the right first step and is not something I can check from here.

### VGC-351 / VGC-248 / VGC-221 — accurate; see §3.
### VGC-354 — stale; close it. See §3.

---

## 7. Disposition summary, most exploitable first

| # | finding | priority | files | conflict_risk |
|---|---|---|---|---|
| H-1 | verified-creator takeover via name casing (VGC-253 residual) | High | `user/profile/route.ts`, `creator/[name]/route.ts`, `db.ts` | partly |
| H-2 | fail-open dedupe helper (VGC-390) | High | `lib/cache.ts`, `webhooks/posthog`, `webhooks/clerk` | partly |
| M-1 | user email in logs | Medium | `webhooks/clerk/route.ts:100`, `lib/email.ts:67` | no |
| — | VGC-379 re-scope + the three `ShareIdSchema` sites | Medium | 4 route files | yes |
| — | `dompurify` patch + record the reachability table | Medium | `package.json` | yes |
| M-2 | `og-sprite` follows redirects | Low | `lib/sharing/og-sprite.ts:65` | yes |
| M-3 | rate-limit 500s on an Upstash error | Low | `lib/rate-limit.ts:72-77` | yes |
| L-1 | unreachable CSRF block (carry-over) | Low | `proxy.ts:97-119` | yes |
| — | strip `token`/`distinct_id` from ticket drafts | Low | `.swarm/tickets-14-12-26/*`, `.gitignore` | no |
| — | document PostHog's static-token auth | Low | `webhooks/posthog/route.ts:255-275` | yes |
| — | close VGC-354 | Low | none | n/a |

Nothing here is a P0, and nothing needs to be shipped tonight.
