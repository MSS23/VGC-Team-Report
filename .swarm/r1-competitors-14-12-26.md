# R1 — Competitor Teardown: Pikalytics & PokePaste, 14 Dec 2026

Agent: R1 (Trend Researcher), overnight swarm. Read-only on `src/`. No outbound sends.

**What is different about this run:** the previous teardown (`r-competitors-26-10-26.md`) closed with *"Zero first-party page reads. Every external claim is a search-index snapshot."* This run got **first-party reads of PokePaste's actual source code** (`server.go`, `database.go`, `paste.tmpl`) via `github.com`, which resolves in this container. That settles eight items the prior report marked LOW or UNVERIFIED and **overturns four of its findings, including the one it called "decisive."**

## Egress reality

`WebFetch` is domain-allowlisted in this container, not open. `pokepast.es`, `www.pikalytics.com` and `www.mintlify.com` all return `getaddrinfo ENOTFOUND` (not a 403 — the host does not resolve for this session). **`github.com` DOES resolve and renders file contents.** `WebSearch` works but is noisy; domain-scoped search (`allowed_domains: ["pikalytics.com"]`) returns usable snippets of Pikalytics' own copy.

**Implication for future swarm runs:** when a competitor is open source, read the repo on GitHub instead of searching about the product. PokePaste's entire behaviour is 5 files. This should be the default method, not a fallback.

Confidence key: **HIGH** = read from source code or this repo · **MEDIUM** = corroborated snippets · **LOW** = single secondary source · **UNVERIFIED** = could not establish.

---

# PART 1 — Prior findings that are now STALE, WRONG, or SHIPPED

Flagged explicitly as requested, because four of these were load-bearing for the prior run's positioning.

## 1.1 OVERTURNED — "Showdown reads PokePaste links natively. **HIGH.** This is the single most important fact about PokePaste."

**This appears to be false.** A Smogon forum feature request asks for pokepaste links to be accepted in the Teambuilder import field and states that bulk pokepaste import **is not currently possible**. Showdown's import is a plain textarea; `sim/TEAMS.md` documents a text format, not a URL fetcher. **MEDIUM-HIGH that no native URL import exists** (negative claim from a feature request, plus no contrary evidence in two queries).

What actually happens, read from `paste.tmpl`: the paste page ships a **Copy control** (`id="team-pasteable"`, handled by `/js/copy.js`). The real loop is *open paste → click Copy → paste into Showdown's import box.* It is a **clipboard** round-trip, not a protocol integration.

**Why this matters enormously:** the prior report concluded PokePaste holds an unassailable structural advantage ("their link is an *input* to the tool players use. Decisive."). It is not structural — it is **one button**, and we do not have it (see 2.4). The moat is habit, not plumbing.

## 1.2 OVERTURNED — "Pikalytics: no 'share my team' primitive, no per-user links. HIGH on absence."

Pikalytics' own team-builder copy (domain-scoped search, corroborated across several format pages and their `/ai/team` mirror) says you can **save a team in your browser, copy it, share it with a link, and export a team image** — the FAQ pitches the image for *"tournament reports, Discord, or social media."* The toolbar carries **Import, Export, and Pokepaste** buttons.

Mechanism (**MEDIUM**, from their `/ai/team` page): share links are **encoded team data in the path** — `/team/[format]/[encoded-team-data]` — opening as a *read-only imported team*, with a sibling **`/image`** route for the team graphic.

So Pikalytics is on our axis, and its architecture is notable: **stateless**. No row, no account, no expiry, no storage cost, infinite permanence. Given Neon's 512MB free tier and the July 2026 447MB `share_versions` incident, that is an architecture worth taking seriously (see Rec 5).

Note this was a *regression* in the prior run: the May-2026 reports correctly listed "Share team via URL. Share team as image."

## 1.3 STALE — "No `robots.ts` and no `llms.txt` found."

Both exist, as static files: `public/robots.txt`, `public/llms.txt`, `public/llms-full.txt`, and `sitemap.ts` explicitly lists `/llms.txt` and `/llms-full.txt` with a comment explaining why. The prior run looked for `src/app/robots.ts`. **HIGH.** Opportunity 3 of the prior report should not be re-opened as written.

## 1.4 SHIPPED — "add a claim flow binding an owner-token share to a Clerk user."

