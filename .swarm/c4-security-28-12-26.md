# C4 — Security audit, 28 Dec 2026

Read-only. Base: `swarm-nightly-2026-12-28`, cut from `main` @ `5a97c95`.
Scope: `npm audit` reachability, hardcoded-secret scan (tracked tree, plus an independent
scanner with 18 shapes the repo guard does not carry), OWASP review of all 58
`src/app/api/**` handlers, `src/proxy.ts` allow/deny logic.

**No repo file was edited except this report. No `npm audit fix`, no dependency change, no
commit, no build, no outbound probe of any live host.**

Prior reports read first: `.swarm/c4-security-14-12-26.md`, `.swarm/c4-security-07-12-26.md`
(plus `-30-11-26` and `-23-11-26` for the VGC-354 history). Every finding below is marked
**NEW** or **STILL-UNFIXED**; items the prior reports recorded as fixed were spot-checked and
are not restated.

---

## 0. Headline

**No P0. No hardcoded secret anywhere in the tracked tree.** The repo guard passes (18/18), and
an independent scan with shapes the guard lacks turned up zero credentials — every high-entropy
hit is a public key, a test fixture, or an alphabet constant (§2).

The worst thing on the tree is a **carry-over**: the verified-creator page takeover via name
casing (14 Dec H-1) is **still completely unfixed** — no unique index on `LOWER(name)` was ever
added, `creator_profiles.name` is still a case-sensitive `TEXT PRIMARY KEY`, and every read
still matches `LOWER(name)`.

Two genuinely new things: `.swarm/tickets-14-12-26/*.md` **got committed with a PostHog
per-user `distinct_id` in them** — exactly what the 14 Dec report warned would happen — and the
`cheerio` advisory set has changed class since 14 Dec, which invalidates the "not reachable,
all selectors are literals" verdict that was recorded for it.

**VGC-354: still stale, still should be closed. Details in §3.1.**

---

## 1. Findings, ranked by exploitability

### H-1 — Verified-creator page takeover via name casing — **STILL UNFIXED**

`src/lib/db.ts:107-108` · `src/app/api/user/profile/route.ts:99-121` ·
`src/app/api/creator/[name]/route.ts:64-78`

Re-verified line by line against the 14 Dec report. Nothing changed:

- `creator_profiles` is still `CREATE TABLE … ( name TEXT PRIMARY KEY, … )` (`db.ts:107-108`).
  A `TEXT PRIMARY KEY` is **case-sensitive**, so `"Manraj"` and `"MANRAJ"` are two distinct
  rows and `ON CONFLICT (name)` never fires between them.
- `ls src/lib/db/migrations/` shows only `add-creator-profile-user-id.sql`,
  `add-unlisted-column.sql`, `drop-species-column.sql`. **There is no unique index on
  `LOWER(name)`** — the fix the 14 Dec report proposed was never written, in `ensureTable()`
  or as a migration.
- The VGC-253 ownership guard is intact (`profile/route.ts:113`,
  `WHERE creator_profiles.user_id IS NULL OR creator_profiles.user_id = ${user.id}`, 409 on
  zero rows) but it is **never evaluated** in the attack, because the attacker's `INSERT` does
  not conflict — it creates a second row at a different casing.
- The public read still selects
  `WHERE LOWER(name) = ${creatorName.toLowerCase()} ORDER BY (user_id IS NULL), name LIMIT 1`
  (`creator/[name]/route.ts:71-78`). Both rows match; both are claimed, so the first sort key
  ties and **`ORDER BY name` decides** — the attacker picks a casing that sorts first.
- The verified badge is resolved independently against `verified_creators` on `LOWER(name)`
  (`creator/[name]/route.ts:65`, same shape at `explore/route.ts:285-287` and
  `spotlight/route.ts:51`), so it renders over the attacker's row.

Impact unchanged: attacker-controlled `bio`, `twitter`, `discord`, `youtube`, `avatarUrl`
under a **verified badge on the production domain**. Authenticated, no tooling, minutes.
Secondary path, no casing trick needed: a `verified_creators` name that has never saved a
profile has no row at all, so the first claim is unconditional.

**Fix:** one identity key, case-insensitive. Add
`CREATE UNIQUE INDEX creator_profiles_name_lower_idx ON creator_profiles (LOWER(name))` as a
migration (after a one-off collapse of existing case-variant rows), and change the upsert's
conflict target to that index so the conflict target and the read key are the same thing.
Cheap partial, shippable tonight: in `profile/route.ts`, refuse any save whose `LOWER(name)`
matches a `verified_creators` row the caller does not already own.

**Do not re-file as new** — this is the 14 Dec H-1 verbatim. If it was ticketed, the ticket is
not done; if it was not, it is ticket candidate #1 in §6.

---

### M-1 — The `cheerio` parser stack's advisories changed class, and there is now **no in-range fix** — **NEW**

`src/lib/import/limitless.ts:1,20,52,53,55` · `src/app/api/import/limitless/route.ts:6-23`

The 14 Dec report dispositioned the cheerio family as "not reachable: all three advisories are
about *selector* input, and every selector in `limitless.ts` is a hardcoded literal". **That
reasoning no longer covers the advisory set.** Tonight's `npm audit` carries six **`domutils`**
advisories and one **`parse5`** advisory that did not exist on 14 Dec, and they are about the
*document*, not the selector:

| advisory | what it needs |
|---|---|
| `GHSA-42h4-gpjh-8xhf` (high) | many nodes in a deep/wide document → CPU blowup in `removeSubsets()` |
| `GHSA-67qx-9g9r-35qr` (high) | nested feed items multiply media objects in `getFeed()` |
| `GHSA-f3vc-4w2g-4762` (mod) | deeply nested document overflows the call stack **during text extraction** |
| `GHSA-5pwf-qwq7-cwxj` (mod) | deep nesting overflows the stack in `findOne()` / `existsOne()` |
| `GHSA-qx47-vpjg-465w` (mod) | deep nesting makes `find()`/`findAll()` quadratic |
| `GHSA-pvqx-4ghw-x6gp` (mod) | comparing positions of deep nodes is quadratic |
| `parse5` `GHSA-wp8c-jm64-5g84` (high) | DoS via incorrect low-surrogate pairing — at parse time |

