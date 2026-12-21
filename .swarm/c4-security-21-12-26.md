# C4 — Security audit, 21 Dec 2026

Scope: `npm audit`, a secret scan of the tracked working tree, and an OWASP pass over all
59 route handlers in `src/app/api/**` (58 `route.ts` + 1 `route.tsx`).
Branch: `swarm-nightly-2026-12-21` @ `9667a5f`. Read-only run — no source file was edited.
`src/app/api/webhooks/linear/route.ts` was audited elsewhere this run and is excluded;
the Clerk and PostHog handlers beside it were audited here.

Prior art consulted so nothing is re-filed verbatim: `.swarm/c4-security-14-12-26.md`,
`.swarm/c4-security-07-12-26.md`, `.swarm/c4-security-30-11-26.md`.

**Concurrency note — read this before acting on S-1 or S-3.** Another agent was fixing
code in this tree while the audit ran. Two of the three named tickets were closed *during*
the run, in the working tree, **uncommitted** (HEAD is still `9667a5f`):

| Path | Status at audit start | Status now |
|---|---|---|
| `src/lib/db.ts`, `src/app/api/user/profile/route.ts`, `src/app/api/creator/[name]/route.ts` | VGC-411 open | fixed, `?? src/app/api/user/profile/__tests__/creator-profile-case-takeover.test.ts` added |
| `src/lib/email.ts` (+ new `?? src/lib/utils/redact.ts`) | VGC-412 site 2 open | fixed |
| `src/app/api/webhooks/clerk/route.ts`, `src/lib/utils/team-links.ts` | — | touched (VGC-357 already done, VGC-410) |

Findings below are written as of **audit start**, with the fix verified and assessed where
one landed. Every line number was read from the working tree at the time stated.

---

## 0. Headline

- **No P0. No hardcoded credential anywhere in the tracked tree.** The repo's own
  committed-secret gate (`src/lib/security/__tests__/no-hardcoded-secrets.test.ts`,
  18 tests) passes, and an independent vendor-prefix sweep I ran over all 1043 tracked
  files produced only prose, rule definitions and placeholders.
- **VGC-354: STALE for the third consecutive audit. Close it.**
- **VGC-411: CONFIRMED exactly as filed** — it was the single most exploitable thing in the
  tree, and it **was fixed during this run** by a concurrent agent. I reviewed that fix; it
  is correct and complete. It is uncommitted.
- **VGC-412: half fixed before this run, half fixed during it.** The Clerk webhook site was
  closed earlier by VGC-357; the `src/lib/email.ts` site was still open when I started and
  was closed mid-audit (uncommitted).
- One genuinely **new** finding: the PostHog webhook pushes a registered user's **email
  address to Discord #builds and into a Linear ticket body**. Same PII class as VGC-412,
  different sink, not ticketed anywhere.
- Zero High/Critical advisories reach production request handling.

---

## 1. Findings table

| # | Sev | OWASP | File:line | What |
|---|-----|-------|-----------|------|
| S-1 | **P1→fixed** | A01 Broken Access Control | `src/lib/db.ts:107-109`, `src/app/api/user/profile/route.ts:99-114`, `src/app/api/creator/[name]/route.ts:71-87` | Creator-page takeover via name casing (VGC-411) — CONFIRMED, fixed mid-run, uncommitted |
| S-2 | **P2** | A09 Logging & Monitoring Failures (privacy) | `src/app/api/webhooks/posthog/route.ts:301, 354, 420` | A user's email address is sent to Discord #builds and written into a Linear ticket — NEW |
| S-3 | **P2→fixed** | A09 | `src/lib/email.ts:93` | VGC-412's second site; `redactEmails()` applied during this run — verify it lands |
| S-4 | P3 | A05 Security Misconfiguration | `next.config.ts:9-23, 127` | Production CSP carries `script-src 'unsafe-inline'` |
| S-5 | P3 | A06 Vulnerable Components | `package-lock.json` | `cross-spawn@7.0.6` CRITICAL sits in the **prod** tree; `vite@8.3.5` CRITICAL dev-only. Both fixes in-range |
| S-6 | P3 | A10 SSRF-adjacent / abuse | `src/app/api/pokepaste/route.ts:119-158` | Unauthenticated write proxy: anyone can create pastes on pokepast.es from our IP |
| S-7 | P3 | A01 | `src/app/api/pokepaste/route.ts:162-168` | Upstream `Location` header returned verbatim to the client as `url` |
| — | stale | A06 | — | **VGC-354 does not reproduce.** Close it |

---

## 2. The three named tickets

### VGC-354 — `[P1 Security] Patch next past GHSA-f3mh` — **STALE. Close it.**

Refuted, again, on the evidence rather than on the prior reports:

- Installed `next` is **16.4.6** (`node_modules/next/package.json`); `package.json`
  declares `"next": "^16.4.6"`.