`src/app/api/quick-share/[id]/claim/route.ts` exists and does exactly that: validates the owner-token hash, mints a real share, then `UPDATE quick_shares SET claimed_by = …, claimed_share_id = …, paste = '', expires_at = NULL`. Claim-later is **done**. What remains unshipped from that opportunity is narrower than stated: the 30-day TTL on *unclaimed* links (`src/app/api/quick-share/route.ts:24`) and the mandatory author name (`src/app/api/share/route.ts:171`).

## 1.5 DOWNGRADE — Pikalytics' "0/15 markdown pages resolve, 0/100 markdown score."

The source is a Mintlify third-party audit **computed 2026-05-12 — now ~7 months stale**. Against it: `/ai/team`, `/ai/team/championspreview` and `/ai/pokedex/...` all surface in search with markdown-style `#` headings, i.e. the AI mirror is live and indexed. The audit's own current figures (overall **71/100**, `llms.txt` found at 1 location, ~2,601 chars, `llms-full.txt` present, but **no in-page agent-facing directive** across 13 sampled pages) are **LOW-MEDIUM** and the 0/15 figure should not be re-cited. The "lane is wide open" framing is weaker than claimed.

## 1.6 OVERTURNED — PokePaste has "no identity or authorship" and "no commentary layer."

Read from `database.go` and `paste.tmpl`: the table is `pastes(id, paste, title, author, notes)`. The template renders `title` as `<h1>`, `author` as `<h2>` prefixed `by`, and `notes` as a `<p>` in an `<aside>`. **PokePaste has had a title, an author and a free-text notes field all along.** Our own `src/app/api/pokepaste/route.ts` POST handler sends all four fields, so this was knowable from our own repo. **HIGH.** Our "we add the reasoning layer" differentiation is thinner than the prior report assumed — ours is *structured* (per-mon notes, calcs, matchup plans), theirs is *one textarea*, and that is the honest framing.

---

# PART 2 — PokePaste (pokepast.es), read from source

`github.com/zuils/pokepaste` · BSD-3-Clause · Go v3 rewrite · stdlib + MySQL + Blowfish · **5 commits on `main`** · dev runner `cmd/pokepaste`, configured by `POKEPASTE_DB` and `POKEPASTE_KEY`. All of Part 2 is **HIGH** unless marked.

## 2.1 The data model is four columns and nothing else

```sql
SELECT paste, title, author, notes FROM pastes WHERE id = ?
INSERT INTO pastes(paste, title, author, notes) VALUES(?, ?, ?, ?)
```

`id` is auto-increment, read back via `LastInsertId`. **There is no `created_at` column, no `expires_at`, no TTL, no cleanup job, and no `DELETE` query anywhere.** `server.go` registers no delete or edit route.

Therefore, now **HIGH** rather than LOW/UNVERIFIED:
- **Pastes are permanent.** Not "widely assumed" — structurally incapable of expiring.
- **Pastes are immutable.** No edit path exists.
- **There are no accounts.** No user table, no session, no auth. `POKEPASTE_KEY` is only the Blowfish key that obfuscates the row id.
- **Pastes cannot be deleted by their author.** A privacy liability for them; a trust story for us if we ship real deletion (we already have soft-delete + a cleanup cron).

## 2.2 Routes — and a public, CORS-open API nobody documented

From `server.go`:

| Route | Behaviour |
|---|---|
| `^/([0-9a-f]{16})(/.*)?$` | paste view — IDs are **16 lowercase hex chars** (Blowfish-encoded rowid) |
| `^/([0-9]{1,10})(/.*)?$` | legacy numeric IDs, **rejected at `id >= 1000`** with 403 — i.e. only the first ~1000 pastes ever use this shape, and they still resolve |
| `/create` | form POST: `paste` required (400 if empty), `title`/`author`/`notes` optional and unvalidated. **The handler does not check the HTTP method.** Responds `303 See Other` → `/<id>` |
| `/<id>/raw` | raw paste bytes, `Access-Control-Allow-Origin: *` |
| `/<id>/json` | `{paste, title, author, notes}`, `Access-Control-Allow-Origin: *` |
| anything else | static assets |

**The `/json` endpoint is the finding.** PokePaste ships an unauthenticated, wildcard-CORS, zero-key JSON API for every team ever pasted. That — not a Showdown integration — is why an MCP server, a Python package and a Chrome extension all exist around it without PokePaste building anything. **Any tool can read PokePaste from the browser; nothing can read us** (see 3.2). This is the highest-leverage asymmetry in the report.