`parseLimitlessTournament` calls `$("body").text()` (`limitless.ts:55`) and
`$(".infobox").text()` (`:53`) — i.e. exactly the text-extraction and find paths — on HTML
fetched from the network. So the code path **is** reached; what bounds it is the *source*, not
the selectors.

**Actual exploitability: Low**, and the route is otherwise exemplary. `normalizeLimitlessUrl`
(`limitless.ts:10-17`) rejects anything that is not `https://limitlessvgc.com/teams/\d+` with
no port, no userinfo; `fetchPage` uses `redirect: "error"`, an 8 s `AbortSignal.timeout`, and a
hard 2 MB stream cap (`route.ts:6-23`). SSRF is closed and the bytes are capped. Triggering the
DoS needs a hostile or compromised `limitlessvgc.com`, and nesting depth is not something a
Limitless user can control through a player or team name. So: real reachability, remote
precondition.

**The dependency conclusion is what matters, and it is new:**

| package | installed | advisory range | real fix | in `package-lock` as |
|---|---|---|---|---|
| `domutils` | 3.2.2 | `<=4.0.2` | **none published** | prod, `cheerio` wants `^3.2.2` |
| `parse5` (under cheerio) | 7.3.0 | `7.0.0 - 8.1.0` | 8.1.1 | prod, `cheerio` pins `^7.x` → **out of range** |
| `css-what` | 6.2.2 | `>=3.0.0 <8.1.0` | 8.1.0 | prod, `css-select` wants `^6` → **out of range** |
| `parse5` (top level) | 8.0.1 | same | 8.1.1 | **dev** (jsdom), `^8` → in range |

npm reports `fixAvailable: true` for several of these and offers **`cheerio@0.22.0`** for the
rest. `0.22.0` is a **major downgrade of a prod dependency** — do not take it. The honest
status is: **no in-range patch exists for the prod cheerio stack today**; `npm update parse5`
fixes only the dev (jsdom) copy.

**Fix:** accept and document, with a watch on `domutils` 4.0.3+ / `cheerio` bumping its
`parse5` floor to `^8.1.1`. If you want belt-and-braces now, lower `fetchPage`'s 2 MB cap for
the tournament page (it only needs an infobox and a heading) and wrap the two
`parseLimitless*` calls so a `RangeError` from a stack overflow returns a 502 rather than a
500 — both are one-liners in `src/lib/import/limitless.ts`.

---

### M-2 — PostHog per-user `distinct_id` is now committed to the repo — **NEW (predicted on 14 Dec, now real)**

`.swarm/tickets-14-12-26/VGC-385.md:24-25` · `-386:24-25` · `-387:24-25` · `-388:24-25` ·
`-389:24-25` · `-404:26-27` · `-405:26-27` — committed in **`5077d8d`**
("swarm: research notes, drafts, triage and rejection log 14-12-26").

The 14 Dec report flagged these files while they were still *untracked* and said: strip
`token` and `distinct_id`, or gitignore `.swarm/tickets-*/`, **before any commit**. Neither
happened. `.swarm/` is tracked (333 files), `.gitignore` has no `swarm` entry, and the files
were committed as-is.

- The `token` line is `phc_…`, the PostHog **project** token — public by design, it ships in
  `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` and in `src/instrumentation.ts:28`. **Not a credential.**
- The `distinct_id` line is a **UUID identifying one real end user's PostHog device/profile**.
  That is pseudonymous PII, and `src/components/seo/JsonLd.tsx` (`OrganizationJsonLd`,
  `sameAs: ["https://github.com/MSS23/VGC-Team-Report"]`) confirms this repo is public. It is
  in git history permanently.

Values deliberately not reproduced here; shape and `file:line` only.

**Fix:** (a) `git rm --cached` is not enough — strip the lines in a follow-up commit so the tip
is clean, and accept that history retains them (a single pseudonymous device id is not worth a
history rewrite on a shallow clone; say so in the ticket rather than leaving it ambiguous);
(b) add `.swarm/tickets-*/` to `.gitignore`; (c) strip `token` and `distinct_id` in whatever
generates these ticket bodies, so the next batch cannot repeat it.

---

### M-3 — `/api/explore` builds an unbounded number of SQL clauses from one query string — **NEW**

`src/app/api/explore/route.ts:26-35, 81-85, 116-123, 150-152`

Nothing caps the size of the filter inputs:

- `q` (`:26`) has **no maximum length**. At `:83-85` it is split on `[^\w]+` and every word
  becomes a `w:*` term joined with ` & ` → a single request can hand `to_tsquery` thousands of
  prefix-match terms against the `search_vector` GIN index (`:106`). Injection is impossible
  (the split strips every tsquery metacharacter — the 07 Dec report is right about that), but
  cost is not bounded.
- `species` (`:33`) and `excludeSpecies` (`:34`) are `split(",")` with **no cap on the number
  of entries**, then `reduce`d into one `AND s.data->>'paste' ILIKE '%…%'` clause each
  (`:116-118`) and one `NOT ILIKE` each (`:120-123`). 500 comma-separated values ⇒ 500
  unindexable `ILIKE` predicates over the `shares` JSONB on **every public row**.
- `archetype` (`:150-152`) is likewise uncapped into a `?|` array.

Rate limit is 30/min/IP (`:19`) and `getClientIp` is spoof-resistant
(`src/lib/security/input-validation.ts:40-80`, right-most XFF only), so this is not a trivial
flood — but each request can be made arbitrarily expensive, and the DB is a **512 MB Neon free
tier**. The `?following=1` and `sort=newest|updated` paths skip the cache entirely (`:41`), so
the expensive shape is also the uncacheable one.

**Fix:** four clamps next to the existing `limit` clamp at `:26` —
`q.slice(0, 100)`, and `.slice(0, 10)` on each of `speciesList`, `excludeSpeciesList` and the
archetype array. Add a vitest beside the route asserting a 200-term `q` and a 200-entry
`species` list are truncated.

