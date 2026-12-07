# C4 — Security Audit, 7 Dec 2026

Read-only defensive review of the owner's own repo. No file edits outside this report, no commits,
no external sends, no testing against the live site.

- Commit under audit: see `git rev-parse HEAD` at run time (branch per `.swarm/branch-name`)
- `next` installed: **16.4.6** (`package.json` pins `^16.4.6`)
- `npm audit` run at 01:1x UTC; raw JSON deleted after analysis as instructed

## Headline

| | |
|---|---|
| **P0 (committed secrets)** | **NONE.** Tracked tree, `.env.example`, `scripts/`, `.github/`, and all untracked/ignored files are clean. |
| **VGC-354 (P1, "patch next past GHSA-f3mh")** | **STALE — close it.** `next@16.4.6` is installed and `npm audit` reports **zero** advisories against `next` or any Next.js package. No GHSA beginning `f3mh` appears anywhere in the audit output. |
| **VGC-351 (P3, "23 advisories, none prod-reachable")** | **Count is wrong, conclusion is right (with one nuance).** Today: **20 npm vulnerability entries / 13 distinct advisories**, not 23. None are exploitable in the production runtime. Two sit inside *prod* dependency trees (`@opentelemetry/*`, `dompurify`) rather than dev-only tooling, so "none prod-reachable" should be restated as "no vulnerable code path is exercised in production" — see §1.3. |
| **VGC-379 (three routes)** | Identified — see §4.6. |

---

## 1. `npm audit` — severity summary and per-advisory reachability

```
info 0 | low 0 | moderate 15 | high 4 | critical 1 | total 20
dependencies: prod 204, dev 622, optional 128, total 872
```

npm's `total: 20` counts *package entries*; several entries are the same underlying advisory
propagated up a dependency chain. There are **13 distinct GHSAs** across **8 distinct root
packages**. Reachability per root package below.

### 1.1 Dev-only — noise, no production exposure (11 of 13 advisories)