- `npm audit --json` returns **27 advisories across 0 Next.js packages.** Programmatic
  check: `Object.keys(audit.vulnerabilities).filter(k => /next|react|clerk|neon/i.test(k))`
  returns `[]`. A raw grep for `"next"` as a vulnerability key in the audit JSON returns 0.
- No advisory id beginning `f3mh` appears anywhere in the audit output.

So there is no in-range bump to make, because there is nothing to bump past: the advisory
was already outgrown by a routine `next` upgrade. The ticket's "reaches 6 edge routes"
premise is also dead — the routes it named now declare `runtime = "nodejs"`
(`src/app/api/sprite/route.ts:5`, `src/app/api/team-graphic/route.tsx:10`,
`src/app/api/webhooks/clerk/route.ts:7`).

**Action: close VGC-354.** Three audits in a row have now spent time re-deriving the same
negative; leaving it open guarantees a fourth.

### VGC-411 — creator_profiles ownership binds exact-case name, reads `LOWER(name)` — **CONFIRMED; fixed during this run**

Verified line by line against the tree as of audit start. The ticket is accurate, and the
analysis below is what I confirmed before a concurrent agent fixed it. **§"The fix that
landed"** at the end of this section reviews that fix.

The mismatch, exactly:

- `creator_profiles.name` is `TEXT PRIMARY KEY` (`src/lib/db.ts:108`) — **case-sensitive**.
  `user_id` was added later and nullable (`db.ts:125`,
  `src/lib/db/migrations/add-creator-profile-user-id.sql:9`). There is **no unique index on
  `LOWER(name)`** — I checked `db.ts` and every file in `src/lib/db/migrations/`; the only
  index near this data is `idx_follows_creator` (`db.ts:177`).
- The write binds ownership to the exact-case key:
  `ON CONFLICT (name) DO UPDATE … WHERE creator_profiles.user_id IS NULL OR
  creator_profiles.user_id = ${user.id}` (`user/profile/route.ts:102-112`), 409 on zero
  rows returned (`:116-121`).
- Every read matches case-insensitively: `WHERE LOWER(name) = ${creatorName.toLowerCase()}`
  with `ORDER BY (user_id IS NULL), name LIMIT 1` (`creator/[name]/route.ts:71-77`).

Because the conflict target is `name` and not `LOWER(name)`, `"WolfeyVGC"` and
`"wolfeyvgc"` are two different rows and the ownership `WHERE` is **never evaluated** — the
attacker's `INSERT` simply succeeds. The read then sees both rows.

**Exploit — what an attacker actually does.** Pick a verified creator; here, `WolfeyVGC`.

1. Sign up. Set the Clerk display name to a casing variant the victim does not hold —
   `wolfeyvgc`. (The display name is freely editable; `clerkDisplayName` reads it at
   `user/profile/route.ts:81`.)
2. `PUT /api/user/profile` with a `bio`, `twitter`, `discord`, `youtube` and an
   `avatarUrl` (any `https://` URL passes the check at `:23-26`). New row, `user_id` =
   attacker. **200, not 409.**
3. `GET /api/creator/WolfeyVGC`. Both rows match `LOWER(name)`. First sort key
   `(user_id IS NULL)` is a tie when the victim has claimed their row, so `ORDER BY name`
   decides — the attacker simply tries casings (≈10 candidates for a name of this length)
   until theirs sorts first, waiting out the 60 s cache (`:10`) between attempts.
   If the victim has **never saved a profile** there is no contest at all: the attacker's
   claimed row beats nothing, first try.
4. The verified badge is resolved **independently**, `LOWER(name)` against
   `verified_creators` (`creator/[name]/route.ts:65`; same pattern at
   `explore/route.ts:286`, `spotlight/route.ts:51`), so it renders over the attacker's bio
   and links.

Net: attacker-controlled bio, socials and avatar under a verified badge on
`pokemonvgcteamreport.com/creator/WolfeyVGC`. Authenticated, no tooling, minutes. A
cheaper variant is pure vandalism — set `isPublic: false` and the victim's page serves
`{ isPrivate: true, reports: [] }` (`creator/[name]/route.ts:83-87`), hiding their reports.

The existing tests do not catch this, and reading them is instructive:
`creator/[name]/__tests__/case-collision.test.ts:48-58` asserts only that a *claimed* row
beats an *unclaimed* one, and `:60-68` only that the choice is deterministic.
`user/profile/__tests__/creator-profile-ownership.test.ts:143-155` even **inserts the
attacker's case-variant row by hand** (`'wolfeyvgc'`/`user_attacker`) and asserts each
caller sees their own — i.e. the collision was modelled, and only the self-read was
protected. Nothing asserts that the second account could not create that row in the first
place.