---

### M-4 — `og-sprite` still follows redirects off the allowlisted host — **STILL UNFIXED**

`src/lib/sharing/og-sprite.ts:64-70`

Unchanged from 14 Dec M-2. `fetchSprite` is still a bare `fetch` with default
redirect-following, while `src/app/api/sprite/route.ts:117` re-checks **every hop** against
`rejectTarget()` (`:30-36`: https only, host allowlist, `/sprites/` prefix, no encoded
separators) with `MAX_REDIRECTS = 3`. Same upstream host, two different policies.

Still bounded the same way: the URL is a hardcoded `BASE` plus a `toSlug()`-collapsed slug
(`[a-z0-9-]` only), and the response must pass `isPng()` magic bytes and the size cap before it
becomes a data URL. Needs a hostile Showdown CDN to matter.

**Fix:** one line — `redirect: "manual"` on `og-sprite.ts:65`, then either drop the redirect or
re-validate the `Location` with the same predicate the route uses. Better: export
`rejectTarget` from the sprite route and have both call it.

---

### M-5 — Resend's error body is logged, and it echoes the rejected recipient — **STILL UNFIXED (moved)**

`src/lib/email.ts:89`: `console.error("Resend error:", res.status, text);`

The Clerk half of 14 Dec M-1 **is fixed** — `src/app/api/webhooks/clerk/route.ts` no longer
logs `primaryEmail.email_address` anywhere (verified: the only `email_address` references left
are the type and the `to:` field at `:93`). This half is not: on a bad-address rejection the
Resend API response body contains the address, and the whole body goes to Vercel logs. The line
moved from `:67` to `:89`; the finding is the same.

**Fix:** log `res.status` and a fixed message, or `text.slice(0, 120)` after stripping
anything matching an address. `src/lib/discord-webhook.ts` already does the equivalent via
`redactWebhookUrl()` — same pattern.

---

### M-6 — An Upstash outage becomes a 500 on every rate-limited route — **STILL UNFIXED**

`src/lib/rate-limit.ts:72-78`

Unchanged from 14 Dec M-3. `await limiter.limit(key)` has no `try/catch`, so an Upstash error
propagates into each route's catch-all and becomes a 500. The in-memory fallback at `:77` is
only reached when the env vars are **absent**, never on a live failure. Fails closed, which is
the right security direction, but it is an availability cliff across most of the API.

Note the contrast now visible one file over: `src/lib/cache.ts:75-95` **was** fixed for this
exact class of problem — `cacheSetIfAbsentResult` now returns a four-way
`"acquired" | "exists" | "error" | "unconfigured"` and the docblock at `:57-73` names VGC-390.
**VGC-390 is done.** `rate-limit.ts` never got the same treatment.

**Fix:** wrap the Upstash branch; on throw, fall through to `isRateLimitedInMemory` so the
limit is still enforced per-instance.

---

### L-1 — `proxy.ts`'s matcher excludes by **prefix** while the body excludes by exact path — **NEW**

`src/proxy.ts:144-161` (matcher) vs `:14-29` (body early-returns)

The body uses exact equality — `pathname === '/api/discord'` (`:14`), `pathname === '/api/sprite'`
(`:28`). The matcher does not:

```
'/((?!_next|api/discord|api/sprite|manifest\\.json|[^?]*\\.(?:…)).*)'
```

The lookahead is a bare prefix test. So `/api/spritesheet`, `/api/sprite-v2`,
`/api/discord-relay` — any future route whose path *starts with* one of those strings — is
excluded from the matcher entirely and ships with **no Clerk, no bot detection, no CORS origin
check, no CSRF and no CORS response headers**, while the body's `===` guards do not fire for it
either. No such route exists today (verified across all 58 handlers), so this is latent, not
live.

It is also precisely the hazard the file already warns about in its own comment at `:88-92`,
about the removed `/api/builder/` CORS exemption: "a pre-authorised prefix that nothing owns
means any future route added under it would silently ship with cross-origin checks disabled."
The matcher has the same defect the comment was written about.

**Fix:** anchor the lookahead so it cannot match a longer path —
`api/discord(?:/|$)|api/sprite(?:/|$)` — or, if Next 16's URL Pattern parser rejects that,
leave the matcher broad and rely only on the exact-match early returns in the body, which
already do the right thing.

---

### L-2 — A third-party API key lives in `localStorage` under a key that is not in `STORAGE_KEYS` — **NEW**

`src/components/input/TeamPhotoImport.tsx:9` (`const KEY_STORAGE = "vgc-gemini-key"`) ·
`src/lib/utils/safe-storage.ts:15-49`

The team-photo import takes the **user's own Google Gemini API key**, and on "Remember on this
device" persists it to `localStorage`. The crypto and transport are fine:
`src/lib/import/team-photo/gemini.ts:103-107` posts straight to
`generativelanguage.googleapis.com` with `redirect: "error"` and the comment "Never forward the
key to another host", the key never reaches our server, and `TeamPhotoError` is documented to
never carry provider text or the key.

The problem is inventory. CLAUDE.md requires every localStorage key to live in
`STORAGE_KEYS`/`STORAGE_KEY_BUILDERS`; `grep -n gemini src/lib/utils/safe-storage.ts` returns
nothing. So the **one** storage key in the app that holds a credential is the one key outside
the registry — invisible to any future "clear my data", sign-out or account-delete sweep that
iterates the registry. (There is no such sweep in production today, which is the only reason
this is Low.) It also survives sign-out as things stand.

**Fix:** add `geminiKey: "vgc-gemini-key"` to `STORAGE_KEYS` and have `TeamPhotoImport.tsx`
reference it (it already imports `readStorage`/`writeStorage`/`removeStorage` from
`safe-storage`, so this is a two-line change), and call `removeStorage` on sign-out.

---

### L-3 — oEmbed advertises an iframe that the site's own headers always block — **NEW**