## 2.3 The recipient view — and the mobile claim is false

`paste.tmpl`'s `<head>` contains, in total:
- `<title>{{with .Title}}{{.}}{{else}}Untitled PokePaste{{end}}</title>`
- `<link rel="stylesheet" href="/css/paste.css">`
- `<meta name="robots" content="noindex">`

That is everything. Consequences, all **HIGH**:

1. **Every paste page is `noindex`.** PokePaste has deliberately zero SEO surface. Hundreds of thousands of VGC teams, none of them indexable, none of them citable by an AI assistant. The incumbent on our axis has voluntarily forfeited both search and AEO.
2. **No `og:` or `twitter:` meta tags at all.** Confirms what the prior report inferred: a pokepaste link in Discord, X or Reddit renders as a bare URL. Our `/api/oembed` + `/s/[id]/opengraph-image.tsx` + `/api/team-graphic` stack genuinely beats them, and now provably.
3. **No `<meta name="viewport">`.** This overturns the README's "mobile-friendly" self-description and the prior report's MEDIUM. Without a viewport meta, mobile browsers lay the page out at ~980px and zoom out — on a phone at an event, a paste page renders as small, pinch-to-zoom text. **This is the clearest UX opening in the whole teardown**, because reading a teammate's team on a phone between rounds is a core VGC moment.

Body: a `<pre>` per mon in an `<article>`, with locally-hosted sprite (`/img/pokemon/{Pokemon}-{Form}.png`) and item (`/img/items/{item}.png`) images. Scripts `/js/copy.js` and `/js/preferences.js` load at end-of-body. Three persisted viewer toggles: **Columns Mode, Stat Colours, Light Mode**. (Note: we have `StatColorNote.tsx` — stat colouring is a shared convention, not our invention.)

## 2.4 Monetization

**None, confirmed structurally.** `paste.tmpl` loads one stylesheet and two first-party scripts — no ad tags, no analytics, no donation element. Previously LOW on a promotional source; now **HIGH** from the template. Assets are self-hosted, so even sprite bandwidth is theirs. A four-column MySQL table plus static images is close to the cheapest possible product; it will not die, and with 5 commits on `main` it will not move either.

## 2.5 What PokePaste does better than a team-report tool

1. **Zero decisions.** `paste` is the only required field. No account, no name, no format pick, no visibility toggle. We require sign-in *and* an author name for a permanent link.
2. **Permanent and immutable by construction** — no retention policy to reason about, because there is no timestamp to reason with.
3. **An open read API with wildcard CORS**, which bought them a third-party ecosystem for free.
4. **Weightless render.** One stylesheet, two small scripts, local images. Our report is a hydrated React app; on venue wifi this gap is felt.
5. **The default convention.** Posting guides say "link your Poképaste." Habit is the real moat — not the Showdown round-trip (1.1).
6. **Lossless fidelity.** The exact bytes in come back out, at `/raw`, forever.

## 2.6 What PokePaste does worse

1. **Not responsive** — no viewport meta (2.3). Their one job, done badly on the device people read on.
2. **`noindex` + no OG tags** — no search presence, no AI citability, no link previews anywhere.
3. **No deletion, ever.** A user who pastes a team with a real name in the notes cannot take it back.
4. **No analysis, no legality, no SP awareness.** For a Champions SP paste it is a dumb text box: 66/32 budgets, Mega Stone legality and the restricted-max-2 rule are all invisible.
5. **Immutable** — a team that evolves needs a new URL and all prior links point at a dead snapshot.
6. **`/create` does not check the HTTP method**, so a paste is creatable by GET. Trivially abusable for spam; also means any link can mint content. Not our problem, but it indicates the maintenance posture.

---

# PART 3 — Pikalytics, and our standing against both

## 3.1 Pikalytics, updated

**Scope** (**MEDIUM-HIGH**): usage Pokédex, team builder, damage calculator, tournament ingestion, across VGC / Smogon tiers / GO PvP, 2015→present, localised via `?l=` (`kor`, `chs`, `ita`, `ja`). Champions coverage is current and deep — distinct builder routes exist for `championspreview`, `championstournaments`, `gen9championsvgc2026regma`, `gen9championsvgc2026regmc`, and a rating-banded `championstournaments-1760`. Mega Raichu X / Y are reportedly already in the builder and calculator (**LOW-MEDIUM**). `cdn.pikalytics.com` fronts assets.