**The fix that landed (reviewed — correct, and better than the shape I would have filed).**
Mid-audit, `src/lib/db.ts`, `src/app/api/user/profile/route.ts` and
`src/app/api/creator/[name]/route.ts` were changed and a regression test
`src/app/api/user/profile/__tests__/creator-profile-case-takeover.test.ts` was added. What
it does:

- `src/lib/db.ts:143` adds
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_creator_profiles_name_lower ON creator_profiles (LOWER(name))`,
  which makes a differently-cased duplicate *unrepresentable*. Notably it is **deliberately
  outside `run()`** (`:133-141`): on a database that already holds a collision the `CREATE`
  fails, and the catch logs the colliding `LOWER(name)` keys rather than swallowing them
  into a generic "statement skipped" warning. Merging two creators' profiles is a product
  decision, so provisioning reports and continues instead of acting unattended on live data.
  That is the right call, and the comment says so.
- `src/app/api/user/profile/route.ts:107-139` stops relying on `ON CONFLICT (name)`
  entirely. It now does an `UPDATE … WHERE LOWER(name) = ${nameKey} AND (user_id IS NULL OR
  user_id = ${user.id})` first — matching ownership the same way the reads match — and only
  falls through to an `INSERT … ON CONFLICT DO NOTHING` when **no row answers the name in
  any casing** (`:127-128`). The bare conflict target (no column list) is the detail that
  makes the concurrent-claim race come back as a 409 rather than a 500, since the new unique
  index rejects a cross-casing duplicate. The stored `name` keeps the user's own casing, so
  display text is unchanged.
- The write path is therefore safe **whether or not the index exists**, which matters
  because `ensureTable()` runs via `GET /api/setup` and an existing collision will block the
  index.

Residual, unchanged and still as documented: the `user_id IS NULL` legacy path means a
verified creator who has never saved a profile can still have their name claimed by the
first authenticated saver. That is deliberate (`src/lib/db/migrations/add-creator-profile-user-id.sql:5-8`)
and out of VGC-411's scope, but it is the remaining free takeover against a
`verified_creators` name, so the cheap partial is still worth having: refuse a save whose
`LOWER(name)` matches a `verified_creators` row the caller does not already own.

### VGC-412 — a user's email address is written to logs in two places — **one site was already fixed, the other was fixed during this run**

The ticket's two sites, checked individually:

1. **`src/app/api/webhooks/clerk/route.ts` — already fixed before this run, by VGC-357.**
   The welcome-email failure paths now log `{ userId: data.id }` only (`:109-112`,
   `:119-121`), with the rule written into the code: *"Never log the user's email address
   here: data.id identifies them for debugging and this line repeats on every delivery
   (VGC-357)"* (`:107-108`). The no-primary-email path at `:86-88` was always id-only.
2. **`src/lib/email.ts` — was open at the start of this run, closed during it.**
   The line was `console.error("Resend error:", res.status, text)`; Resend's error body
   quotes the rejected recipient, so any bad-address failure logged the address to Vercel
   logs. As of now it reads
   `console.error("Resend error:", res.status, redactEmails(text))` (`email.ts:93`),
   backed by a new `src/lib/utils/redact.ts` (`redactEmails` at `:58`, `redactErrorMessage`
   at `:71`), and the two fire-and-forget catches at `:127` and `:225` now pass errors
   through `redactErrorMessage`. This is an **uncommitted working-tree change by a
   concurrent agent** — confirm it survives to a commit before closing VGC-412.

**So VGC-412 is accurate as filed and should close once (2) lands** — but see S-2: the same
PII class has a third, un-ticketed sink that the ticket does not cover.

---

## 3. S-2 (NEW) — the PostHog webhook publishes a user's email to Discord and Linear

`src/app/api/webhooks/posthog/route.ts:301, 354, 420`

```
301:  const personEmail = toText(personProps.email, 320) || "anonymous";
354:  const description = buildDescription(event, personEmail, personId, timestamp, properties, timeline);
420:  description: `**${title}**\n\n[View in Linear](${issue.url})\n\n**Event:** \`${event}\`\n**User:** ${personEmail}\n**Page:** …`
```

The handler itself is correctly authenticated — `x-posthog-token` compared with
`timingSafeEqual` after a length check, fail-closed when `POSTHOG_WEBHOOK_SECRET` is unset
(`:274-285`). That is not the problem. The problem is what it does with a verified payload:
every auto-triaged front-end exception carries the affected user's **email address** into

- the **Linear issue description** (`:354`), and
- a **Discord embed posted to #builds** (`:420`).

This is strictly worse than the VGC-412 lines it sits beside. A Vercel log line is
access-controlled and ages out; a Discord channel message is durable, searchable by
everyone in the channel, and syndicated to every integration and bot in that guild, and a
Linear ticket body is visible to every workspace member and to every agent that reads the
board.

**Exploit scenario — honestly, there isn't an external one.** No attacker triggers this;
the route needs the shared secret. The realistic harm is disclosure to a wider audience
than intended: a user hits a JS exception, and their email lands in a chat channel. The
exposure scales with how many people are in #builds and how long its history is retained.
It is a privacy defect, not an attack path, and I would rate it P2 purely because the sink
is durable and multi-party.

**Fix:** the handler already has `personId` and passes it alongside (`:354`). Drop
`personEmail` from both sinks, or reduce it with the `redactEmails()` helper that just
landed in `src/lib/utils/redact.ts` — the masked form is enough to recognise a repeat
reporter and not enough to contact or identify them. The `|| "anonymous"` fallback shows
the field is already optional to the flow.

---

## 4. `npm audit` — 27 advisories, and what actually reaches production

```
critical  2
high      4
moderate 21
low       0
total    27
```

### Every CRITICAL / HIGH, with a reachability verdict

Dependents resolved from `package-lock.json` directly, not from `npm ls` (which collapses
hoisted entries).

| Package | Installed | Sev | Advisory | In prod tree? | Reachable? | Fix in range? |
|---|---|---|---|---|---|---|
| `cross-spawn` | 7.0.6 | **CRITICAL** | GHSA-ghv9-86vm-4v8m (<7.1.0), plus GHSA-w3gc-668g-rf8f high cvss 8.1 (<7.1.1) | **Yes** — `@vercel/oidc` → `@vercel/cli-exec` → `execa`; also `eslint`, `start-server-and-test` (dev) | **No.** All three advisories are *Windows-only* command/argument injection when spawning a batch file or a non-plain command name. Production is Vercel's Linux runtime, and no route spawns a process. Local tooling on a Windows dev box is the only surface, and the spawned command names there are hardcoded | **Yes** — `fixAvailable: true`, 7.1.1, semver-compatible |
| `vite` | 8.3.5 | **CRITICAL** | GHSA-p4f5-76q4-ffq7 — network-exposed dev server RCE | No — dev only (`vitest`, `@vitest/mocker`) | **No.** `next dev` does not use Vite; vitest's server is only exposed if someone runs it bound to a public interface | **Yes** — 8.3.7, in-range |
| `dompurify` | 3.4.17 | **HIGH** | GHSA-hrxw-jjj6-2g2j (<3.5.0) — `SAFE_FOR_TEMPLATES` bypass | **Yes** — `jspdf`, `posthog-js` | **No.** The bypass requires `SAFE_FOR_TEMPLATES: true`. Nothing in `src/` imports DOMPurify (grep for `dompurify`/`DOMPurify`/`SAFE_FOR_TEMPLATES` across `src/` and `scripts/`: zero hits), and there is no `jspdf.html()` call to reach its sanitiser | **Yes** — `fixAvailable: true` |
| `follow-redirects` | 1.16.1 | HIGH | GHSA-mrwp-f3q8-3g9p — cross-realm `sensitiveHeaders` discarded | No — dev only, via `axios` | No | Yes |
| `joi` | 18.3.0 | HIGH | GHSA-4528-x5fx-h6hg — quadratic split in `string().email({multiple:true})` | No — dev only, via `wait-on` ← `start-server-and-test` | No. Nothing validates email with joi | Yes |
| `systeminformation` | 5.33.1 | HIGH | GHSA-3f7j-7jwc-fxfj — Windows command injection in `services()` | No — dev only, via `cypress` | No | Yes |

**Verdict: zero High/Critical advisories reach production request handling.** The two
criticals are both in-range one-line fixes (`npm audit fix` resolves both without a major
bump), so take them for hygiene and to stop the board re-litigating them — not because
either is exploitable here.

### The 21 moderates, grouped

- **OpenTelemetry (8 packages)** — `@opentelemetry/core` <2.8.0 unbounded memory in W3C
  Baggage propagation, cascading through `resources`, `sdk-logs`, `sdk-metrics`,
  `sdk-trace-base`, `otlp-transformer`, `otlp-exporter-base`,
  `exporter-logs-otlp-http`. **PROD** (`src/instrumentation.ts` PostHog log export). Not
  reachable: the exporter is outbound-only and we never propagate inbound Baggage headers.
  The advertised fix is `isSemVerMajor: true` (0.303.0 / 3.2.0) — a deliberate upgrade, not
  an `audit fix`.
- **typescript-eslint (6 packages) + `minimatch`** — dev only, tooling.
- **`cheerio` / `cheerio-select` / `css-select` / `css-what`** — PROD, and used on a real
  server path: `src/lib/import/limitless.ts:20` parses Limitless HTML with
  `load(html)`. The three `css-what` advisories are all selector-parser issues
  (scope-escape, call-stack overflow). Every selector in that file is a **hardcoded
  literal** (`.teamlist-pokemon .pkmn`, `.details .item`, `.moves li` — `limitless.ts:21-32`);
  no user input reaches a selector, so none of the three is reachable. Note the advertised
  fix is `cheerio@0.22.0` — a *downgrade* across a major. Do not take it.
- **`protobufjs` <=7.6.5** — PROD via `@opentelemetry/otlp-transformer`. Decoding
  advisories; we only encode outbound. Not reachable.
- **`semver`** ReDoS (4 copies, incl. `sharp`'s) — range *parsing*, build-time only.

---

## 5. Secret scan — clean

### Working tree

The repo's own gate is in place and passing:

```
node node_modules/vitest/vitest.mjs run src/lib/security/__tests__/no-hardcoded-secrets.test.ts
→ 1 file, 18 tests, all passed (677ms)
```

It is a genuinely good gate — ~17 vendor-prefix rules, an entropy check on the ambiguous
`sk-` shape, a PEM rule that requires a base64 body, and a documented refusal to add a
generic "long hex" rule (which would be unfalsifiable here, since
`src/app/api/discord/route.ts:7` holds a legitimate 64-hex Ed25519 **public** key and
`src/lib/data/__tests__/dex-subset.test.ts` holds SHA-256 fixtures). Its failure output is
file:line only, by design, because it runs in public CI.

I ran an **independent** sweep anyway, over all 1043 tracked files, for
`sk_live_` / `sk_test_` / `pk_live_` / `rk_live_` / `lin_api_` / `whsec_` / `re_` / `phx_` /
`AKIA` / `ghp_` / `github_pat_` / `xoxb-` / `xoxp-` / `AIza` / `postgres(ql)://user:pass@` /
`redis://user:pass@` / Discord webhook URLs / PEM banners, then classified every hit by
**shape only** (prefix, total length, entropy of the tail, placeholder context) without
ever printing a value.