`src/app/api/oembed/route.ts:45` vs `next.config.ts:82-88, 155` · `src/app/embed/[id]/page.tsx`

`/api/oembed` returns `html: "<iframe src=\"https://pokemonvgcteamreport.com/embed/{id}\" …>"`,
but `next.config.ts` applies `X-Frame-Options: DENY` (`:86-88`) **and**
`frame-ancestors 'none'` (`:155`) to `source: "/(.*)"` — every path, `/embed/*` included. Any
consumer that honours the oEmbed payload (Discord, Slack, Notion, WordPress) renders a blank
frame. The `/embed/[id]` route is therefore dead for its only purpose.

Flagged here rather than left to a feature owner because of how it will get "fixed": the
obvious repair is to exempt `/embed/` from both headers, which is a clickjacking decision.
Worth noting that it is a *safe* one — `src/app/embed/[id]/page.tsx:13` gates on
`is_public = TRUE AND deleted_at IS NULL` and `notFound()`s otherwise, so an exemption exposes
only already-public content, and the page should carry no authenticated controls.

**Fix:** either add an `/embed/:path*` header block that drops `X-Frame-Options` and sets
`frame-ancestors https:` (and keep the page read-only, no Clerk UI), or stop returning `html`
from `/api/oembed` and let `thumbnail_url` carry the unfurl on its own.

---

### L-4 — `/api/user/notifications` turns a bad query string into a 500 — **STILL UNFIXED**

`src/app/api/user/notifications/route.ts:36-37`

Carried from 07 Dec C4-1 and still exactly as described:
`const offset = Number(url.searchParams.get("offset") ?? 0)` is unclamped, so `?offset=-1` and
`?offset=abc` both reach `OFFSET ${offset}` (`:45`) and raise in Postgres. `limit` is clamped
only at the top: `Math.min(Number(…), 100)` passes `-5` and `NaN` straight through.

**Fix:** `Math.max(0, Math.min(Number(…) || 50, 100))` for `limit` and
`Math.max(0, Number(…) || 0)` for `offset`, with a 400 for a non-finite input.

---

### L-5 — 23 mutating routes still pass no `maxBodySize`; `/api/views` takes an unbounded `sessionId` — **STILL UNFIXED**

Carried from 07 Dec C4-2. Only 6 of 29 mutating handlers set a cap (`user/drafts`,
`user/preferences`, `user/push`, `share`, `quick-share`, `collaboration/[id]`). `apiGuard`'s
body-measuring path (`src/lib/security/api-guard.ts:59-73`) is well built — it ignores the
attacker-controlled `Content-Length` as anything but a fast reject and counts real bytes off
the wire — it is just not opted into.

Sharpest instance, and the reason this is still worth a line: `src/app/api/views/[shareId]/route.ts`
has no cap at all, and its body schema is `z.object({ sessionId: z.string().min(1) })` (`:13`)
with **no `max`**. That value is concatenated into a Redis key at `:43`
(`view:${shareId}:${sessionId}`) and used as the PostHog `distinct_id` at `:58`. A multi-megabyte
`sessionId` is accepted, written to Upstash as a key, and emitted as an analytics identity.
(Rotating `sessionId` to inflate view counts was already noted on 14 Dec; the size is the new
half.)

**Fix:** `maxBodySize: 4096` on `views`, `reactions/[shareId]`, `comments/flag` and
`match-log`; `.max(64)` on the `sessionId` fields in `views` and `comments`.

---

### L-6 — the comment-ownership credential still travels in a query string — **STILL UNFIXED**

`src/app/api/comments/[shareId]/route.ts:39-47` · `src/components/social/CommentSection.tsx:56`

The route's own comment (`:39-46`) states the problem and the plan: `sessionId` is "the exact
credential the DELETE handler trusts", must not travel in a query string, the header
`x-session-id` is the preferred transport, and the `?sessionId=` fallback should be deleted
"once components/social/CommentSection.tsx sends the header". `CommentSection.tsx:56` still does
`params.set("sessionId", sessionId)`, so the fallback is still the live path and the credential
is still landing in access logs, CDN logs and browser history.

Credit where due: the GET handler never echoes `session_id` back — it is selected (`:64,72`) but
collapses to a boolean `isOwn` at `:87`. That is the part that would have been severe, and it
is correct.

**Fix:** switch `CommentSection.tsx:56` to the `x-session-id` header (`DoubleTapLikeOverlay.tsx:137`
already does exactly this) and delete the query fallback at `comments/[shareId]/route.ts:47`.

---

### L-7 — `proxy.ts`'s CSRF block is still unreachable for every application route — **STILL UNFIXED**

`src/proxy.ts:97-119`. Re-verified: `:97` already 403s the exact condition `isTrueCrossOrigin`
tests at `:117`, for every path except `/api/discord`, `/api/webhooks/*` and `/api/setup` — and
those three are in `skipsCorsOriginCheck` *and* `/api/discord` returns early at `:15`.
Assurance finding, not a live hole; CORS is doing the work. Either make the layering real or
correct the comment at `:104-109`. Carry-over, do not re-file.

---

### Informational — the PostHog project token in the OTel exporter URL

`src/instrumentation.ts:28` still puts `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` in a query string.
Public by design, ships to every browser — not a leak. Noted only because a query-string
credential lands in exporter error logs. Same verdict as 14 Dec L-2. No ticket.

---

## 2. Secret scan — clean

### 2.1 The repo guard: read and run

`src/lib/security/__tests__/no-hardcoded-secrets.test.ts` — **18/18 pass**
(`node node_modules/vitest/vitest.mjs run src/lib/security/__tests__/no-hardcoded-secrets.test.ts`,
684 ms). This is a genuinely good guard: 20 shape-specific rules, a Shannon-entropy gate, a
placeholder filter whose alternatives are `\b`-anchored (GAP-3), findings that report
`file:line` and **never the matched value**, and a documented refusal to carry a generic
"long hex" rule (because `DISCORD_PUBLIC_KEY` and three SHA-256 fixtures are indistinguishable
from a hex secret by shape). Its own `FAKE` fixtures are assembled from string fragments at
runtime so the scanner cannot flag its own source.