**Share UX** — see 1.2. Stateless encoded path + `/image` sibling + Pokepaste export + browser-local saves. Worth flagging: an encoded-in-path share link makes a *per-team* `og:image` awkward-but-possible (they own an `/image` route keyed by the same encoding) — **UNVERIFIED** whether they actually set per-team OG tags. If they do not, our unfurl advantage holds against both incumbents.

**Monetization** (**MEDIUM**, unchanged): display ads + "Advertise on Pikalytics" direct sales + "Support Us" + a **paid** iOS/Android app (Apptopia lists it as Paid; price unconfirmed — reviewers cite ~$0.99, **LOW**). Reviews repeatedly say people bought the app *to escape the mobile-web ads*. No Patreon found in two targeted queries.

**Better than us:** cold-start usefulness with no input; a 2015→2026 longitudinal archive; population-level ground truth; a native app; live `/ai/` mirror; 5+ locale SEO; and Champions tournament ingestion already running — the "Champions is ours" premise does not hold.

**Worse than us:** the artifact is still *their data*, not the user's authored document — the share link reconstructs a read-only *builder state*, not a report with reasoning, calcs and matchup plans; ads degrade reading; no SP-native budget semantics surfaced (**MEDIUM**, inferred); no legality verdict with a *reason*; no in-page agent directive (**LOW-MEDIUM**).

**Field is crowding on builders, not reports** (**MEDIUM**, new since the prior cohort list): `poketools.com/champions-team-builder` (Smogon Champions ladder usage, monthly), `metavgc.com/team-builder` (type coverage + paste export), `dittobase.com/champions/team-builder` (Level 50, type coverage, **loads a PokePaste link**), `pokemon-zone.com/champions/team-builder/`. Five Champions builders and still **nobody report-centric**. Our lane is intact; we should stop benchmarking against builders.

## 3.2 Our position, read from the repo (HIGH)

**Where we win, provably:** per-report OG images, `/api/oembed` with an `/embed/[id]` iframe and a 1200×400 `thumbnail_url`, `/api/team-graphic`, `sitemap.ts` listing up to 5000 public shares and 5000 creator pages, `llms.txt` + `llms-full.txt` + `robots.txt`, real deletion (soft-delete + a 03:00 cleanup cron), editability with versioning, comments/reactions/collaboration, `privateFields` + `redactPasteFields` so a creator can publish a report while withholding spreads, and `convertToChampionsSp` + `champions-legality.ts` for per-reg SP/Mega/restricted logic no competitor has.

**Four concrete gaps, all newly identified this run:**

1. **Nothing can read us programmatically.** No `/raw`, no `/json`, no `.md` on `/s/[id]` (`find src/app -type d` matching raw/json/txt/md returns only `src/app/api/user/export`). `src/lib/security/cors.ts` pins `Access-Control-Allow-Origin` to `https://pokemonvgcteamreport.com`, and `robots.txt` carries `Disallow: /api/`. PokePaste's `/json` is wildcard-CORS and keyless. **We are the richer object and the unreadable one.**
2. **No "Copy for Showdown" anywhere in the report UI.** `grep -rn clipboard src/` finds clipboard writes only for a rental code (`TeamOverview.tsx:411`) and the OTS sheet (`OTSSheetModal.tsx:265`). There is **no team→Showdown-text serializer in `src/lib/`** at all. Yet `data.paste` holds the original paste verbatim on every share (`src/app/api/share/route.ts:182`, `og-image.ts:45`). **The single button that is PokePaste's entire round-trip is missing, and the data for it is already in the row.**
3. **Our AEO surface has rotted.** `public/llms.txt` reads `Updated: 2026-05-23` and describes Reg M-C as current, *"Sep 9 – Dec 2 2026"* — a window that **closed 12 days ago**. The file crawlers and assistants read is advertising an expired format. (Reg M-D work is held per CLAUDE.md; correcting a stale date is not format work.)
4. **Permanence still costs us a sign-in and a name.** `src/app/api/share/route.ts:145-171` — *"Require authentication for ALL writes"* and a hard reject with *"Add your name in the \"By\" field before sharing. Every report needs an author."* Meanwhile `src/lib/sharing/url-codec.ts` already serialises full report state (`paste`, `notes`, `calcs`, `roles`, matchup plans) for URL transport — **the stateless, zero-storage, never-expiring link Pikalytics ships is already 80% built in our codebase.**

---

# PART 4 — Recommendations