| Advisory | Sev | Package (installed) | Path | Why it is dev-only |
|---|---|---|---|---|
| GHSA-ghv9-86vm-4v8m | **critical** | `cross-spawn@7.0.6` | `eslint@9.39.3` → `cross-spawn`; `cypress@15.18.0` → `execa@4.1.0`; `start-server-and-test@2.1.5` → `execa@5.1.1` | Command injection **on Windows only**, when spawning a batch file. Reached only by lint/test tooling on the dev machine; args are file paths from the repo, not attacker input. Not in any route or component. |
| GHSA-m6qr-m48x-3xhh | high | `cross-spawn@7.0.6` | same | Argument injection, **Windows only**. Same reasoning. |
| GHSA-w3gc-668g-rf8f | high (CVSS 8.1) | `cross-spawn@7.0.6` | same | Command injection, **Windows only**. Same reasoning. See §1.3 for the one prod tree that also contains this package. |
| GHSA-mrwp-f3q8-3g9p | high | `follow-redirects@1.16.1` | `start-server-and-test` → `wait-on@9.0.4` → `axios@1.20.0` → `follow-redirects` | `start-server-and-test` is a devDependency used only by `npm run test:e2e`. Never bundled, never imported by `src/`. |
| GHSA-4528-x5fx-h6hg | high (CVSS 7.5) | `joi@18.3.0` | `start-server-and-test` → `wait-on@9.0.4` → `joi` | Quadratic-time `string().email({ multiple: true })` ReDoS. `joi` is not a prod dep and we never call it; `wait-on` validates its own CLI options. |
| GHSA-3f7j-7jwc-fxfj | high (CVSS 7.8) | `systeminformation@5.33.1` | `cypress@15.18.0` → `systeminformation` | Windows command injection in `services()`. Cypress-only; in this container Cypress's binary is not even installed (`CYPRESS_INSTALL_BINARY=0`). |
| GHSA-7648-jmwf-vw7j | moderate | `systeminformation@5.33.1` | same | Prototype pollution in `networkStats()`. Cypress-only. |
| GHSA-4vjg-vx72-qq4g | low | `systeminformation@5.33.1` | same | Path traversal in Linux `networkStats()`. Cypress-only. |
| GHSA-g3hv-75wg-m249 | moderate | `minimatch@10.2.4` | `eslint-config-next@16.4.6` → `typescript-eslint@8.56.1` → `@typescript-eslint/typescript-estree` → `minimatch` | Glob-amplification DoS in the **lint** glob matcher. (`eslint@9.39.3`'s own `minimatch@3.1.5` is outside the vulnerable range.) |
| GHSA-c859-jr93-m5j4 | moderate | `minimatch@10.2.4` | same | `minimatch.escape()` output mismatch. Lint-only. |
| *(rollup entries)* | moderate | `@typescript-eslint/{eslint-plugin,parser,type-utils,typescript-estree,utils}`, `typescript-eslint` — 6 of the 15 moderate entries | `eslint-config-next` | These six entries carry **no advisory of their own**; they are the `minimatch` advisories propagated up `via`. Fixing `minimatch` clears all six. |

### 1.2 Prod dependency tree, vulnerable path **not exercised** (1 advisory, 8 npm entries)

**GHSA-8988-4f7v-96qf — moderate (CVSS 5.3) — `@opentelemetry/core@2.6.1`: unbounded memory allocation in W3C Baggage propagation.**

- Prod deps: `@opentelemetry/exporter-logs-otlp-http@0.214.0`, `@opentelemetry/sdk-logs@0.214.0`,
  `@opentelemetry/resources@2.6.1`, `@opentelemetry/api-logs`. Eight of the fifteen moderate
  entries are this one advisory propagated through `otlp-exporter-base`, `otlp-transformer`,
  `sdk-metrics`, `sdk-trace-base`.
- Used by `src/instrumentation.ts:1-4,23-36` (LoggerProvider + OTLP log exporter to PostHog) and
  `src/app/api/views/[shareId]/route.ts:5,64-70` (`SeverityNumber`, `getLogger().emit`).
- **Not reachable.** The vulnerable code is the W3C `baggage` header propagator. This repo registers
  **logs only** — no `TracerProvider`, no propagator, no `propagation.setGlobalPropagator`. A
  repo-wide grep for `propagat|baggage` returns zero hits in `src/` outside unrelated prose. No
  inbound header is ever parsed as baggage, so there is no input that can drive the allocation.
- Fix is `isSemVerMajor: true` (`exporter-logs-otlp-http@0.302.0`, `sdk-logs@3.1.2`). **Do not take
  it for this advisory alone** — it is a breaking bump of a working logs pipeline for an
  unreachable path. Schedule it as planned maintenance.

### 1.3 Prod dependency tree, vulnerable path **not attacker-reachable** (2 advisories, 1 npm entry)

**GHSA-hrxw-jjj6-2g2j (high) and GHSA-qm7q-q8h9-jg8q (moderate, CVSS 6.1) — `dompurify@3.4.17`: `SAFE_FOR_TEMPLATES` bypass.**

Two prod importers, neither reaching the flaw:

1. **`jspdf@4.2.1`** (prod; `src/lib/utils/export-report.ts`, `src/components/ui/OTSSheetModal.tsx`).
   `grep` over `node_modules/jspdf/dist/*.js` finds **no** `SAFE_FOR_TEMPLATES` usage, and our code
   never calls `pdf.html()` — only `new jsPDF(...)`, `addImage(dataUrl, "PNG", …)` and text APIs
   (`export-report.ts:117`, `OTSSheetModal.tsx:29-30`). The HTML-sanitising path is never entered.
2. **`posthog-js@1.392.0`** (prod; `src/components/providers/PostHogProvider.tsx:111`).
   `SAFE_FOR_TEMPLATES` appears **only** in `dist/product-tours.js` and
   `dist/product-tours-preview.js` — lazy-loaded chunks for the Product Tours / surveys feature.
   Even if PostHog serves a tour, the template expression would have to be authored inside the
   PostHog project, i.e. the attacker already needs PostHog admin access. Not a path an end user
   can drive.

`fixAvailable: true` and non-major, so this one **is** worth taking on the next dependency pass:
it is the only advisory in the set that touches a prod tree with a non-breaking fix.

**`cross-spawn` also appears in one prod tree**, which earlier audits have missed:
`@vercel/blob@2.8.2` → `@vercel/oidc@3.8.10` → `@vercel/cli-exec@1.0.1` → `execa@5.1.1` →
`cross-spawn@7.0.6`, and `@vercel/blob` *is* used in production
(`src/lib/sharing/og-image.ts:1` imports `put`/`del`). It is still **not exploitable in
production**: all three cross-spawn advisories are explicitly Windows-only, the Vercel runtime is
Linux, the `cli-exec` child-process path only fires as a local OIDC token-refresh fallback (in
production Vercel injects `BLOB_READ_WRITE_TOKEN`), and the spawned command/args are fixed, not
attacker-controlled. It does mean the critical advisory is live on the Windows dev machine, where
`node_modules/.bin` scripts run — still low risk, since nothing passes untrusted strings to a
spawn.

### 1.4 Recommended action

| Action | Rationale |
|---|---|
| **Close VGC-354.** | `next@16.4.6` has no advisories. Nothing to patch. |
| **Re-scope VGC-351 to "20 entries / 13 advisories; none exploitable in production".** | The ticket's conclusion holds; only its count and its blanket "not prod" wording need correcting. Cite §1.2 and §1.3. |
| One non-major bump: `dompurify` ≥ 3.5.0 (via `jspdf` / `posthog-js` transitive resolution or an `overrides` entry). | Only prod-tree advisory with a safe fix. |
| Defer the `@opentelemetry/*` major bump to planned maintenance. | Breaking change for an unreachable advisory. |
| Leave `cross-spawn` / `minimatch` / `joi` / `follow-redirects` / `systeminformation` to their upstream tooling releases. | Dev-only. `npm audit fix` resolves most without a major; not worth a dedicated push. |

---

## 2. Hardcoded-secret scan

### 2.1 Result: clean — no P0

Scanned **every tracked file** (`git ls-files`), plus `.env.example`, `scripts/`,
`.github/workflows/`, and all untracked/ignored files (`git status --porcelain --ignored`, which
returns only `next-env.d.ts` — there is no `.env.local` and no `.claude/` in this container, as
expected for the swarm box).

Patterns searched: `lin_api_`, `sk_live_`/`sk_test_`, `pk_live_`/`pk_test_`, `whsec_`, `phc_`,
`postgres://`/`postgresql://` with credentials, `https://discord.com/api/webhooks/<digits>`,
`AKIA…`/`ASIA…`, `-----BEGIN … PRIVATE KEY-----`, `ghp_`/`gho_`/`ghu_`/`ghs_`/`ghr_`/`github_pat_`,
`xox[baprs]-`, `AIza…`, plus a high-entropy sweep for 40+ character mixed-class literals.

Every hit is a placeholder or a documented non-secret:

| file:line | first 4 chars | Verdict |
|---|---|---|
| `.env.example:10` | `post` | `postgresql://user:password@host/database?sslmode=require` — documentation placeholder. |
| `.env.example:34` | `phc_` | `phc_xxxx…` — and `phc_` project tokens are public by design (`NEXT_PUBLIC_*`). |
| `.env.example` (Discord lines) | `http` | Both webhooks are `https://discord.com/api/webhooks/xxxx/xxxx`. `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` are **empty**. |
| `src/app/api/discord/route.ts:6` | `44b2` | Discord's Ed25519 **public** interaction-verification key. Published by Discord, intentionally in source, and `.env.example` documents the choice. Not a credential. |
| `src/app/api/webhooks/clerk/__tests__/route.test.ts:36` | `whse` | `whsec_test_not_a_real_one` — test fixture. |
| `src/app/api/webhooks/posthog/__tests__/route.test.ts:257` | `sk_l` | `sk_live_NESTED_SECRET_123` — test fixture for redaction logic. |
| `src/lib/api/__tests__/search-vector.test.ts:6` | `post` | `postgresql://user:pass@example.invalid/db` — test fixture. |
| `scripts/generate-move-names.mjs:4` | `e215` | A pinned git commit SHA for the upstream data source. |
| `src/app/api/quick-share/[id]/claim/route.ts:29` | `ABCD` | The base-62 alphabet constant. |
| `.swarm/*.md`, `src/lib/security/__tests__/no-hardcoded-secrets.test.ts` | — | Prior audit prose and the scanner's own regexes/synthetic fixtures. Verified synthetic. |

`.gitignore:34-35` covers `.env*` with `!.env.example`; `:45` ignores `.claude/`; `:51` adds
`.env*.local`. `.github/workflows/ci.yml` contains **no** `secrets.` reference at all — CI runs
`typecheck`/`lint`/`test` with no credentials, so there is nothing to leak in log output.

### 2.2 `no-hardcoded-secrets.test.ts` — what it covers, and the gaps

The test (`src/lib/security/__tests__/no-hardcoded-secrets.test.ts`) is **genuinely good**: it
scans the whole tracked tree in one pass, reports `file:line` only (never the value — correct, the
output lands in public CI logs), and carries self-tests so a broken regex cannot make it silently
green. It currently **passes** (14/14, ~0.4 s). Its rules: `discord-webhook-url`, `linear-api-key`,
`clerk-secret-key`, `aws-access-key-id`, `github-token`, `vapid-private-key`, `jwt-literal`,
`postgres-connection-string`, `hardcoded-credential-literal` (generic, entropy-gated).

I re-implemented its `RULES` + `PLACEHOLDER` + `looksHighEntropy` verbatim in a scratch harness and
fed it synthetic credentials. Controls behaved as the test asserts (`const authToken = "<40 chars>"`
→ caught; `CRON_SECRET=<40 chars>` → caught; `api_key: "<40 chars>"` YAML → caught), so the harness
is faithful. **These shapes are MISSED:**

| # | Gap | Example (synthetic) | Why it matters here |
|---|---|---|---|
| **GAP-4** | **Env-var-fallback literal.** The generic rule requires the value to sit immediately after `=`/`:`. A secret used as a *fallback* is invisible. | `const resendKey = process.env.RESEND_API_KEY \|\| "re_<40ch>";` | **This is the exact shape of the original incident** (a live Discord webhook hardcoded *as a fallback* in the feedback route, 5da513a). It was only caught because `discord-webhook-url` is a prefix rule. For Resend, Upstash, Clerk-publishable, Vercel Blob or any unprefixed secret, the identical mistake would pass today. Highest-value gap to close. |
| **GAP-5** | **PEM private-key block.** No rule matches `-----BEGIN … PRIVATE KEY-----`; the test's own comment notes the generic rule cannot match it ("because of the space") but no dedicated rule was added. | `-----BEGIN RSA PRIVATE KEY-----\nMIIEow…` | A committed `.pem`/`.key` file, or an inlined key in a script, is completely invisible. One-line fix: add `{ name: "pem-private-key", pattern: /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/g }`. |
| **GAP-6** | **JSON-style quoted keys.** `"apiKey": "…"` — the `"` between the identifier and the `:` breaks the generic rule. | `{"apiKey": "<40ch>"}`, `"authorization": "Bearer <40ch>"` | Any `.json` config/fixture, a pasted `vercel.json` env block, a captured HTTP request, or a committed MCP/agent config. Fix: allow an optional quote before `[:=]`. |
| **GAP-7** | **Vendor prefixes with no rule.** `whsec_` (Clerk/Stripe webhook secrets — in `.env.example`!), `re_` (Resend — in `.env.example`!), `vercel_blob_rw_` (`@vercel/blob` is a prod dep), `rediss://default:<pw>@…` (Upstash — in `.env.example`!), `ASIA…` (AWS temp), `xox[baprs]-`, `sk-ant-`/`sk-`, `AIza…`, `npm_`, `glpat-`, `mongodb+srv://…`. | `const v = "whsec_<40ch>";` | Four of these name secrets this project actually uses. The generic rule only saves you if the literal is assigned to a secret-*named* identifier; a bare string, an array element or a function argument is missed. Cheap to add as prefix rules. |

Two accepted limitations, correctly documented in the file and **not** gaps: it scans the working
tree not history (a historical leak needs rotation, not a red test), and it skips binary
extensions.

---

## 3. SQL injection

**Clean.** Every query in `src/app/api/**` and `src/lib/**` is a Neon tagged template, which
parameterises interpolations. Specifically verified:

- Zero occurrences of `sql.unsafe(`, `sql.query(`, or `.unsafe(` anywhere in `src/`.
- Zero string-concatenated SQL (`"… WHERE " + x`) — grep for concatenation adjacent to
  `SELECT`/`FROM`/`WHERE`/`ORDER`/`AND` returns nothing.
- No dynamic identifiers: every `ORDER BY` is a literal column; every `LIMIT`/`OFFSET`
  interpolation binds a number (`src/app/api/user/export/route.ts:51-101`,
  `user/notifications/route.ts:45`, `cleanup/route.ts:44,64,83`, `migrate/route.ts:45`,
  `champions/meta/route.ts:123`, `cron/weekly-digest/route.ts:255`).
- `src/app/api/explore/route.ts` composes `sql\`\`` fragments with `reduce` (lines 99-122) — these
  are Neon query fragments, not strings, so parameters stay bound. `ILIKE ${"%" + sp + "%"}` binds
  the pattern.
- Full-text search is safe twice over: `tsQuery` (`explore/route.ts:84-85`) is built by
  `q.split(/[^\w]+/)`, which strips every `tsquery` operator before `:*` is appended and the terms
  are joined with ` & `, so `to_tsquery('english', ${tsQuery})` can neither inject nor raise a
  parse error.

---

## 4. OWASP review of `src/app/api/**` (59 route files)

### 4.1 What is done well

- **No `middleware.ts` exists** — auth is per-route via Clerk `auth()`. That is a design risk
  (a new route that forgets `auth()` is silently public) but every current route is accounted for.
- **Privileged endpoints all fail closed with timing-safe bearer compares** via
  `src/lib/auth/verify-bearer.ts` (`crypto.timingSafeEqual`): `setup` (MIGRATE_SECRET → CRON_SECRET
  fallback, 401 when neither is set), `migrate` (MIGRATE_SECRET, body-passed secret removed),
  `cleanup` (CRON_SECRET for the cron path, separate CLEANUP_SECRET for the manual path),
  `keep-alive`, `bot` (CRON_SECRET), and all four `cron/*` routes.
- **Webhook signature verification is correct on all three webhooks**: Clerk via
  `verifyWebhook()` + svix-id replay dedup in Redis with release-on-failure
  (`webhooks/clerk/route.ts:31-99`); Linear via HMAC-SHA256 over the raw body with a length check
  before `timingSafeEqual` and 401 when the secret is unset (`webhooks/linear/route.ts:34-56`);
  PostHog via length-checked `timingSafeEqual` on `x-posthog-token`, 401 when unset
  (`webhooks/posthog/route.ts:261-275`). Discord interactions verify the Ed25519 signature with
  `tweetnacl` before any work, then apply an admin user/role allowlist to mutating commands
  (`discord/route.ts:70-80`, `:42-43`).
- **Rate limiting is near-universal**: 48 of 59 routes call `apiGuard(…, { rateLimit })`. The
  11 that do not are exactly the secret-bearer-protected ones (crons, setup, migrate, cleanup,
  keep-alive, bot) plus the three signature-verified webhooks — appropriate, since a bearer/HMAC
  check is a stronger gate than an IP bucket.
- **`getClientIp` is not spoofable** (`src/lib/security/input-validation.ts:75-88`): it prefers the
  platform-set `x-vercel-forwarded-for`/`x-real-ip`, then takes the **right-most**
  `x-forwarded-for` entry (the one appended by the nearest trusted proxy), then degrades to a
  header fingerprint rather than collapsing every caller into one bucket.
- **`apiGuard`'s body cap is enforced on real bytes**, not on the attacker-controlled
  `content-length` header, and the consumed body is re-attached so handlers still read it
  (`api-guard.ts:52-141`).
- **Security headers are strong** (`next.config.ts:80-150`): HSTS `max-age=63072000; includeSubDomains; preload`,
  `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and a real
  CSP with `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`,
  `upgrade-insecure-requests`, and `'unsafe-eval'` scoped to development only.

### 4.2 SSRF — the three external-fetch routes

**`src/app/api/sprite/route.ts` — exemplary.** `ALLOWED_HOSTS = {play.pokemonshowdown.com}`,
`https:` only, empty port, path must start `/sprites/`, encoded separators (`%2f`/`%5c`) rejected
(`:16-22`). Crucially it follows redirects **by hand** (`redirect: "manual"`, max 3 hops) and
re-runs `rejectTarget` on **every** hop (`:99-127`) — the correct fix for the classic
"allowlist checked once, redirect escapes it" bug. Plus a 3 s abort, a 5 MB streaming cap that
cancels the reader mid-flight (`readCapped`, `:24-48`), and a content-type allowlist of
`image/png|gif|webp` that deliberately excludes `image/svg+xml` because the bytes are re-served
from our own origin (`:11-13`, `:133-137`). No findings.

**`src/app/api/import/limitless/route.ts` — safe, including the second hop.** The query URL goes
through `normalizeLimitlessUrl` (`src/lib/import/limitless.ts:10-13`: `https:` only, hostname
exactly `limitlessvgc.com`, no port, no userinfo, path must match a fixed pattern) and
`fetchPage` uses `redirect: "error"` with an 8 s abort and a 2 MB streaming cap
(`route.ts:5-24`). The second fetch at `route.ts:37` uses `selected.tournamentUrl`, which is
**parsed out of the fetched HTML** — a textbook second-order SSRF — but `limitless.ts:42` passes
it back through `normalizeLimitlessUrl(url, "tournament")` before it is stored, so the allowlist
holds. No finding.

**`src/app/api/pokepaste/route.ts` — safe, one hardening nit (Low).** GET validates the hostname
as exactly `pokepast.es`/`www.pokepast.es` (`:14-24`) and then **rebuilds** the URL from the
pathname against a literal `https://pokepast.es` base (`:51-56`), so even a crafted input cannot
retarget the host. The nit: the two GETs use `fetchWithTimeout` with fetch's default
`redirect: "follow"` (`src/lib/fetch-with-timeout.ts:27`), so a `302` from pokepast.es to an
internal address would be followed. Requires pokepast.es itself to be hostile or compromised, and
the response is only parsed for text/`<h1>`, so impact is low. Matching the POST handler's
`redirect: "manual"` (`:154`) would close it.

### 4.3 Authz / IDOR

No IDOR found. Two correct patterns are in use:

1. **The helper** — `src/lib/collaboration-access.ts`: `collaborationAccess(id)` (id regex → auth →
   editor check → 400/401/403), `hasEditorAccess`, `isAcceptedCollaborator`. Used by
   `collaboration/[id]`, `sync/[id]`, `share/[id]`, `share/[id]/versions`,
   `share/[id]/versions/[version]`, `changelog/[shareId]` (`:28-30`),
   `comments/[shareId]/[commentId]`, `team-graphic` (`:83`).
2. **Ownership folded into the predicate** — e.g.
   `WHERE id = ${id} AND user_id = ${userId}` / `AND owner_id = ${userId}`. Also safe: a
   mismatched id returns 0 rows → 404.

`team-graphic/route.tsx:50-83` deserves a note for getting an easy mistake right: unauthorised
callers receive **404, never 403**, so the endpoint cannot be used to confirm that a share id
exists.

`quick-share/[id]/claim/route.ts` is well built: `validQuickId` on the path id (`:14`), a
browser-bound owner token (`quickOwnerToken`/`ownsQuickShare`, `:15-21`), and the
claim-plus-insert is a **single atomic CTE** (`:34-40`) so concurrent claims cannot double-create.

### 4.4 Input validation

Zod is used in 30+ routes. `src/lib/api/json-body.ts` (`readJsonBody`) turns malformed JSON into a
400 rather than a 500 and is used by the newer routes. Two routes still hand-roll
`await request.json().catch(() => null)` before `safeParse`
(`share/[id]/collaborators/route.ts:95,207`, `user/collaborations/route.ts:72`) — functionally
equivalent, but inconsistent with the shared helper named in CLAUDE.md.

### 4.5 Lower-severity findings

| ID | Sev | Finding |
|---|---|---|
| **C4-1** | Low | `src/app/api/user/notifications/route.ts:36-37`: `limit` is clamped with `Math.min(…, 100)` but `offset` is a bare `Number(url.searchParams.get("offset") ?? 0)` — unclamped. A negative or `NaN` offset reaches Postgres and raises, turning a bad query string into a 500 instead of a 400. Clamp with `Math.max(0, …)` and an `isFinite` guard. |
| **C4-2** | Low | 23 routes with a POST/PUT/PATCH handler pass no `maxBodySize` to `apiGuard`; only 6 do (`collaboration/[id]`, `quick-share`, `share`, `user/drafts`, `user/preferences`, `user/push`). Vercel's platform limit still applies, so this is defence-in-depth, not a hole — but `feedback`, `match-log`, `comments/[shareId]` and `user/profile` all accept free-text and would benefit. |
| **C4-3** | Low | `apiGuard`'s `requireContentType` defaults to `false`, so most JSON POST routes accept any `Content-Type`. Combined with Clerk's cookie auth this slightly widens the simple-request CSRF surface; `SameSite` cookies and `frame-ancestors 'none'` are the actual mitigations today. |
| **C4-4** | Low | Production CSP keeps `script-src 'unsafe-inline'` (`next.config.ts:5`). Needed by Next's inline hydration bootstrap; a nonce-based CSP via middleware would be the strict fix. Likely already a known ticket — noting it for completeness, not proposing it tonight. |
| **C4-5** | Info | `src/app/api/pokepaste/route.ts:82-83` decodes HTML entities with `String.fromCharCode(Number(code))` on untrusted upstream HTML. Only used to populate a `title` string that is rendered by React (auto-escaped), so no XSS — but `fromCharCode` mishandles astral code points; `String.fromCodePoint` is the correct call. |

### 4.6 **VGC-379 — the three routes** (another agent implements this tonight)

The ticket is "Remaining hand-rolled access checks and missing `ShareIdSchema` validation in three
routes". Cross-referencing every route against `src/lib/api/ids.ts` importers and
`src/lib/collaboration-access.ts` importers, these three are the match:

#### 1. `src/app/api/share/[id]/collaborators/route.ts` — the clearest case

- **Hand-rolled access checks.** `getOwnerId()` at **`:24-28`** (a bespoke
  `SELECT owner_id FROM shares WHERE id = … AND deleted_at IS NULL`) is called at **`:90`**
  (POST), **`:172`** (PATCH) and **`:202`** (DELETE). GET additionally hand-rolls the full
  editor check as a `UNION` at **`:45-54`** — a line-for-line duplicate of `hasEditorAccess`
  (`collaboration-access.ts:13-18`).
- **Missing id validation.** `const { id: shareId } = await params` at **`:35`, `:82`, `:164`,
  `:195`** is never passed through `ShareIdSchema`/`STRICT_SHARE_ID_RE`. The file imports only
  `generateEditToken` from `@/lib/api/ids`, **`:7`**.
- Note for the implementer: GET must keep owner-**or**-accepted-collaborator semantics
  (`hasEditorAccess`), while POST/PATCH/DELETE must stay **owner-only** — `collaborationAccess()`
  would wrongly grant collaborators the ability to add/remove collaborators and rotate
  `edit_token`. Use `ShareIdSchema` + `hasEditorAccess` for GET, and `ShareIdSchema` + the owner
  comparison for the mutating handlers.

#### 2. `src/app/api/user/reports/[shareId]/route.ts`

- **Hand-rolled access checks.** Ownership is folded into each statement rather than going through
  a helper: **`:45`**, **`:62`**, **`:89`**, **`:148`** (`AND owner_id = ${userId}`), plus a direct
  `DELETE FROM collaborators` at **`:163`**.
- **Missing id validation.** `const { shareId } = await params` at **`:31`** is used unvalidated;
  the file imports nothing from `@/lib/api/ids` (its only zod schema is the `UpdateBody` at
  **`:11-15`**).
- This one is **not** an IDOR — the predicate scoping is sound — so the change is validation plus
  consolidation, not a security fix.

#### 3. `src/app/api/user/collaborations/route.ts`

- **Hand-rolled access check.** The pending-invite verification at **`:84-88`**
  (`SELECT 1 FROM collaborators WHERE share_id = … AND user_id = … AND COALESCE(status,'accepted') = 'pending'`)
  is the one shape `collaboration-access.ts` does not yet cover — it is the inverse of
  `isAcceptedCollaborator` (`:25-29`).
- **Weak id validation.** `shareId` is validated only as `z.string().min(1).max(50)` at **`:10`**,
  not against `ShareIdSchema`/`STRICT_SHARE_ID_RE`. A 50-character id reaches the database.
- Also reads `await request.json().catch(() => null)` at **`:72`** instead of `readJsonBody`.

**Runners-up, if the implementing agent finds a different triple in the ticket body:**
`src/app/api/user/collections/[id]/route.ts` (no id validation at all — **`:18`** — though
ownership is correctly scoped at **`:22`**; note collection ids are 10 chars, so it needs a
`CollectionIdSchema`, which `ids.ts` does not yet export) and
`src/app/api/team-graphic/route.tsx` (**`:41`** — uses `isAcceptedCollaborator` correctly, but the
`id` query param is never shape-validated).

---

## 5. Swarm conflict risk

`.swarm/main-changed-files.md` lists 36 files changed on main in the last 7 days. This audit is
read-only, so it introduces no conflicts. Overlaps worth flagging to the swarm lead:

| Overlap | Note |
|---|---|
| `src/lib/security/__tests__/no-hardcoded-secrets.test.ts` | **On the changed-main list** and it is the file §2.2's four gaps (GAP-4…GAP-7) would amend. Whoever implements them must rebase on the current main version — the file already carries GAP-1/2/3 fixes from the 23 Nov audit, and the gap numbering above continues that sequence deliberately. |
| `package.json` | **On the changed-main list.** Any `dompurify` bump from §1.4 touches `dependencies`/`overrides`; coordinate with whatever changed `package.json` this week to avoid a merge conflict in a one-line dependency edit. |
| `src/app/api/sync/[id]/route.ts`, `src/app/api/webhooks/posthog/route.ts`, `src/app/api/team-graphic/route.tsx` | On the changed-main list and reviewed above. All three were found **clean**; no change requested, so no conflict. |
| VGC-379's three routes | **None of the three** (`share/[id]/collaborators`, `user/reports/[shareId]`, `user/collaborations`) appears on the changed-main list, so the implementing agent has a clear field. |

## 6. Constraints honoured

No file edits outside this report. No git commits. No external network sends. No testing against
the live site. `/tmp/c4-audit.json` deleted.