### 2.2 Independent scan — 18 shapes the guard does **not** carry

Ran my own scanner (`git ls-files`, same binary/NUL exclusions) over the whole tracked tree for
shapes absent from `RULES`: `phx_`/`phs_`/`php_`, `rk_live_`, `ck_live_`, `SG.x.y`,
`key-<32hex>`, `GOCSPX-`, Twilio `AC<32hex>`, Discord bot token (`[MNO]…\.…\.…`), `figd_`,
`napi_`, `vercel_…`, `Authorization: Basic <b64>`, bare `Bearer <30+>`, alpha-only secrets
after a secret-named identifier, 40- and 64-char hex, and any 60+ char base64 blob.

**Zero credentials.** Every hit resolved:

| file:line | shape | verdict |
|---|---|---|
| `src/app/api/discord/route.ts:7` | 64-hex | `DISCORD_PUBLIC_KEY` — Discord's **published** Ed25519 verification key, used by `nacl` at `:5`. Not a credential; the guard documents exactly this case. |
| `src/lib/api/ids.ts:3` | 62-char base64-ish | `ALPHANUMERIC`, the id alphabet constant |
| `src/app/api/quick-share/[id]/claim/route.ts:29` | same | a local copy of the same alphabet |
| `src/lib/data/__tests__/dex-subset.test.ts:38,40,42` | 64-hex | SHA-256 fixtures |
| `skills-lock.json:4-33` | 40/64-hex | package integrity digests |
| `src/lib/data/move-names.ts:2`, `scripts/generate-move-names.mjs:4` | 40-hex | generated-from commit sha |
| `src/app/api/cron/posthog-errors/__tests__/route.test.ts:108` | `Bearer …` | the literal string `posthog-personal-key-for-tests` |
| `src/lib/sharing/__tests__/og-sprite.test.ts:19` | 98-char base64 | a PNG fixture |
| `.env.example`, `.planning/**`, `.swarm/**` | assorted | placeholders and prose |

The 2024 incident shape is gone for good: `src/app/api/feedback/route.ts:43` resolves its
webhook through `resolveDiscordWebhook("DISCORD_FEEDBACK_WEBHOOK")`, and
`src/lib/discord-webhook.ts` validates the URL shape, redacts it in all four of its log lines
(`redactWebhookUrl`, `:43`) and carries a `DISCORD_WEBHOOKS_DISABLED` kill switch. No
hardcoded fallback anywhere.

Only tracked env file is `.env.example`. No `.env`, `.env.local`, `*.pem`, `*.key` or
`credentials.json` is tracked.

### 2.3 Shapes the guard would MISS

Ordered by how much this repo would care. None of these is a live leak — they are gaps that
would let the *next* mistake through.

1. **PostHog personal API key (`phx_` / `phs_`) has no prefix rule.** This is the sharpest gap,
   because the repo genuinely holds one: `POSTHOG_PERSONAL_API_KEY` is sent as
   `Authorization: Bearer ${apiKey}` by `src/app/api/cron/posthog-errors/route.ts:56-60` and
   `src/app/api/webhooks/posthog/route.ts:100-104`. The guard deliberately excludes `phc_`
   (public project key) and the docblock says so — but it excluded the whole `ph*_` family in
   the process. Assigned to a `*_API_KEY` identifier it is caught by the generic rule; as a
   **bare string, an array element or a function argument it is invisible**, which is the exact
   hole GAP-7 added seven prefix rules to close. **Fix:** add
   `{ name: "posthog-personal-api-key", pattern: /\bph[xsp]_[A-Za-z0-9_-]{30,}\b/g }`.
2. **`looksHighEntropy` requires a digit** (`if (!/[0-9]/.test(value)) return false`). A
   generated credential that happens to contain no digit is silently whitelisted by every
   `verify`-gated rule — `env-fallback-literal`, `vapid-private-key`,
   `hardcoded-credential-literal`, both connection-string rules. For a 32-char base62 token
   that is ~0.25% of tokens; for anything from an alphabetic alphabet it is 100%. **Fix:**
   require *two of three* character classes rather than mandating digits.
3. **No rule for `GOCSPX-` (Google OAuth client secret), `SG.` (SendGrid), `rk_live_`/`ck_live_`
   (Stripe/Clerk restricted keys), `napi_` (Neon), or a Discord **bot** token.** The last two
   matter most here: `src/lib/db.ts` is Neon and `src/app/api/bot/route.ts:14` reads
   `DISCORD_BOT_TOKEN`. A bare bot token in source today matches nothing.
4. **Upstash's REST token has no shape at all** — it is unprefixed base64, so only the generic
   identifier rule can see it. Unfixable by a prefix rule; worth a comment in the file so the
   next auditor does not re-derive it.
5. **Nothing automatically runs the guard.** `.github/workflows/ci.yml` is `workflow_dispatch`
   only. The guard is a vitest test, so it runs in `npm run check` — which is the real gate per
   CLAUDE.md, and the `verification-gate` subagent runs it before every commit. So the coverage
   is real, but it is *procedural*: a commit made outside that flow is ungated. Noting the fact,
   not proposing a CI change (that is a deliberate project decision, documented in `ci.yml:1`).

Also worth recording: the guard scans the **tracked working tree only**, by design and with the
reasoning written down (`:16-18`) — a history leak needs rotation, not a red test. The 14 Dec
full-blob history sweep resolved its one `lin_api_` hit as the guard's own synthetic fixture
pasted into a report and later redacted. I did not repeat that sweep; nothing has changed that
would invalidate it, and `.git/shallow` still means pre-history is outside this clone
(VGC-305 remains a human dashboard action).

---

## 3. `npm audit` — 33 advisories, and what reaches production

`npm audit --json` with `node_modules` installed and the registry reachable.

| severity | count | 14 Dec |
|---|---|---|
| critical | **2** | 1 |
| high | **13** | 4 |
| moderate | **18** | 20 |
| low / info | 0 | 0 |
| **total** | **33** | 25 |