Each is scoped to roughly one engineer-day. Ordered by leverage.

## 4.1 Ship `/s/[id]/raw` and `/s/[id]/json` with wildcard CORS

Mirror PokePaste's exact contract: `/raw` returns `data.paste` as `text/plain`; `/json` returns `{paste, title, author, notes}` plus our extras (`format`, `legality`, `speedTiers`). Wildcard `Access-Control-Allow-Origin: *`, **public, non-deleted shares only**, and run both through `redactPasteFields` so `privateFields` are honoured — the existing oEmbed route is the model for the visibility gate. Put them under `/s/` as route handlers, not `/api/`, so `robots.txt`'s `Disallow: /api/` does not hide them; add a `Link: rel="alternate"` header from `/s/[id]`.

Payoff: every PokePaste-shaped consumer — the PokePaste MCP server, the Python packages, Chrome extensions, Dittobase's "load a PokePaste link", and any agent — becomes able to read a VGC Team Report with a one-line URL change. We go from the ecosystem's unreadable format to a drop-in superset. This is the cheapest structural win available.

`TICKET: Expose /s/[id]/raw and /s/[id]/json as a CORS-open public read API | priority: Urgent | confidence: high`

## 4.2 Add a "Copy for Showdown" button to the report and quick-share views

One button, one `navigator.clipboard.writeText(data.paste)`, on `/s/[id]` and `/q/[id]`, near the existing share controls. Honour `privateFields`. Show a toast; follow the existing `OTSSheetModal.tsx:265` pattern and the UI standards (44×44 target, aria-label, focus ring).

This is PokePaste's entire Showdown round-trip (1.1) and we do not have it. Today a recipient who wants to *play* our team has to hand-retype or bounce to a pokepaste. It is the most common recipient action and the smallest fix in this report.

`TICKET: Copy for Showdown button on share and quick-share views | priority: Urgent | confidence: high`

## 4.3 Guard llms.txt against regulation-date rot with a test

Correct the stale `Updated:` line and the M-C window in `public/llms.txt` / `llms-full.txt`, then add a vitest beside the regulation data that **fails when a regulation window advertised in `llms.txt` has already ended**. Since `npm run check` runs vitest, the gate catches the rot before it ships rather than 7 months later.

Content rot is the AEO failure mode nobody notices: the prior report graded Pikalytics on a 7-month-old audit while our own AI-facing file was 7 months stale. A test is the only durable fix, and it costs almost nothing.

`TICKET: Fail the test suite when llms.txt advertises an expired regulation window | priority: High | confidence: high`

## 4.4 Make the author name optional, rendering "Anonymous"

Drop the hard reject at `src/app/api/share/route.ts:171`; render an absent `creatorName` as "Anonymous" and skip the `/creator/[name]` link and the sitemap creator row for those shares. Leave the auth gate on *create* alone — this is the name requirement only, which is the cheaper half of the friction and needs no storage or abuse work.

The sitemap's creator query already filters `creatorName IS NOT NULL AND != ''`, so the SEO path tolerates this unchanged. PokePaste's `author` column is nullable and its template simply omits the `<h2>`; match that.

`TICKET: Make the By field optional and render unattributed reports as Anonymous | priority: High | confidence: high`

## 4.5 Prototype a stateless `/t/#<encoded>` zero-storage report link

Use the existing `src/lib/sharing/url-codec.ts` to render a full read-only report from an encoded fragment, with no DB row: a permanent, free, unexpiring, un-deletable-by-us link. Keep the payload in the **hash** so it never reaches our server or logs, and cap the length with a clear "too large — sign in to save" fallback. Day one is the route plus the decode-and-render path, reusing `TeamReport`; no OG image (a hash is invisible to crawlers — state that limitation plainly rather than fighting it).

This is Pikalytics' architecture (1.2) applied to our richer object, and it dissolves the storage objection that gates the prior report's Opportunity 1: Neon is on a 512MB free tier with a 447MB precedent, and a stateless link costs zero bytes forever. Positions `/s/[id]` as the upgrade (indexable, OG-previewed, editable, commentable) rather than the only option.

`TICKET: Stateless /t/#encoded report links with zero database storage | priority: High | confidence: med`

## 4.6 Build an indexable "Analyze a PokePaste" landing page

