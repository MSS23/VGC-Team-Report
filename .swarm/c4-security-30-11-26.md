# C4 Security — nightly run 30 Nov 2026

Branch `swarm-nightly-2026-11-30` · read-only run · nothing edited, staged or committed.

**Headline.**
1. **No P0. No secret of any class is present in the working tree or in any of the 77+ reachable git revisions.**
2. **`VGC-354` is resolved and should be closed.** `next` was bumped to `16.4.6` on 24 Nov (commit `6b61e64`); the installed tree now carries **zero** `next` advisories. The ticket's "6 edge routes" figure was also wrong — there are 4 edge routes today, and only 1 ever touched a Clerk session cookie.
3. **`VGC-351`'s "none prod-reachable" verdict holds for the current tree**, but its wording needs one correction: the 8 `@opentelemetry/*` chains *are* in the production dependency tree and *are* loaded at runtime. They are safe because the single underlying advisory sits in a function the repo never calls, not because the packages are dev-only.
4. Five genuinely-new findings, all MEDIUM or below. The route layer is in good shape: shared helpers are used almost everywhere, every SQL statement is parameterised, every cron and webhook is gated, and CORS/CSP are tight.

---

## 1. `npm audit` — 18 advisories, 0 prod-reachable

`npm audit --json`, run against the installed tree:

```
moderate 15 · high 3 · critical 0 · total 18
prod deps 204 · dev deps 622 · total 872
```

Note the count: prior runs reported **23**. It is **18** tonight, and `next` accounts for none of them.

### 1.1 The `next` advisory — verified truth (VGC-354)

| Fact | Value |
|---|---|
| **Exact installed version** | **`next@16.4.6`** (`node_modules/next/package.json`, and `node_modules/next` in `package-lock.json`, `dev: false`) |
| **Advisory** | `GHSA-f3mh-rxg3-f5g2` — *"Next.js: HttpOnly cookie exposure through internal response header on Next.js Edge runtime routes"*, **moderate**, CWE-200/CWE-201 |
| **Exact vulnerable range** | `>=16.0.0 <=16.4.4` |
| **Exact patched range** | **`>=16.4.5`** |
| **Status on this tree** | **NOT VULNERABLE.** `npm audit` returns no `next` entry at all. |

Confirmed two independent ways:
- `npm audit --json` on the installed tree contains zero occurrences of `"next"` as a vulnerable package.
- A direct query to npm's bulk advisory endpoint for `next` at `16.4.3 / .4 / .5 / .6` returns **seven** moderate advisories (`GHSA-mfr8-8qww-v76h`, `GHSA-vc7v-qv4w-wrv8`, `GHSA-7qx7-33qx-rqx2`, `GHSA-f3mh-rxg3-f5g2`, `GHSA-pc58-hwjq-p385`, `GHSA-rhh4-g77r-r9qj`, `GHSA-vvgp-ww4w-46vf`) — and **every one** of their ranges terminates at `<=16.4.4`. None reaches `16.4.6`.

**What closed it:** commit `6b61e64` (24 Nov 2026) — *"fix: bump next 16.4.3 -> 16.4.6 (GHSA-f3mh HttpOnly cookie exposure)"*, `package.json` + `package-lock.json` only, no code change. `git merge-base --is-ancestor` confirms it is on this branch.

**The "6 edge routes" claim in VGC-354 was wrong, in two ways.** There are **4** edge routes on this tree, not 6:

| File | Edge? | Reads a Clerk session cookie? |
|---|---|---|
| `src/app/api/team-graphic/route.tsx:8` | yes | **yes** — calls `auth()` |
| `src/app/opengraph-image.tsx:3` | yes | no |
| `src/app/champions/opengraph-image.tsx:3` | yes | no |
| `src/app/explore/opengraph-image.tsx:3` | yes | no |
| `src/app/api/sprite/route.ts:5` | **no** — `runtime = "nodejs"` | no |

`api/sprite` was counted as edge but has declared `runtime = "nodejs"` since the Showdown-fetch timeout fix. So even at `16.4.3` the real blast radius was **one** route (`api/team-graphic`), not six.

**Action: close VGC-354 as resolved by `6b61e64`.** Do not re-file. No carve-out from VGC-351 is needed any more.

### 1.2 The remaining 18, with reachability