Result: **no credential.** Every hit falls into one of three buckets:

- **Bare prefixes in prose** — total length equals the prefix length, i.e. the literal
  string `sk_live_` written in a rule list or an audit note. All of
  `.swarm/c4-security-*.md`, `.swarm/conflicts.md`, `.swarm/r-clerk-webhook-18-05-26.md`,
  `docs/STRIPE_PAID_REPORTS_ARCHITECTURE.md`, `scripts/gate-env.mjs`, and the gate test's
  own `RULES` array.
- **Test fixtures** — `whsec_test_…` in `webhooks/clerk/__tests__` (25 chars, tail entropy
  2.87; the gate's `whsec_` rule excludes `_` from the body so it cannot match), plus
  fixtures in `webhooks/posthog/__tests__/route.test.ts:257` and
  `src/lib/api/__tests__/search-vector.test.ts:6`.
- **`.env.example:10`** — the one hit my scanner rated "non-placeholder context". Inspected
  structurally, redacted: `postgresql://user:<8 lowercase letters>@host/database?sslmode=require`
  — user is literally `user`, host literally `host`, database literally `database`, and the
  password is a single dictionary word. A placeholder. This is also exactly the case the
  gate's `postgres-connection-string` rule deliberately exempts via its
  `verify: !/^[A-Za-z]+$/` dictionary-password check.

`.swarm/`, `docs/` and test fixtures were all **included** in both sweeps, per the gate's
own stated scope rule (those are where a real value gets pasted by accident).

### `.env` hygiene

- `git ls-files | grep -iE '\.env|secret|credential|\.pem|key'` → `.env.example` and two
  filename-only matches (an audit note, the gate test). **No `.env*` with real values is
  tracked.**
- `.gitignore:34` `.env*` with `:35` `!.env.example`, reinforced by `:51` `.env*.local`.
  `git check-ignore -v` confirms `.env`, `.env.local` and `.env.production` are all ignored.
- Only `.env.example` exists on disk in the repo root (this container has no `.env.local`;
  credentials arrive as env vars, per CLAUDE.md).
- History: not re-swept. The Nov 2026 full-blob enumeration found exactly one credential
  (the Discord webhook from `5da513a`, since confirmed dead — Discord returns "Unknown
  Webhook"), and a history leak needs rotation, not a red test. Re-deriving it nightly is
  waste.

---

## 6. OWASP pass over `src/app/api/**` — 59 handlers

### Authorization / IDOR — the section that matters, and it holds

`src/lib/collaboration-access.ts` is used as the canonical helper, and I found **no route
that hand-rolls an editor check or omits one**:

- `collaborationAccess(id)` — `changelog/[shareId]`, `collaboration/[id]`,
  `comments/[shareId]/[commentId]`, `share/[id]/collaborators` (GET).
- `hasEditorAccess` — `sync/[id]:70` (and re-checked **inside the poll loop** at `:125`,
  which is the right call: a revoke mid-stream must terminate it).
- `isAcceptedCollaborator` — `team-graphic/route.tsx:90`, for routes that already loaded
  the share row.
- `hasPendingInvite` — `user/collaborations:92`, correctly joining `shares` so an invite to
  a soft-deleted report cannot be accepted.

Every id-bearing mutating route carries its ownership predicate **in the SQL**, which is the
property that actually matters — re-verified this run on
`user/reports/[shareId]` (PATCH `:45,62,89`; DELETE `:148,164`),
`user/collections/[id]:22`, `share/[id]/collaborators` (owner-only on POST `:84`,
PATCH `:167`, DELETE `:197`), `comments/[shareId]:55,133`, `comments/flag:49`,
`views/[shareId]:46,51`, `user/collaborations:99,108`.

Two spots worth naming as *correct*, because they are the easy places to get wrong:

- `share/[id]/collaborators` POST resolves the invitee's display name from **Clerk**
  (`:104-112`), not from the request body — so an owner cannot inject an arbitrary
  collaborator name. A `clerkClient.users.getUser` miss returns 404.
- `team-graphic/route.tsx:55-96` reimplements the `/s/{id}` visibility rules rather than
  trusting the id, returns **404 and never 403** so the endpoint cannot confirm that a
  share id exists, refuses a legacy `?key=` edit token, and varies `Cache-Control` by
  visibility (`:25-31`) so a private PNG never lands in a shared cache. `oembed/route.ts:30`
  is then deliberately *stricter* (`is_public = TRUE` only) because it publishes that
  graphic as `thumbnail_url` — and the comment at `:24-28` says exactly why. That pair is
  the best-reasoned access control in the codebase.

I specifically checked whether `/api/team-graphic` is a private-field redaction bypass,
since it renders `rows[0].data` straight from the row. It is not:
`src/lib/sharing/team-graphic-image.tsx:2,92-100` runs the data through
`applyPrivateFieldRedaction` before parsing, so the PNG cannot reveal what the report page
hides (today: the held item).

### SQL injection — still zero surface

All 59 handlers use `@neondatabase/serverless` tagged templates. Searches for
`sql.query(`, `sql.unsafe`, and any `SELECT|INSERT|UPDATE|DELETE` followed by string
concatenation return nothing. Three composition patterns that *look* risky and are not:

- `weightedSearchVector` (`src/lib/api/search-vector.ts:22-25`) returns a **tagged-template
  fragment**, interpolated into an outer template — Neon composes these as parameters, and
  all four values are bound.
- `explore/route.ts:97-110` builds `ftsCondition`/`ilikeFallback` as nested `sql` fragments,
  including `reduce` over a species list (`:118,122`). Every user value is a bound parameter.
- `to_tsquery('english', ${tsQuery})` (`explore:98-104`) — `tsQuery` is built by splitting
  the query on `[^\w]+` and appending `:*` (`:84-86`), so no tsquery metacharacter can
  survive. That also rules out the "malformed tsquery → 500" nuisance.

### SSRF — all four remote fetchers are allowlisted

- `/api/sprite` — host **and** path allowlist, `https:` only, port must be empty, encoded
  separators rejected, applied to **every redirect hop** with `redirect: "manual"` and
  `MAX_REDIRECTS = 3` (`:30-36, 113-141`). Also refuses a missing or non-image
  content-type and serves *our own* constant type with `nosniff` (`:24-27, 150-171`) — the
  right answer to the stored-XSS-via-sniffed-body problem, since these bytes are
  same-origin.
- `/api/pokepaste` and `/api/pokebin` — both go through `parseTeamLink`
  (`src/lib/utils/team-links.ts:14-32`), which never reuses the user's string: it extracts
  an id (`[a-z0-9]+` / `[0-9a-f]{16}`) and **rebuilds** the URL on a hardcoded host, then
  fetches with `redirect: "manual"`, a 5 s `AbortSignal.timeout` covering the body read, and
  a 100 KB cap (`readTextCapped`, `:52-68`). Note `pokebin.malaow3.com` is *accepted* by the
  regex but the canonical URL is always rebuilt to `pokebin.com` — fine.
- `/api/import/limitless` — `normalizeLimitlessUrl` (`src/lib/import/limitless.ts:10-17`)
  requires `https:`, `hostname === "limitlessvgc.com"`, empty port, **empty `username` and
  `password`** (userinfo-based host confusion closed), and a path matching
  `^/teams/\d+/?$`; the route fetches with `redirect: "error"` (`route.ts:6`).

The one outbound fetch not held to this standard remains `src/lib/sharing/og-sprite.ts:63-68`
— no `redirect` option, so it follows redirects off `play.pokemonshowdown.com`. Carried
over from 14 Dec as M-2, **not re-filed**; the URL is built from `resolveSlug(species)` on a
hardcoded `BASE`, so an attacker controls only a path segment, and the response must pass a
PNG magic-byte check (`isPng`, `:33-35`) and a 512 KB cap before it is used.

### Privileged endpoints — all secret-gated, timing-safe, fail-closed

Every one of them routes through `verifyBearer` (`src/lib/auth/verify-bearer.ts:15-27`),
which returns false on a missing header, a non-`Bearer` prefix, **an unset env var**, or a
length mismatch, and otherwise uses `crypto.timingSafeEqual`:

`cron/daily-ops:286`, `cron/weekly-digest:215`, `cron/posthog-errors:181`,
`cron/weekly-report:131`, `cleanup:191` (+ a separate `CLEANUP_SECRET` DELETE at `:215`),
`keep-alive:12` — via `isCronAuthorized`; `bot:55` (`CRON_SECRET`), `migrate:27`
(`MIGRATE_SECRET`), `setup:15-16` (either). All five `vercel.json` cron paths are covered,
and the schedules are daily/weekly as CLAUDE.md requires.

`POST /api/migrate` deserves a specific note because it is the scariest route in the repo
(it rewrites every `shares.data` row): it is bearer-gated at `:27` before any DB access, the
secret is no longer accepted in the JSON body, and its error path returns a bare
`"Migration failed"` (`:103`).

### Webhook signature verification

- **Clerk** (`webhooks/clerk`) — `verifyWebhook` from `@clerk/nextjs/webhooks`, with the
  handler refusing outright when `CLERK_WEBHOOK_SIGNING_SECRET` is unset (`:32-36`) and
  svix-id replay dedupe through Redis (`:63-75`). The fail-*open* dedupe there is
  deliberate and justified at `:49-62` (a 200 is final; an Upstash blip must not
  permanently drop a welcome email) — that is the Clerk half of VGC-390 and must not be
  "fixed" by flipping the helper's default.
- **PostHog** (`webhooks/posthog:274-285`) — `timingSafeEqual` on `x-posthog-token` after a
  length check, fail-closed on an unset secret. Clean, apart from S-2 above.
- **Discord** (`api/discord`) — Ed25519 `nacl.sign.detached.verify` over
  `timestamp + rawBody` (`:91-102`), a 60 s freshness window closing the replay hole
  (`:15, 104+`), and — the part that is easy to miss — mutating commands (`approve`,
  `reject`) gated on an explicit `DISCORD_ADMIN_USER_IDS`/`DISCORD_ADMIN_ROLE_IDS`
  allowlist that **fails closed when unconfigured** (`:45-66`), because a valid signature
  proves the request came from Discord but says nothing about who typed the command. The
  hardcoded `DISCORD_PUBLIC_KEY` at `:7` is a published verification key, not a credential.

### Input validation, rate limiting, XSS, errors

- **`readJsonBody`** is used across the mutating routes; `user/collaborations:75` now uses
  it with `ShareIdSchema` (`:13`), which closes the two §6 items from the 14 Dec report.
  The only remaining raw `await request.json()` in `src/app/api/**` is
  `webhooks/posthog:288`, into `unknown`, immediately narrowed by `isRecord` — correct.
- **`apiGuard`** (`src/lib/security/api-guard.ts`) covers 45 of 59 handlers; the rest are
  the secret-gated set plus `feedback`, which applies a stricter per-*user* limit directly.
  The body-size path is right where it is easy to be wrong: `Content-Length` is treated as a
  cheap reject only, and the real cap is enforced on bytes read off the wire, with the
  consumed body re-attached so downstream `request.json()` still works (`:52-73, 89-141`).
- **XSS**: three `dangerouslySetInnerHTML` sites, all safe —
  `src/components/seo/JsonLd.tsx:9` escapes `<` before serialising (and that is the only
  sink user-controlled creator names reach), `src/app/layout.tsx:97` is a static
  theme-bootstrap script with no user interpolation, and `src/app/changelog/data.ts:364` is
  a grep artefact (the phrase appears in release-note prose).
- **Error messages**: no handler returns `e.message`, `String(e)` or a stack. Searches for
  those shapes inside a `NextResponse.json({ error: … })` return nothing. The only
  interpolated error strings are upstream HTTP status codes
  (`pokepaste/route.ts:65,181`), which leak nothing.
- **Open redirects**: the sole `NextResponse.redirect` is `src/proxy.ts:75`, to a hardcoded
  `CANONICAL_HOST`.
- **Guest shares** (`quick-share`, `quick-share/[id]/claim`) are built properly:
  `randomBytes(32)` owner token in an `httpOnly`/`sameSite=lax`/`secure` cookie, SHA-256 at
  rest, `timingSafeEqual` comparison (`src/lib/sharing/quick-share.ts:12-17`), and the claim
  is a single atomic `WITH claimed AS (UPDATE … WHERE claimed_share_id IS NULL …) INSERT`
  so only one caller can win (`claim/route.ts:34-41`).

### Carried over from 14 Dec, re-verified unchanged, deliberately **not** re-filed

`match-log` POST takes an unvalidated `shareId` (self-only pollution); `/api/sprite` is
exempt from `src/proxy.ts:19-28`; `getClientIp`'s fingerprint fallback is attacker-rotatable
but unreachable on Vercel; anonymous comments accept an arbitrary `displayName` (escaped, so
impersonation not XSS); view counts are inflatable via a client-supplied `sessionId`;
`user/export` has no rate limit; `src/proxy.ts` CSRF validation is unreachable for
application routes (L-1). None has regressed.

---

## 7. Recommendations, ranked by exploitability × impact

These are written to be filed as Linear Backlog tickets as-is.

1. **Commit and verify the VGC-411 fix, then handle the production database by hand.** The
   code fix landed in the working tree during this run and I reviewed it as correct (see
   §2). Two things still need doing, and neither is in the diff:
   (a) get it through `npm run check` and committed — it is currently uncommitted at
   `9667a5f`, so a lost working tree loses the fix;
   (b) **the unique index will not create itself on a database that already holds a
   collision.** `ensureTable()` catches that failure and logs the colliding `LOWER(name)`
   keys (`src/lib/db.ts:144-156`), by design. So after deploying, run `GET /api/setup`, read
   the log for a `VGC-411:` line, and resolve any listed duplicate pair by hand. Until the
   index exists the write path still blocks the takeover on its own, but the
   concurrent-claim race stays open. Follow-up ticket worth filing separately: refuse a save
   whose `LOWER(name)` matches a `verified_creators` row the caller does not already own,
   which closes the remaining never-saved-profile takeover the `user_id IS NULL` legacy path
   leaves open. **Files:** `src/lib/db.ts`, `src/app/api/user/profile/route.ts`,
   `src/app/api/creator/[name]/route.ts`.

2. **Stop publishing user email addresses to Discord and Linear (S-2, new).** Drop
   `personEmail` from the Linear description (`webhooks/posthog/route.ts:354`) and the
   Discord embed (`:420`), or pass it through the `redactEmails()` helper now in
   `src/lib/utils/redact.ts`. `personId` is already carried alongside and is sufficient for
   triage. File this as the companion to VGC-412 rather than as part of it — different
   sink, different blast radius, and VGC-412's two named sites are both closed.

3. **Confirm the VGC-412 fix lands, then close VGC-412.** The `src/lib/email.ts:93`
   `redactEmails(text)` change and the new `src/lib/utils/redact.ts` were uncommitted
   working-tree edits at the time of this audit. Verify they are committed with a test, then
   close the ticket noting the Clerk half was already closed by VGC-357.

4. **Close VGC-354.** `next@16.4.6`, zero Next.js advisories, no `f3mh`-prefixed advisory
   anywhere in the audit output, and the six routes it names now run on Node. Three audits
   have independently refuted it.

5. **`npm audit fix` for the two in-range criticals.** `cross-spawn` → 7.1.1 and
   `vite` → 8.3.7 are both semver-compatible and resolve 2 critical + 3 high advisories.
   Neither is exploitable here (Windows-only spawn injection; a dev server we never expose),
   so this is hygiene — but it is a one-line change that stops the board re-opening the
   question. **Explicitly do not** take the advertised fixes for `cheerio` (a major
   *downgrade* to 0.22.0) or the OpenTelemetry set (`isSemVerMajor: true`); the OTel upgrade
   deserves its own ticket, and the `css-what` advisories are unreachable because every
   selector in `src/lib/import/limitless.ts` is a hardcoded literal.

6. **Remove `'unsafe-inline'` from the production `script-src` (S-4).** `next.config.ts:9-23`
   includes it unconditionally; it exists for the inline theme-bootstrap script at
   `src/app/layout.tsx:97`. Give that script a per-request nonce (or a static hash, since its
   content is build-time constant) and drop `'unsafe-inline'` in production only, keeping the
   `development`-gated `'unsafe-eval'` as is. This is **defence in depth, not a live
   vulnerability** — I found no reflected or stored XSS sink to pair it with, and the one
   user-controlled path to `dangerouslySetInnerHTML` (`JsonLd.tsx`) escapes `<`. It is worth
   doing precisely because it is the mitigation that would contain the *next* XSS bug.

7. **Decide whether `POST /api/pokepaste` should be unauthenticated (S-6, S-7).** It is a
   write proxy: any anonymous caller can create pastes on pokepast.es from our server's IP,
   20/min per client IP, up to 50 KB each (`pokepaste/route.ts:119-158`). That is a
   reputational-abuse vector against a third party we depend on, with our IP as the
   attribution. Consider requiring a signed-in user (the feature is "export my report"), or
   at least a much tighter per-IP daily cap like the one `quick-share` already applies
   (`quick-share/route.ts:12`). While in the file: `:162-168` returns the upstream
   `Location` header verbatim to the client as `url`, so a pokepast.es misconfiguration
   would be reflected as a link we vouch for — validate it against `https://pokepast.es/`
   before returning it.