Dependency counts: 204 prod, 625 dev, 129 optional.

### 3.1 VGC-354 — **still stale, still close it**

Asked for plainly, so plainly:

| question | answer |
|---|---|
| Still outstanding? | **No.** Resolved, and has been since 24 Nov. |
| Installed `next`? | **16.4.6** (`node_modules/next/package.json`), declared `"next": "^16.4.6"`. |
| Version that fixes GHSA-f3mh? | **16.4.5.** `GHSA-f3mh-rxg3-f5g2` ("HttpOnly cookie exposure through an internal response header on Edge runtime routes", moderate, CWE-200/201) ranges `16.0.0 – 16.4.4`. 16.4.6 is two patches clear. |
| Genuinely a caret-range patch? | **It was** — `^16.4.3 → 16.4.6` is in-range, no major. But it is **already applied**: commit `6b61e64`, "fix: bump next 16.4.3 -> 16.4.6 (GHSA-f3mh HttpOnly cookie exposure)", `package.json` + `package-lock.json` only, no code change, on this branch. |
| Does `next` appear in tonight's audit? | **No.** Zero advisories against `next` or any Next.js package in all 33 entries. |
| The ticket's "6 edge routes"? | **Wrong, and now 3.** `grep -rn 'runtime = "edge"' src/` returns exactly three: `src/app/opengraph-image.tsx:3`, `src/app/champions/opengraph-image.tsx:3`, `src/app/explore/opengraph-image.tsx:3`. All three are static OG image renders that touch no Clerk session cookie. `/api/sprite` is explicitly `runtime = "nodejs"` (`sprite/route.ts:5`) with the reason in the comment above it. |

So the finding is moot three times over: the version is patched, the advisory is out of range,
and the route class it named has shrunk from 6 to 3 and never touched a cookie.
**Action: close VGC-354 as resolved by `6b61e64`.** This is the fifth consecutive report to say
so (30 Nov, 07 Dec, 14 Dec, the 30 Nov L0 triage, and now). If it is still open, the ticket
hygiene is the actual problem, not the dependency.

### 3.2 Both criticals

**`cross-spawn` 7.0.6 — CRITICAL `GHSA-ghv9-86vm-4v8m`** (+ HIGH `GHSA-m6qr-m48x-3xhh`,
`GHSA-w3gc-668g-rf8f`). Verdict unchanged from 14 Dec and re-verified: **not reachable in
production.** All three are **Windows-only**, production is Vercel Linux, and no application
code spawns a process. Parents are `eslint`, `cypress/execa` and `start-server-and-test/execa`
— plus `@vercel/blob → @vercel/oidc → @vercel/cli-exec → execa`, which the lockfile marks prod
but which no route imports, so it never enters a serverless bundle. Residual is Manraj's
Windows PC during `npm run check`. In-range fix (7.1.1).

**`vite` 8.3.5 — CRITICAL `GHSA-p4f5-76q4-ffq7`, "network-exposed development server permits
remote code execution" — NEW tonight.** **Dev-only**, sole parent `vitest@4.1.12` (lockfile:
`dev`). Vite is never installed as a prod dependency here and `next build` does not use it.
Reachable only if someone runs a Vite dev server bound to a non-loopback interface — which
nothing in `package.json`'s scripts does (`vitest run`, no `--host`). Fix is `8.3.7`, in range
of vitest's `^8` — `npm update vite` would take it. **Dev hygiene, not a production hole.**

### 3.3 The highs

| package | advisory | where | verdict |
|---|---|---|---|
| `domutils` 3.2.2 (6 advisories) | `GHSA-42h4-gpjh-8xhf`, `GHSA-67qx-9g9r-35qr` + 4 moderate | **prod** — `cheerio` → `/api/import/limitless` | **Reachable code path, remote precondition. No published fix.** See §M-1. |
| `parse5` 7.3.0 | `GHSA-wp8c-jm64-5g84` | **prod** — under `cheerio` | Same path. Fix 8.1.1 is **out of cheerio's `^7` range**. See §M-1. |
| `cheerio` / `cheerio-select` / `css-select` | roll-ups of the above | **prod** | npm's offered "fix" is `cheerio@0.22.0`, a **major downgrade** — do not take it. |
| `dompurify` 3.4.17 | `GHSA-hrxw-jjj6-2g2j` (high) + `GHSA-qm7q-q8h9-jg8q` | **prod, browser** — `jspdf` + `posthog-js` | **Not reachable**: both need `SAFE_FOR_TEMPLATES: true`; nothing in `src/` imports or configures DOMPurify (grep: zero hits). `jspdf` pulls it only for `.html()`, which `OTSSheetModal.tsx` and `src/lib/utils/export-report.ts` never call; `posthog-js` uses it for surveys, which `posthog.init` never enables. **Patch anyway** — in-range, prod, browser-shipped. This was 14 Dec's one recommended carve-out and it is **still not done.** |
| `axios` 1.20.0 | `GHSA-6746-99mh-37fc` (high, prototype-polluted unsubscribe), `GHSA-26pv-57r2-4g6r` (SSRF via slash-only baseURL) | **dev** — `start-server-and-test → wait-on → axios` | Dev-only, `npm run test:e2e` only. In-range (1.22.0). NEW tonight. |
| `follow-redirects` 1.16.1 | `GHSA-mrwp-f3q8-3g9p` | **dev** — same chain | Dev-only. |
| `joi` 18.3.0 | `GHSA-4528-x5fx-h6hg` | **dev** — same chain | Dev-only; needs attacker-supplied email input, `wait-on` validates its own CLI options. |
| `systeminformation` 5.33.1 | `GHSA-3f7j-7jwc-fxfj` + 2 | **dev** — `cypress` | Dev-only, Windows-only for the headline. |

### 3.4 The moderates, grouped