| # | Package (installed) | Sev | Advisory | Dep type | Path | In-range non-breaking fix? | **Prod-reachable?** |
|---|---|---|---|---|---|---|---|
| 1 | `@opentelemetry/core@2.6.1` | mod | `GHSA-8988-4f7v-96qf` — unbounded memory allocation in **W3C Baggage propagation** (CWE-770), `<2.8.0` | transitive | via `exporter-logs-otlp-http` / `resources` / `sdk-logs` | **No — semver-major** (`exporter-logs-otlp-http` `0.214.0` → `0.301.2`) | **In the prod tree and loaded. Vulnerable function never called** — see below |
| 2 | `@opentelemetry/exporter-logs-otlp-http@0.214.0` | mod | (same, via #1) | **DIRECT** prod | `dependencies` | No — semver-major | same as #1 |
| 3 | `@opentelemetry/resources@2.6.1` | mod | (same, via #1) | **DIRECT** prod | `dependencies` | yes | same as #1 |
| 4 | `@opentelemetry/sdk-logs@0.214.0` | mod | (same, via #1) | **DIRECT** prod | `dependencies` | No — semver-major (`→3.1.1`) | same as #1 |
| 5 | `@opentelemetry/otlp-exporter-base@0.214.0` | mod | (same, via #1) | transitive | via #2 | yes | same as #1 |
| 6 | `@opentelemetry/otlp-transformer@0.214.0` | mod | (same, via #1) | transitive | via #2 | yes | same as #1 |
| 7 | `@opentelemetry/sdk-metrics@2.6.1` | mod | (same, via #1) | transitive | `#2 → otlp-transformer → sdk-metrics` | yes | same as #1 |
| 8 | `@opentelemetry/sdk-trace-base@2.6.1` | mod | (same, via #1) | transitive | `#2 → otlp-transformer → sdk-trace-base` | yes | same as #1 |
| 9 | `follow-redirects@1.16.1` | **high** | `GHSA-mrwp-f3q8-3g9p` — cross-realm `sensitiveHeaders` discarded, credentials follow redirects (CWE-201), `>=1.16.0 <=1.16.1` | transitive | `start-server-and-test → wait-on → axios → follow-redirects` | yes | **No — devDependency.** Only loaded by `npm run test:e2e` |
| 10 | `joi@18.3.0` | **high** | `GHSA-4528-x5fx-h6hg` — quadratic-time split in `string().email({multiple:true})` (CWE-1333), `>=18.0.0 <18.3.1` | transitive | `start-server-and-test → wait-on → joi` | yes (`>=18.3.1`) | **No — devDependency** |
| 11 | `systeminformation@5.33.1` | **high** | `GHSA-3f7j-7jwc-fxfj` Windows cmd injection in `services()` (`<5.33.16`); `GHSA-4vjg-vx72-qq4g` Linux path traversal in `networkStats()`; `GHSA-7648-jmwf-vw7j` prototype pollution in `networkStats()` | transitive | `cypress@15.18.0 → systeminformation` | yes | **No — devDependency.** Cypress only; `CYPRESS_INSTALL_BINARY=0` in this container |
| 12 | `minimatch@10.2.4` | mod | `GHSA-g3hv-75wg-m249` — DoS via globparts amplification (CWE-405), `>=7.0.0 <11.0.1` | transitive | `eslint-config-next → typescript-eslint → @typescript-eslint/typescript-estree → minimatch` | yes | **No — devDependency.** Lint-time only |
| 13–18 | `@typescript-eslint/{eslint-plugin,parser,type-utils,typescript-estree,utils}`, `typescript-eslint` | mod | all via #12 | transitive | `eslint-config-next` | yes | **No — devDependency** |

**Verdict on VGC-351 ("accept and document; none prod-reachable").** The conclusion is correct — **0 of 18 are exploitable in production** — but the reasoning in the ticket needs one line changed, because a future audit will otherwise re-litigate it:

- Advisories **9–18** are genuinely dev-only. `follow-redirects`, `joi`, `systeminformation`, `minimatch` and the `typescript-eslint` family reach the tree solely through `start-server-and-test`, `cypress` and `eslint-config-next`, all in `devDependencies`. None is bundled or imported by anything under `src/`.
- Advisories **1–8** are **not** dev-only. They are four direct `dependencies` plus their transitives, they are listed in `next.config.ts:26-31` under `serverExternalPackages`, and `src/instrumentation.ts` instantiates `LoggerProvider` + `OTLPLogExporter` on every Node.js runtime boot. The package **is** prod-reachable.
  They are nonetheless safe, for a narrower and more durable reason: all eight roll up to the single `@opentelemetry/core` advisory `GHSA-8988-4f7v-96qf`, whose vulnerable code is the **W3C Baggage propagator** — it allocates without bound while parsing an untrusted `baggage` request header. This repo never touches that path. A grep across all of `src/` for `baggage`, `Baggage`, `propagation`, `Propagator`, `W3CTraceContext` and `setGlobalPropagator` returns **nothing**; `src/instrumentation.ts` registers only a log-record processor and never calls `propagation.extract()` on request headers. The code is *loaded but never invoked*.
- The fix for the `@opentelemetry` chain is **semver-major** (`0.214.0` → `0.301.2`), so npm's suggested remediation is a breaking upgrade, not an in-range patch — which is exactly the situation VGC-351 exists to accept.

**Recommended edit to VGC-351:** replace "none prod-reachable" with "none exploitable in production: 10 are dev-only, and the 8 `@opentelemetry/*` chains are prod-loaded but the vulnerable W3C Baggage propagator is never invoked (no propagator is registered; `src/instrumentation.ts` uses the logs SDK only)." Add a note to re-check if a tracing propagator is ever added.

**Optional, zero-risk, no prod impact:** advisories 9–12 all have in-range non-breaking fixes. A single `npm audit fix` limited to the dev tree clears all three HIGHs and the `minimatch` moderate, taking the dashboard from 18 to ~8 and removing the recurring noise. Not urgent; it is `package-lock.json` churn only.

---

## 2. Hardcoded-secret scan — CLEAN (no P0)

Scanned the whole repo (excluding `node_modules/`, `.next/`, `.git/`, `package-lock.json`) across: provider key prefixes (`sk_live_`, `sk_test_`, `pk_live_`, `rk_live_`, `whsec_`, `phc_`, `phx_`, `lin_api_`, `lin_oauth_`, `lin_wh_`, `xox[baprs]-`, `ghp_`, `github_pat_`, `gho_`, `AKIA`, `AIza`, `SG.`, `re_`, `npm_`, `napi_`, `vercel_blob_rw_`, `eyJhbGciOi` JWTs), Discord/Slack webhook URLs with a token segment, Postgres/MySQL/Mongo/Redis/AMQP URLs with an inline password, PEM `-----BEGIN … PRIVATE KEY-----` blocks, VAPID private keys, unquoted `Authorization:`/`Bearer <24+>`, and a generic sweep for any ≥16-char literal assigned to a secret-shaped identifier.

**Result: zero real credentials.** Every hit is one of four benign classes:

| Hit | Class |
|---|---|
| `.env.example:34,99` (`phc_xxxxxxxx…`, empty `VAPID_PUBLIC_KEY=`), `.env.example:22` (`https://xxxx.upstash.io`) | placeholder |
| `docs/STRIPE_PAID_REPORTS_ARCHITECTURE.md:335,337,338` (`sk_test_...`, `whsec_...`) | literal ellipsis in a design doc |
| `.swarm/r-clerk-webhook-18-05-26.md:39` (`whsec_xxxxxxxxxxxxxxxxxxxx`) | placeholder |
| `src/lib/security/__tests__/no-hardcoded-secrets.test.ts:73,86,211,214,233,236,…` | the detector's **own regexes and synthetic fixtures** |

**On the fragment-assembled test strings — these are correct and must not be "fixed".** As the task notes, several tests deliberately build credential-*shaped* strings from pieces so they never exist as a literal that a scanner (including the repo's own guard) would match:

- `src/lib/security/__tests__/no-hardcoded-secrets.test.ts:236` — `"VAPID_PRIVATE_" + "KEY=" + VAPID_SHAPED`
- `…:233` — a JWT assembled via `[header, payload, sig].join(".")`
- `…:284,285,289,296` — the same split-literal technique for the VAPID rule's positive/negative cases
- `src/app/api/webhooks/clerk/__tests__/signature.test.ts:15,16` — `"whsec_" + Buffer.from("clerk-signing-key-for-route-tests").toString("base64")`

These are synthetic test vectors for the secrets guard itself. **Not findings.** Likewise `route.test.ts:36` (`whsec_test_not_a_real_one`), `webhooks/linear/__tests__/route.test.ts:6`, `webhooks/posthog/__tests__/route.test.ts:16`, `lib/__tests__/cache.test.ts:20` and `lib/__tests__/web-push.test.ts:10` are self-labelling fake values in tests.

**Git history is also clean.** `git grep` for the same high-confidence prefixes across every revision reachable from `--all` returns only prior `.swarm` audit reports *describing* the scan, plus the one `whsec_xxxx…` placeholder. No credential was ever committed and later removed.

`.gitignore` is correct: `.env*` ignored with `!.env.example` (`:33-35`), `.env*.local` (`:51`), `.claude/` (`:45`).

**No secrets P0. Nothing to escalate.**

One thing worth stating because it looks like a finding and is not: `src/instrumentation.ts:28` interpolates `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` into the OTLP exporter URL, and `src/app/api/discord/route.ts:6` hardcodes `DISCORD_PUBLIC_KEY`. The first is a `NEXT_PUBLIC_` ingest token (public by design, already shipped in the client bundle); the second is a Discord **application public key** used only to *verify* Ed25519 signatures. Neither is a credential.

---

## 3. OWASP review of `src/app/api/**` (58 route files)

### What is already right (so the orchestrator does not re-file it)

- **Every mutating route has an auth gate.** All 31 files exporting `POST`/`PUT`/`PATCH`/`DELETE` are gated by Clerk `auth()`/`currentUser()`, a timing-safe bearer (`verifyBearer`/`isCronAuthorized`), a cryptographic signature (`verifyWebhook`, HMAC-SHA256, Ed25519), or the quick-share owner cookie. The three that look ungated are not: `collaboration/[id]` delegates to `collaborationAccess()`, `user/profile` uses `currentUser()`, `pokepaste`/`views` are deliberately public.
- **No SQL injection anywhere.** Every statement uses Neon tagged templates with bound parameters. The one interpolated identifier — `explore/route.ts:223,234,236,238` `${col}` — is a hardcoded `sql\`s.created_at\`` / `sql\`s.updated_at\`` fragment chosen by an `if`, never user input. `sql.unsafe`/`sql.query` appear nowhere.
- **No SSRF.** All four user-URL fetchers are allowlisted: `pokepaste` pins hostname to `pokepast.es` and rebuilds the path itself; `sprite` enforces host + `/sprites/` prefix + encoded-separator rejection + type + size caps **on every redirect hop**; `import/limitless` pins `https://limitlessvgc.com` with no port/user/pass and — importantly — re-validates the *second-hop* `tournamentUrl` scraped out of the page through `normalizeLimitlessUrl()` (`src/lib/import/limitless.ts:42`) with `redirect: "error"`; `user/push` restricts stored endpoints to the four real browser push services (`src/lib/push-subscription.ts`).
- **IDOR is closed on the share surface.** `share/[id]` GET enforces owner → accepted-collaborator → public/unlisted → 404, never leaks `_editToken` to outsiders, and 404s (never 403s) so ids cannot be probed. `edit_token` is *not* a standalone credential: `share/route.ts:197-210` requires owner-or-collaborator **in addition** to the token. `oembed` is public-only and narrower than the graphic it links. `fetchForkedFromMeta` suppresses lineage once the source is unpublished. `team-graphic` mirrors the share gate and sets `private, no-store` for privileged renders. `comments` GET explicitly never returns `session_id`.
- **Rate limiting is near-universal** — 44 of 58 routes call `apiGuard({rateLimit})`; the rest are secret-gated crons/webhooks (plus `/api/discord`, see 3.1). `getClientIp` correctly takes the platform headers first and then the **right-most** `x-forwarded-for` entry, so the limiter key is not client-spoofable.
- **CORS/CSP/headers are tight.** `src/lib/security/cors.ts` anchors the Vercel preview regex on the `-mss23s-projects` scope suffix (with a comment explaining why a project-prefix wildcard was attacker-registrable) and deliberately omits `Access-Control-Allow-Credentials`. CSP sets `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, and a tight `img-src` allowlist. HSTS 2y + preload.
- **Zod is used on ~26 routes**, including bounded arrays on the share schema.

### 3.1 — MEDIUM · NEW · `/api/discord` accepts replayed signed interactions

`src/app/api/discord/route.ts:63-110`

`x-signature-timestamp` is read at line 66 and used **only** as Ed25519 signature input at line 74. There is **no freshness check anywhere in the file** (`grep timestamp` returns lines 66, 69, 74 and an unrelated embed field at 140). A signed Discord interaction therefore stays valid forever.

**Exploit.** An attacker who captures one signed `/approve` or `/reject` interaction — from a proxy, a log, a shared screen, or a Discord client's network tab — can POST it verbatim to `/api/discord` any number of times, indefinitely. Signature verification passes (the body is byte-identical). The invoker allowlist at `isAuthorizedInvoker()` **also** passes, because the replayed body still carries the original admin's `member.user.id`. The attacker drives the autonomous Linear build pipeline (`linearFetch` mutations) as that admin, with no account of their own.

This is a self-inconsistency, not an oversight of principle: `src/app/api/webhooks/linear/route.ts:81-86` implements exactly this check (`Math.abs(Date.now() - body.webhookTimestamp) > 60_000` → drop) and its comment explains why it matters. The Discord endpoint simply never got it.

Compounding, same file: `/api/discord` has **zero rate limiting** (`grep -c apiGuard` → 0) *and* is the first early-return in `src/proxy.ts:14-16`, which skips Clerk, bot detection, CORS and CSRF, and it is excluded from the middleware matcher outright (`src/proxy.ts:167`). So it is the one fully unauthenticated, unthrottled, middleware-free entry point in the app. A flood of invalid-signature requests burns an Ed25519 verify plus a Vercel invocation each — directly against the project's cost guardrails.

**Minimal fix** (two edits, same file):
```ts
// after the `if (!signature || !timestamp)` guard, before nacl verify
const ageMs = Math.abs(Date.now() - Number(timestamp) * 1000); // Discord sends Unix SECONDS
if (!Number.isFinite(ageMs) || ageMs > 300_000) {
  return NextResponse.json({ error: "Stale request" }, { status: 401 });
}
```
and add `const guard = await apiGuard(request, { rateLimit: { key: "discord", max: 60 } }); if (guard) return guard;` as the first statement in `POST`. Five minutes is Discord's own recommended window. Add a vitest beside it naming the replay (per CLAUDE.md's regression-test convention).

### 3.2 — MEDIUM · NEW · `/api/user/search` is an email-existence oracle

`src/app/api/user/search/route.ts:24-33`

```ts
const result = await client.users.getUserList({ query: q, limit: 8 });
```

Clerk's `getUserList` `query` parameter matches against **email addresses, phone numbers, usernames, web3 wallets, user ids, and first/last names** — not just the display name the UI needs. The route is reachable by any signed-in user, rate-limited at 20/min, and returns `{ id, name, imageUrl }` for each match.

**Exploit.** Create one free account, then `GET /api/user/search?q=victim@example.com`. A non-empty response confirms that email has an account on the site and hands back the account's display name, Clerk user id, and avatar URL. The email is not echoed, so this is not a direct disclosure — but it is a reliable account-existence oracle keyed on an attacker-supplied email or phone number, usable for credential-stuffing target selection and for de-anonymising a known email to a VGC player's display name. 20/min × unlimited accounts also makes bulk checking of a breach list practical.

The endpoint exists to populate the collaborator-invite picker, which only ever needs name matching.

**Minimal fix.** Keep the Clerk call, but drop any result whose *display name* does not actually contain the query, so email/phone/id-only matches return nothing:
```ts
const needle = q.toLowerCase();
const users = result.data
  .filter((u) => u.id !== userId)
  .map((u) => ({ id: u.id, name: clerkDisplayName(u, "Unknown"), imageUrl: u.imageUrl }))
  .filter((u) => u.name.toLowerCase().includes(needle));
```
Consider also raising the minimum query length from 2 (`:20`) and lowering the 20/min limit.

### 3.3 — MEDIUM-LOW · NEW · the comment/reaction `sessionId` credential travels in the query string

- `src/app/api/comments/[shareId]/route.ts:38` — `url.searchParams.get("sessionId")`
- `src/app/api/reactions/[shareId]/route.ts` and `src/app/api/reactions/route.ts` — same pattern
- callers: `src/components/social/CommentSection.tsx:54-55`, `src/components/social/DoubleTapLikeOverlay.tsx:133`, `src/components/explore/ExploreContent.tsx:54`

`session_id` is the sole credential the comment `DELETE` handler trusts for the "author deletes their own comment" branch (`comments/[shareId]/[commentId]/route.ts:52-58`), and the equivalent for reactions. The comments GET route's own comment (`:34-37`) states this plainly — *"the raw session_id of each comment is NEVER returned, since it is the exact credential the DELETE handler trusts"* — and the response body correctly withholds it.

But the **read** path accepts that same credential as a URL query parameter. Query strings are not body data: they are written to Vercel access logs, included in `Referer` headers on outbound navigation from the page, visible in browser history and in any corporate/TLS-terminating proxy, and they participate in CDN cache keys. The response-side leak was closed; the request-side one is still open.

**Exploit.** Anyone with Vercel log read access, or who can induce an outbound link click from a report page, recovers a victim's `sessionId` and can then delete that victim's comments and flip their reactions on any public report. Low value individually, but it is a credential in a URL, which is a category the repo already treats as serious — `src/app/api/bot/route.ts:53` has an explicit comment choosing a bearer header *"to avoid logging secrets in access logs"*, and `verifyBearer` exists for exactly that reason.

**Minimal fix.** Move it to a request header on the GET (`x-comment-session`), read via `request.headers.get()`, and update the three callers. The POST/DELETE paths already carry it in the JSON body and need no change.

### 3.4 — LOW · NEW · a user's email address is written to the logs

`src/app/api/webhooks/clerk/route.ts:100`

```ts
console.error("Failed to send welcome email to", primaryEmail.email_address);
```

Every failed welcome-email send puts a real subscriber email address into Vercel's log retention, where it is readable by anyone with project log access and is outside the app's own deletion path (`/api/user/delete` purges the DB, not the logs). This is the only raw-PII log line in the codebase — the surrounding code is otherwise careful (`:85-87` logs `userId` only; `webhooks/linear/route.ts:95` logs `e.name` specifically so *"a JSON.parse message can quote the payload, which may carry user data"*).

**Minimal fix.** Log the Clerk user id, which is already in scope and is pseudonymous:
```ts
console.error("Failed to send welcome email", { userId: data.id });
```

### 3.5 — LOW · NEW · helper drift in the collaborator routes (CLAUDE.md violation)

CLAUDE.md requires `src/lib/api/` and `src/lib/collaboration-access.ts` helpers over local copies. Three places hand-roll what a helper already does:

1. **`src/app/api/share/[id]/collaborators/route.ts:45-51`** re-implements `hasEditorAccess()` as an inline `SELECT … UNION SELECT …`. Functionally equivalent, with one small divergence: the owner branch filters `deleted_at IS NULL` but the collaborator branch does not, so an accepted collaborator can still list the collaborator roster of a **soft-deleted** report. Fix: `if (!(await hasEditorAccess(sql, shareId, userId))) return 403;`
2. **`src/app/api/share/[id]/collaborators/route.ts:95,207`** and **`src/app/api/user/collaborations/route.ts:72`** use `await request.json().catch(() => null)` instead of `readJsonBody()`. The outcome is the same 400 today (the subsequent `safeParse(null)` fails), so this is drift rather than a bug — but it is the exact duplication the helper exists to prevent. 17 other routes use `readJsonBody` correctly.
3. **`share/[id]/collaborators`, `changelog/[shareId]` and `team-graphic`** take a share id from the path/query without running `ShareIdSchema` / `STRICT_SHARE_ID_RE`, unlike `share/[id]`, `share/[id]/fork`, `share/[id]/versions`, `sync/[id]`, `user/drafts` and `user/collections`. Not exploitable (all queries are parameterised and authz runs regardless), but it means an arbitrary-length arbitrary-charset string reaches the DB and, in `changelog`'s case, is used before any id validation.

Single small PR, no behaviour change beyond the `deleted_at` tightening.

### 3.6 — LOW · NEW · honourable mentions (defensible, probably not worth a ticket each)

- **`src/app/api/user/push/route.ts:49-54`** — `ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id` reassigns an existing subscription row to the caller with no check that the row was already theirs. An attacker holding a victim's endpoint **and** their `p256dh`/`auth` keys could move the row onto their own account, redirecting their own notifications into the victim's browser and silently bypassing the 8-device cap at `:51`. Exploitation requires secrets only the victim's browser holds, so this is near-theoretical; the fix is one clause: `WHERE push_subscriptions.user_id = ${userId}`.
- **CSRF is skipped when the `Origin` header is absent.** `src/lib/security/cors.ts:65` returns `true` for a missing origin, and `src/proxy.ts:117` defines `isTrueCrossOrigin = !!origin && !isAllowedOrigin(request)` — so a request with no `Origin` never reaches `validateCsrf`. In practice this is adequately covered: modern browsers send `Origin` on cross-site form POSTs, Clerk's session cookie is `SameSite=Lax` (so a cross-site POST carries no session at all), and `Access-Control-Allow-Credentials` is deliberately omitted. Worth a comment in `proxy.ts` recording *why* it is safe, rather than a code change.
- **`src/proxy.ts:67`** — `isPreviewDeploy = host.includes('vercel.app') && …` uses substring matching, so a host like `x.vercel.app.attacker.test` would skip the canonical redirect. Vercel validates the `Host` header against configured domains before the function runs, so this is not reachable in production; `endsWith('.vercel.app')` would be strictly better.
- **`src/app/api/creator/[name]/route.ts:34`** — `cacheKey = \`creator:${creatorName}\`` is built from an unbounded, URL-decoded path segment. No namespace collision is possible (the `creator:` prefix is fixed), but it does let a caller mint unlimited distinct Redis keys at 30/min. The 60s TTL bounds it. Clamp the name length if touched for other reasons.

### Checked and found closed — do not re-file

- `explore` sort/cursor SQL — parameterised, `${col}` is a hardcoded fragment.
- Rate-limit key spoofing via `x-forwarded-for` — `getClientIp` uses the right-most entry.
- Arbitrary `avatarUrl` in `user/profile` (`:23-26` accepts any `https://` host, rendered as a plain `<img>` at `CreatorProfile.tsx:113-117`) would be a tracking-pixel vector on a public page, **but CSP `img-src` (`next.config.ts:126`) is a closed allowlist that excludes arbitrary hosts**, and `images.remotePatterns: []` blocks `next/image`. Effectively closed; the stored URL simply fails to render.
- `comments` GET leaking `session_id` — explicitly withheld.
- Second-hop SSRF in `import/limitless` — re-validated through `normalizeLimitlessUrl`.
- `/api/setup`, `/api/migrate`, `/api/cleanup`, `/api/keep-alive`, `/api/bot` and all four crons — timing-safe bearer, fail-closed when the env var is unset.
- `apiGuard`'s body cap — enforced on bytes actually read, not on the attacker-controlled `Content-Length`.

---

## 4. Ranked actions

| Rank | Finding | Sev | File:line | New? |
|---|---|---|---|---|
| 1 | `/api/discord` signed-interaction replay + no rate limit + full middleware bypass | MEDIUM | `src/app/api/discord/route.ts:63-110`; `src/proxy.ts:14-16,167` | **NEW** |
| 2 | `/api/user/search` email/phone existence oracle via Clerk `query` | MEDIUM | `src/app/api/user/search/route.ts:24-33` | **NEW** |
| 3 | `sessionId` delete-credential passed in the URL query string | MED-LOW | `comments/[shareId]/route.ts:38`; `reactions/[shareId]`, `reactions/route.ts` | **NEW** |
| 4 | Subscriber email address logged | LOW | `src/app/api/webhooks/clerk/route.ts:100` | **NEW** |
| 5 | Helper drift: inline `hasEditorAccess` (missing `deleted_at`), inline `request.json()`, missing `ShareIdSchema` | LOW | `share/[id]/collaborators/route.ts:45-51,95,207`; `user/collaborations/route.ts:72`; `changelog/[shareId]`, `team-graphic` | **NEW** |
| 6 | `push_subscriptions` cross-account `ON CONFLICT` reassignment | LOW | `src/app/api/user/push/route.ts:49-54` | **NEW** |
| — | Close `next` advisory ticket — fixed by `6b61e64`, `16.4.6` ≥ patched `16.4.5` | — | `package.json` | **VGC-354 — resolved, close** |
| — | Reword "none prod-reachable" → "none exploitable"; 18 advisories not 23; `@opentelemetry/*` is prod-loaded but Baggage is never invoked | — | `package.json` | **VGC-351 — amend** |
| — | Optional dev-tree `npm audit fix` clears all 3 HIGHs (18 → ~8) | — | `package-lock.json` | **VGC-248 / VGC-221 scope** |

Nothing in this report required a code change, and none was made.