`/tools/pokepaste-analyzer`: paste a `pokepast.es` URL, get a report. The entire backend already exists — `src/app/api/pokepaste/route.ts` GET fetches `/raw` plus the title with a 5s timeout and hostname allowlist. The work is an SSG page with real copy, FAQ schema, a sitemap entry, and a matching `llms.txt` line.

**Every pokepaste page is `noindex` (2.3).** Search intent for "pokepaste viewer", "analyze pokepaste", "pokepaste type coverage" therefore has **no first-party competitor and never will** — PokePaste has structurally disqualified itself from ranking for its own name's long tail. This is the rare SEO play where the incumbent cannot respond without changing its philosophy, and where the landing page is also the product demo.

`TICKET: Indexable /tools/pokepaste-analyzer landing page over the existing import route | priority: High | confidence: med`

## 4.7 Audit the mobile recipient view against a no-viewport baseline

Not a new feature — a scoped measurement. Load `/s/[id]` at 390px on a throttled connection and record time-to-readable-team against PokePaste's near-zero-JS page. PokePaste wins on weight and loses on layout (no viewport meta). Produce a short finding plus, if the gap is real, one concrete fix (likely: server-render the team list in `hero.tsx` so the six mons are readable before hydration). Day one is the measurement and the written finding, not the rewrite.

Worth doing because the prior two reports both *asserted* a weight disadvantage without measuring it, and because 2.3 means the mobile comparison may already favour us — in which case this becomes marketing copy instead of a work item.

`TICKET: Measure mobile time-to-readable-team on /s/[id] against PokePaste | priority: Medium | confidence: med`

---

## What a human should verify before acting

1. **Showdown's current pokepaste-URL support** (gates 4.2's framing, though not the ticket). The Smogon feature request may predate a change. Open Showdown's Teambuilder import box and paste a `pokepast.es` URL.
2. **Pikalytics per-team `og:image`** — UNVERIFIED. If their encoded share links *do* unfurl, our unfurl advantage narrows to PokePaste only.
3. **PokePaste deployment vs. repo.** All of Part 2 is read from `main` at `github.com/zuils/pokepaste`. The live site could be running something newer. The viewport finding (2.3) is the one most worth confirming with one phone, because it is load-bearing for 4.7.
4. **Our `/s/[id]` hydration weight** — needed for 4.7; could not be measured here (no prod access, no PostHog credentials in this container).
5. **`dittobase.com`, `poketools.com`, `metavgc.com`** — three Champions builders, none previously tracked. One page-open each.

## Confidence summary

~**60% HIGH** (all of PokePaste's data model, routes, API, head tags and monetization, from source; everything about our own repo). ~**25% MEDIUM** (Pikalytics' share mechanism and Champions scope; the Showdown-import negative; the new builder cohort). ~**15% LOW/UNVERIFIED** (Pikalytics app price and per-team OG tags; the Mintlify figures; Mega Raichu X/Y).

## Sources

- [zuils/pokepaste repo](https://github.com/zuils/pokepaste) · [server.go](https://github.com/zuils/pokepaste/blob/main/server.go) · [database.go](https://github.com/zuils/pokepaste/blob/main/database.go) · [paste.tmpl](https://github.com/zuils/pokepaste/blob/main/paste.tmpl)
- [Pikalytics team builder](https://www.pikalytics.com/team) · [Champions M-C builder](https://pikalytics.com/team/gen9championsvgc2026regmc) · [AI mirror](https://www.pikalytics.com/ai/team) · [Champions tournaments](https://pikalytics.com/team/championstournamentsregmc)
- [Mintlify AEO audit of pikalytics](https://www.mintlify.com/score/pikalytics.md) (computed 2026-05-12) · [Apptopia: Pikalytics app](https://apptopia.com/ios/app/1511370166/about) · [App Store reviews roundup](https://splitmetrics.com/apps/pikalytics-battle-strategy/id1511370166)
- [Smogon: pokepaste link import request](https://www.smogon.com/forums/posts/8608117) · [Showdown sim/TEAMS.md](https://github.com/smogon/pokemon-showdown/blob/262160e8e3b36473732b88a198ed8981dbd37668/sim/TEAMS.md) · [Showdown teambuilder guide](https://www.smogon.com/player/issue5/the-teambuilder)
- [Dittobase Champions builder](https://www.dittobase.com/champions/team-builder) · [PokeTools](https://www.poketools.com/champions-team-builder) · [MetaVGC](https://www.metavgc.com/team-builder) · [pokemon-zone Champions builder](https://pokemon-zone.com/champions/team-builder/)