- **OpenTelemetry, 8 packages, one root cause** — `@opentelemetry/core` `GHSA-8988-4f7v-96qf`,
  unbounded memory in W3C Baggage propagation. **Prod dependencies, advisory not reachable**:
  `src/instrumentation.ts` wires only `LoggerProvider` + `SimpleLogRecordProcessor` +
  `OTLPLogExporter`. No `TextMapPropagator`, no baggage propagator, nothing parsing an inbound
  `baggage` header. Fix is `isSemVerMajor: true` (`sdk-logs` 0.x → 3.2.0) — a real upgrade, not
  a patch. Unchanged.
- **`protobufjs` 7.6.5** — prod via `@opentelemetry/otlp-transformer`. **Not reachable**: the
  exporter is configured `"Content-Type": "application/json"` (`instrumentation.ts:29-31`) and
  the app only exports, never decodes untrusted protobuf.
- **`css-what` 6.2.2, 3 advisories** — the *selector* ones. Still not reachable: every selector
  in `limitless.ts` is a hardcoded literal (`:21,28-32,36,38,44,53-55,61`), no user input ever
  reaches a selector argument. Fix 8.1.0 is a major, out of `css-select`'s `^6` range.
- **`semver` (4 copies)** — `GHSA-rfgr-cjwv-66j6` ReDoS in range parsing. Three dev
  (`typescript-eslint`, `is-bun-module`, top level). One prod-flagged: `next → sharp → semver@7.8.5`,
  but `sharp` parses only its own build metadata, never user input. NEW tonight, in-range fix.
- **`typescript-eslint` family + `minimatch` (6 packages)** — dev-only, lint toolchain.

### 3.5 Verdict on the npm tickets

**VGC-351 / VGC-248 / VGC-221** (advisory re-scoping, accept-and-document) remain accurate, and
the disposition holds for 31 of 33. Two carve-outs, both small:

1. **`dompurify`** — in-range, prod, browser-shipped HIGH. 14 Dec recommended patching it
   despite finding no reachable call path; nobody did. Still the single cheapest win here.
2. **The cheerio stack is no longer "accept, it's just selectors."** The reasoning on file is
   now out of date (§M-1), and — importantly — **there is no in-range fix to take**, so the
   accept-and-document decision needs its *justification* rewritten rather than its outcome
   changed. Do not let `npm audit fix` near it: it will try to install `cheerio@0.22.0`.

**VGC-354 — close. See §3.1.** **VGC-390 — done, verified fixed (`src/lib/cache.ts:57-95`).**

---

## 4. Webhook signature verification — all three still correct

| endpoint | mechanism | verdict |
|---|---|---|
| `webhooks/linear` | HMAC-SHA256 over the raw body vs `LINEAR_WEBHOOK_SIGNING_SECRET` (legacy `LINEAR_WEBHOOK_SECRET` accepted), length check then `timingSafeEqual`, 400 missing / 401 invalid, fail-closed on a missing secret, plus a 60 s `webhookTimestamp` replay window acknowledged with 200 so a retry cannot drive Linear's auto-disable | **Correct.** The reasoning for 200-on-stale is written out at `:66-80` and is right. |
| `webhooks/clerk` | `verifyWebhook` from `@clerk/nextjs/webhooks` (svix), 400 on failure, `svix-id` idempotency in Redis for 300 s, key released before a retryable send failure (`:117-118`) | **Correct**, and it deliberately opts into the fail-**open** `cacheSetIfAbsentResult` behaviour with the justification at `:49-61` — which is exactly the per-caller choice VGC-390's fix enabled. |
| `webhooks/posthog` | `timingSafeEqual` at `:283` | **Correct.** |

All three are in `proxy.ts`'s `skipsBotDetection` and `skipsCorsOriginCheck` lists (`:37`,
`:93`) — right, since they are server-to-server with non-browser user agents and verify their
own signatures. `/api/discord` returns early at `:15` and verifies Ed25519 via `tweetnacl`
against the published `DISCORD_PUBLIC_KEY`, with a 60 s timestamp window (`:15`).

---

## 5. OWASP review — `src/app/api/**`, 58 handlers

### 5.1 What is solid (checked, not assumed)

- **No SQL injection anywhere.** Every query goes through the Neon tagged template. I grepped
  for `sql.unsafe`, `sql(`…`)`, string-concatenated SQL and interpolated `ORDER BY`/`LIMIT`
  identifiers: the only `.query(` hits are two PGlite test fixtures using `$1` placeholders.
  `explore/route.ts` composes **fragments** (`sql\`AND …\``) rather than strings — every value
  in them is still a bound parameter, including the reduced species clauses. The dynamic sort
  column at `:224` is a `sql\`s.updated_at\`` fragment chosen from a two-value ternary, never
  caller text; `sortParam` is allowlisted at `:28`.
- **Authorization is consistent and uses the shared helpers.** `collaboration/[id]` and
  `changelog/[shareId]` use `collaborationAccess` (400/401/403 in one place); `sync/[id]:70,125`
  uses `hasEditorAccess` (and **re-checks it inside the poll loop**, which is the right call);
  `share/[id]:136`, `share/[id]/fork:96`, `share/[id]/versions:45`,
  `share/[id]/versions/[version]:48` and `comments/[shareId]/[commentId]:43` use
  `isAcceptedCollaborator`/`hasEditorAccess` alongside their own `owner_id` comparison, which is
  the documented contract for routes that already loaded the row. No local re-implementation of
  an editor check. No route trusts a `?key=` edit token — `share/[id]:111-113` says so
  explicitly.
- **IDOR closed on every id-addressed route I checked.** `user/collections/[id]:22` verifies
  ownership before reading items; `user/reports/[shareId]:45,62,89` scopes every statement with
  `owner_id = ${userId}`; `user/analytics` and `user/export` scope all 12 and 9 statements the
  same way. Visibility gates are present and commented where they are load-bearing:
  `oembed:30` is public-only and explains why it must stay ≤ the team-graphic's gate;
  `comments/[shareId]:54-59` gates the thread on a live public report; `embed/[id]/page.tsx:13`
  is public-only; `share/[id]:186-188` 404s anything neither public nor unlisted;
  `share/[id]:75` and `explore:277-283` both withhold fork lineage once the source is
  unpublished, each with the side-channel reasoning written down.
- **`getClientIp` is the right shape** (`input-validation.ts:40-80`): platform headers first,
  then the **right-most** `x-forwarded-for` entry only, with the regression and its two
  consequences (comment-flag dedupe bypass, rate-limit bypass) documented. Rate-limit buckets
  and `comment_flags` dedupe therefore cannot be minted by a forged header.
- **Secrets-gated routes all use `verifyBearer`** (`src/lib/auth/verify-bearer.ts`): equal-length
  check then `timingSafeEqual`, **fails closed when the env var is unset**. Covers `bot:55`,
  `setup:14-19`, `migrate:27`, `cleanup` (via `isCronAuthorized`) and all four crons. `/api/setup`
  additionally refuses when neither `MIGRATE_SECRET` nor `CRON_SECRET` exists (`:9-11`).
- **XSS**: `escapeHtml` is applied at the write boundary for every stored free-text field
  (`user/profile:101,104` bio, `feedback:100-101`, `comments/[shareId]:120-121`) and in every
  email template. The only two `dangerouslySetInnerHTML` sites are safe:
  `JsonLd.tsx:5` does `JSON.stringify(data).replace(/</g, "\\u003c")` — the correct JSON-LD
  hardening, and it handles the `</script>`-in-`creatorName` case the comment names — and
  `layout.tsx:97` is a static theme bootstrap whose only interpolations are
  `STORAGE_KEYS` constants. `src/app/api/sprite/route.ts:17-27` never echoes upstream's
  `Content-Type`, with the sniffed-body-to-stored-XSS reasoning written out.
- **SSRF**: every outbound fetch from a route is host-pinned. `sprite` re-validates **every
  redirect hop** against `rejectTarget` (https, host allowlist, `/sprites/` prefix, no `%2f`/`%5c`),
  `pokepaste` and `pokebin` use `redirect: "manual"` with 5 s timeouts and capped reads,
  `import/limitless` uses `redirect: "error"` behind a strict URL allowlist, `gemini.ts` uses
  `redirect: "error"`. The one exception is `og-sprite.ts:65` — §M-4. Both PostHog hosts are
  built from `NEXT_PUBLIC_POSTHOG_HOST` with a fixed default, not from the payload.
- **Rate limiting** is present on 54 of 58 handlers; the 4 without it (`bot`, `cleanup`,
  `migrate`, `setup`, plus the crons and webhooks) are all bearer-gated or signature-gated, which
  is the stronger control.
- **`user/search`** is the nicest piece of defensive code in the tree: Clerk's `query` matches
  emails and phone numbers, so every hit is **re-checked** against username/name only
  (`matchesPublicIdentifier`, `:16-25`), which closes the account-existence oracle described in
  the docblock. Authenticated, 20/min, self excluded, 8 results, and the response carries
  `id`/`name`/`imageUrl` only.
- **Over-fetching**: no route returns more than its caller should see. `comments` selects
  `session_id` but collapses it to a boolean `isOwn` (§L-6). `share/[id]` returns `_editToken`
  only inside the owner/collaborator branch. No route returns an email address.

### 5.2 Confirmed fixed since 14 Dec — do not re-report

- **VGC-390 / 14 Dec H-2** — `cacheSetIfAbsentResult` now returns an explicit
  `"unconfigured"` (`src/lib/cache.ts:75-95`), with a docblock (`:57-73`) spelling out that
  Clerk may opt open and PostHog must not. Exactly the fix that was proposed. **Done.**
- **14 Dec M-1, Clerk half** — `src/app/api/webhooks/clerk/route.ts` no longer logs
  `primaryEmail.email_address`. **Done.** (The Resend half is not — §M-5.)

### 5.3 Still-open, carried over unchanged, not re-filed

`og-sprite` redirects (§M-4) · Resend error-body PII (§M-5) · rate-limit 500 on Upstash error
(§M-6) · `notifications` limit/offset (§L-4) · 23 routes without `maxBodySize` (§L-5) ·
comment `sessionId` in the query string (§L-6) · unreachable CSRF block (§L-7) · view-count
inflation via rotated `sessionId` · `apiGuard`'s `requireContentType` defaulting to `false`.

---

## 6. Ticket candidates (max 3, NEW only)

Deliberately excludes everything already ticketed or already carried: **VGC-354 is not here**
(close it, §3.1), nor is H-1 (it is the 14 Dec finding unchanged — chase the existing ticket;
if there is none, it outranks all three below and should be filed first).

| # | Title | Priority | Confidence | Files |
|---|---|---|---|---|
| 1 | **PostHog per-user `distinct_id` was committed to the public repo in `.swarm/tickets-14-12-26/*.md`** — strip the `token`/`distinct_id` lines at the tip, gitignore `.swarm/tickets-*/`, and fix the generator so the next batch cannot repeat it | **Medium** | high | `.swarm/tickets-14-12-26/VGC-{385,386,387,388,389,404,405}.md`, `.gitignore` |
| 2 | **`/api/explore` builds an unbounded number of SQL clauses from one query string** — clamp `q` to 100 chars and `species`/`excludeSpecies`/`archetype` to 10 entries each, with a regression test | **Medium** | high | `src/app/api/explore/route.ts:26-35,116-123,150-152` (`conflict_risk: true`) |
| 3 | **Rewrite the cheerio-stack advisory justification and pin against `npm audit fix`** — the advisories are now document-level (`domutils`, `parse5`), not selector-level, `/api/import/limitless` does reach the text-extraction path, and **no in-range fix exists**; npm offers `cheerio@0.22.0`, a major downgrade | **Low** | high | `package.json`, `src/lib/import/limitless.ts`, the VGC-351 risk-acceptance note |

**Also worth a one-line note on the existing guard ticket (VGC-350), not a new ticket:** add a
`ph[xsp]_` rule and relax `looksHighEntropy`'s mandatory-digit requirement to two-of-three
character classes (§2.3 items 1–2).
