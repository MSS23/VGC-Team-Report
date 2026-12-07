# R — Community Sentiment: how VGC players share and discuss teams
**Date:** 2026-12-07 · **Agent:** R-community-sentiment (overnight swarm) · **Repo:** READ-ONLY outside `.swarm/`

---

## TL;DR

1. The best-evidenced unmet need tonight is **Open Team Sheet readability** — at least three
   independently maintained browser extensions exist for the sole purpose of turning Showdown's
   raw-text OTS into something a human can read. Multiple forks + cross-browser ports is the
   hardest demand signal I found all night.
2. **VGC-226 (rental-code field) is already shipped** — and its written spec is *factually wrong*.
   The ticket says "6 chars alphanumeric"; Pokémon Champions replica codes are **10 characters**.
   Implementing the ticket as written would reject every valid code.
3. **VGC-153 (public overview / private EV spreads): no evidence found** for that mechanism, and
   the adjacent evidence argues against the specific axis it slices on. Details in Part 3.

---

## Instrument report — read this before trusting any claim below

**All outbound HTTP is blocked in this container. WebSearch was my only instrument.**

| Instrument | Status |
|---|---|
| `WebFetch` | **Unusable.** `example.com` (control) → `getaddrinfo ENOTFOUND`; `www.smogon.com` → ENOTFOUND; `www.reddit.com` → "Claude Code is unable to fetch". |
| `curl` via Bash | **Unusable.** `example.com`, `old.reddit.com`, `www.smogon.com`, `pikalytics.com` all → `CONNECT tunnel failed, response 403` from the egress policy proxy. |
| `WebSearch` | **Works**, with heavy off-topic noise (see below). |

Per `/root/.ccr/README.md` a 403 on CONNECT is a policy denial that must be reported, not retried
or routed around. I did not attempt to route around it.

**What this costs the findings.** I could not open a single primary source. Every web claim below is
a *search-engine summary of a page I never read*. I could not verify one snippet against its
source, read any thread, or count how many people said a thing. Where I say "recurs", that is an
inference from the number and independence of the artifacts search surfaced — **not** a count of
posts. Treat the whole of Parts 1–2 as leads to confirm, not as measured sentiment.

### The brief's first bullet could not be fulfilled at all

**r/VGC and r/stunfisk produced zero evidence.** reddit.com is blocked to fetch *and* effectively
absent from the search index for these queries. The r/stunfisk query returned Pokémon GO articles
about the Stunfisk species (`sportskeeda.com`); the r/VGC sharing query returned eBay-grade SEO and
Pikalytics team pages. **I have no Reddit data and I am not going to dress its silence up as
consensus.** This is the same failure the 2026-10-26 run (`r-ux-sentiment-26-10-26.md`) recorded, so
it is a standing environment limitation, not bad luck.

**Twitter/X and YouTube: near-zero.** No creator-tool complaints were obtainable. The only
creator-tier material I got is third-party *press coverage* of one controversy (Part 1 §5). I saw no
stream, no VOD, and no creator's own words about what tools they show or what annoys them. The brief
asked specifically what Wolfey/Cybertron/James Baek-tier players show on stream; **I could not
determine this.**

### Source-quality warning

Several supporting sources are low-trust: `pokemonchampionsdiscord.com`, `champsdex.com`,
`champdex.com`, `gamingroute.com`, `novus-vektra.com`, `battlewiseai.com`, `gamingpromax.com`,
`geeksandgamers.com` are SEO/affiliate content farms, several of them probably LLM-generated, and
some contradict each other (Part 1 §6). `crob.at` is a direct competitor describing its own
product — its claims about Pokepaste's weaknesses are **marketing**, and I have labelled them so.

---

# Part 1 — Top 8 recurring complaints / unmet needs

Confidence: **HIGH** = multiple independent artifacts, mechanically corroborated · **MEDIUM** =
plausible, 2+ sources but weak ones · **LOW** = single source, or vendor self-description.

### 1. Showdown's Open Team Sheet is raw text and painful to read mid-battle — HIGH
The strongest signal of the night, because the evidence is *built software*, not opinion. At least
three independently maintained extensions exist only to fix this, two of them forks of a common
ancestor (`OpenTeamsheetGraphic`), one ported to a second browser:

- **Teamsheet Graphic** (Chrome) — "transforms the traditional text-based team sheets into
  easy-to-read visual representations". <https://chromewebstore.google.com/detail/teamsheet-graphic/iojdhogpjfkegdomgbnegegfbcbfehij>
- **VGC OTS** (Chrome + Firefox) — pins the OTS "above the chat log in a fixed, always-visible
  panel", i.e. it also fixes *persistence*, not just formatting.
  <https://github.com/robsonbittencourt/vgc-ots> · <https://addons.mozilla.org/en-US/firefox/addon/vgc-ots/>
- Redistributed on a community tools page: <https://pokestats.pucko.info/pokeStats/tools>

**Recurrence:** sustained over time. People do not fork, maintain and cross-port a browser
extension for a one-off annoyance. Two distinct sub-complaints are visible: *formatting* (wall of
text) and *persistence* (the sheet scrolls away in chat).

### 2. Pokepaste links have no preview image on Discord or Twitter — MEDIUM
Pastes are text-only: no sprites, no item icons, no unfurl card. Rivals' feature changelogs confirm
the demand by chasing it: VGC Helper shipped "Team preview image sharing" as a headline item, and
Pikalytics advertises exporting a team image specifically "to post in tournament reports, Discord,
or social media".

- <https://crob.at/pokepaste-alternative> (competitor marketing — discount accordingly)
- <https://vgchelper.com/versions/01_02_00/> · <https://pikalytics.com/team>

**Recurrence:** the *complaint* is single-sourced (and that source sells the cure); the *demand* is
corroborated by two unrelated products independently shipping image export. Mechanically plausible.

### 3. Pokepaste mis-parses some copied sets — MEDIUM
PokeBin's author describes it as essentially a fork of PokePaste built partly because PokePaste
"has trouble parsing certain copied sets." A parser bug in the ecosystem's default tool.
- <https://www.smogon.com/forums/posts/9978178>

**Recurrence:** one attributed source, but it is the author of the competing tool explaining why he
built it — that is a motivated actor, yet also the most direct testimony I obtained all night.
Directly relevant to us: `src/lib/parser/showdown-parser.ts` is our front door.

### 4. Teams get shared for review as cropped screenshots, which wrecks the review loop — MEDIUM
A Champions community guide tells people outright: *"Create a PokéPaste when possible. It is quicker
to review than a series of cropped screenshots and makes small changes easier to discuss."* A
paid coach asks students for "a pokepaste, with movesets and EV spreads" **before** reviewing a
replay. The same guide offers a request template whose fields are: format, main plan, usual leads,
difficult matchups.

- <https://pokemonchampionsdiscord.com/pokemon-guides/pokemon-champions-team-help/>
- <https://pokemonchampionsdiscord.com/pokemon-guides/pokemon-champions-discord-vgc-coaching/>
- <https://metafy.gg/@ralfdude/sessions>

**Recurrence:** MEDIUM and source-quality-capped (the two guides share a domain and may be
generated). Note the template maps almost exactly onto our existing report sections — that is
cheap validation of the product's *shape*, independent of whether these particular pages are real.

### 5. Team leaks and pre-event scouting are a live, high-emotion community issue — HIGH as a topic
The Wolfe Glick / Brady Smith NAIC episode: Glick said his Perish Trap team was "leaked" and
"stolen" days before the event, giving rivals time to counter-prep. Smith conceded he had taken the
team but said the sheet circulating the day before was *inaccurate*. 2018 Senior World Champion
James Evans' response — "everyone steals teams" — captures the split. Separately, Pikalytics states
flatly that "pros will keep their exact teams secret before large tournaments", and Aaron Traylor
notes VGC players are "great at looking at a ton of existing teams/tournament results and learning
what they're likely to play against."

- <https://dotesports.com/pokemon/news/chaos-ensues-after-pokemon-champion-wolfe-takes-shots-at-the-vgc-community>
- <https://x.com/WolfeyGlick/status/1869047324540035571> · <https://x.com/vgccorner/status/1688294701680742400>
- <https://pikalytics.com/articles/pokemath-pt-2-evs> · <https://attraylor.medium.com/miraidons-big-day-indianapolis-regionals-2024-top-8-team-report-9e25996d6641>

**Recurrence:** HIGH as a discussion topic (a flagship community drama with mainstream esports
coverage). **But read Part 3 before turning this into a privacy feature — it does not say what it
looks like it says.**

### 6. The Champions SP system is poorly understood and community guidance contradicts itself — HIGH
A dozen competing fan guides answer the same question, with no official TPC documentation
surfacing. Most agree: **66 SP total, max 32 per stat**, converting from EVs on a ladder where the
first SP in a stat costs 4 EVs and each further SP costs 8 (so 248–252 EVs → 32 SP). At least one
guide contradicts the rest, claiming "no per-stat cap" and "1 SP ≈ 2 stat points at level 50".
Several warn that the popular "1 SP = 8 EVs" shorthand is inexact.

- <https://www.pokeos.com/p/champions/stats> · <https://champdex.com/guides/stat-points>
- <https://www.battlewiseai.com/guides/sp-system-explained> (this is the outlier that claims no cap)
- <https://champsdex.com/posts/pokemon-champions-ev-spreads-guide-2026/> · <https://pokestats.cc/guides/pokemon-champions-sp-training-guide>

**Recurrence:** HIGH — the sheer number of near-duplicate guides competing on one mechanic is
itself the evidence of an unmet explanatory need.

**Cross-check I was able to run against our own code (CERTAIN):** our implementation matches the
majority consensus. `src/lib/analysis/stat-calculator.ts:139` `evToChampionsSp` implements exactly
the 4-then-8 ladder (`championsSpToEv` documents "1 SP = 4 EVs, 2 SP = 12 EVs … 32 SP = 248 EVs"),
and caps per-stat at 32. **No bug found — this is a positive validation of our converter against
the outside world.** The `battlewiseai.com` "no cap" claim is the one that is wrong, not ours.

### 7. Replica codes don't actually hand you a usable team — MEDIUM/HIGH
Repeated across many guide sites: entering a code copies the six Pokémon with items/abilities/
natures/moves, **but you must already own the Pokémon and the held items**; missing ones must be
recruited via Roster Ranch or transferred from Pokémon HOME; and "applying a team does not
automatically make it battle-ready — check each moveset after copying." Flow is
`Train > Replica Teams > Build Teams Using Team IDs`.

- <https://games.gg/news/pokemon-champions-replica-team-codes/> · <https://gamingroute.com/pokemon-champions-best-teams/>
- <https://vandal.elespanol.com/en/pokemon-champions/pokemon-champions-best-replicated-teams.html>

**Recurrence:** the caveat appears on most of the 8+ pages I saw, though these sites copy each
other, so treat it as one well-replicated claim rather than eight.

### 8. Codes circulate with no canonical, dated, format-tagged home — HIGH
There is a visible cottage industry of "best replica team codes" listicles republishing codes with
their creators' names attached (e.g. `QGYAG5WE3C` — Mega Charizard Y, credited to LenVGC;
`K5N29KPU9T` — Meganium rain, credited to NatusPKMN), and the search summary itself flagged that
these articles are 3–8 months old and the codes "may be from earlier regulations or stale."

- <https://progameguides.com/codes/pokemon-champions-team-codes/> · <https://champsdex.com/posts/pokemon-champions-rental-teams-codes-2026/>
- <https://geeksandgamers.com/best-pokemon-champions-replica-teams-codes-how-to-use-them-top-teams-to-copy-2026/>

**Recurrence:** HIGH by artifact count (8+ near-identical pages chasing the same keyword). The
unmet need: a code published *next to the team it belongs to*, with a date, a regulation tag and an
author — which is structurally what a team report is.

---

# Part 2 — What a team-report tool could address, ranked by (impact × cheapness)

| # | Opportunity | Impact | Build cost | Why this rank |
|---|---|---|---|---|
| **1** | **Format + regulation stamp and a visible date on every shared report** (§8, §7) | High | Very low | Attacks the single best-replicated complaint — code/team staleness across regulations — and we already track `Reg M-A/M-B/M-C` in `src/lib/data/tags.ts`. Mostly surfacing data we hold. |
| **2** | **Fix the known rental-code polish gaps** (§7, §8) | Med-High | Very low | Already-scoped, already-found: `TeamOverview.tsx:411` calls `clipboard.writeText` with **no try/catch** (throws on insecure origin / denied permission — the exact bug already fixed once in `ShareModal`), and the report-view copy button lacks `aria-label`/`aria-live` and is under 44×44px. Prior swarm found these; they are hours of work. |
| **3** | **A readable, persistent OTS/team-sheet view** (§1) | High | Medium | Best-evidenced need of the night, and we are *already most of the way there* — `OTSSheetModal.tsx` exists. The gap the extensions solve that we may not: **persistence during a battle** and being usable next to Showdown. Worth a focused look before building anything new. |
| **4** | **Rich unfurl / share-image on every report link** (§2) | High | Medium | Two competitors shipped image export independently. We have `src/lib/sharing/og-sprite.ts` and `next/og` already. Blocked behind a known defect: `/s/<id>` is still a **client redirect** (VGC-318), so unfurlers may see nothing. Fix VGC-318 first — it is the multiplier. |
| **5** | **Native share sheet with the team graphic attached** (§2) | Medium | Low-Med | Prior run found the Wrapped card is download-only (`TeamCardCTA.tsx:34` forces `a.download`), `navigator.share` is called in one place with `{title, url}` and **no `files`**, and `canShare` appears **nowhere** in `src/`. Cheap, and directly serves the "post it in Discord" path. |
| **6** | **A coach-review mode** (§4) | Medium | Medium | The community request template (format / main plan / usual leads / difficult matchups) already matches our sections. Cheapest version is a shareable link that lands on those four, not a new feature. Demand is real but MEDIUM-sourced and the audience is small. |
| **7** | **An SP explainer on the report** (§6) | Medium | Low | A dozen contradictory guides = a real explanatory gap, and our math is already correct and matches consensus. A tooltip showing "32 SP ≈ 252 EVs, first SP costs 4" is nearly free and is also an SEO/AEO asset. |
| **8** | **Harden the paste parser against sets Pokepaste chokes on** (§3) | Medium | Medium-High | Being *more* tolerant than the ecosystem default is a credible wedge, but the complaint is single-sourced and I could not read the actual failing cases. **Do not build on this until someone reproduces it.** |
| — | **Field-level tiered publishing** (VGC-153) | Unknown | High | Unranked: no demand evidence. See Part 3. |

**One cross-cutting note:** items 4 and 5 both sit behind VGC-318 (`/s/<id>` still client-rendered).
If only one thing ships from this list, the highest-leverage is VGC-318, because it unblocks the
entire "share a link that looks good in Discord" theme that §2 is about.

---

# Part 3 — The two open ideas

## VGC-226 — rental-code field on the report editor

### Verdict: demand is real, but the ticket is both STALE and WRONG. Do not implement as written.

**It is already built.** A prior swarm run verified this end-to-end on `origin/main`
(`.swarm/backlog-staleness-16-11-26.md:37`, `.swarm/r-ux-16-11-26.md:78`): editable at
`TeamOverview.tsx:576`, rendered for read-only viewers at `TeamOverview.tsx:457-479` as a monospace
copy button **plus a QR code**, surfaced in `ShareModal.tsx:444-476` with a
`share_rental_code_copied` PostHog event, persisted at `api/share/route.ts:62`, and filterable in
`api/explore/route.ts:143-146`. VGC-84 is a duplicate. **It should be closed as Done**, not worked.

**Evidence FOR the feature's value (independent of it already existing) — MEDIUM/HIGH.** Replica
codes are a primary distribution channel in Champions, and there is an entire SEO industry
republishing them with author credit and no canonical home (§8). A code published beside the team
it belongs to, dated and regulation-stamped, is exactly the gap those listicles are badly filling.
So the *instinct* behind VGC-226 was right.

**The actionable finding — a spec error that would ship a bug.** The ticket specifies
**"6 chars alphanumeric (per current Switch limits)"**. Multiple independent sources agree Pokémon
Champions replica codes are **10 characters** alphanumeric, with real circulating examples of
exactly 10: `QGYAG5WE3C`, `K5N29KPU9T`.

> Navigate to `Train > Replica Teams > Build Teams Using Team IDs` > choose an empty team slot >
> enter the **10-character** code.
> — <https://games.gg/news/pokemon-champions-replica-team-codes/>, corroborated by
> <https://vandal.elespanol.com/en/pokemon-champions/pokemon-champions-best-replicated-teams.html>,
> <https://progameguides.com/codes/pokemon-champions-team-codes/>, <https://gamingroute.com/pokemon-champions-best-teams/>

**A 6-character validator would reject every valid Champions code.** The ticket's validation was
never implemented — the input is `maxLength={20}` with no character rule and the API stores a bare
`z.string().optional()` — which means **the absence of that work is currently protecting us.**

**Recommendation:** close VGC-226 as Done. If validation is ever added, make it 10 characters, and
treat "6 per Switch limits" as a stale assumption from the pre-Champions era. Caveat my own
sourcing: the 10-char figure comes entirely from content-farm guides I could not open; **confirm
against one first-party source before writing a validator.** A permissive input is the correct
default until then.

## VGC-153 — tiered publishing (overview public, EV spreads private)

### Verdict: NO EVIDENCE FOUND for this mechanism. The nearby evidence argues against its chosen axis. Do not build it yet.

**Direct demand: none.** My targeted query for partial/tiered team-report publishing returned
results entirely outside the domain — Microsoft Teams reporting, an incident-management product's
team permissions, enterprise SaaS admin guides, and two unrelated GitHub PRs. The search summary
could not even tell whether "EV" meant electric vehicles or expected value. **Zero VGC community
discussion of hiding spreads while publishing an overview was indexed.** I found no feature
request, no thread, no competitor shipping it.

**Adjacent evidence exists, but only for *binary* privacy, not tiering.** Pokémon Showdown itself
implements private teams: a password field stored server-side, a view link containing that value,
listing restricted to the owner's account; private teams are reachable only by URL while public
ones are searchable. <https://deepwiki.com/smogon/pokemon-showdown-client/5.3-team-sharing>
One search claimed PokeBin offers password-protected pastes; **a second, more specific search
directly contradicted it** and found nothing about PokeBin privacy. I am reporting the
contradiction rather than picking a side — I could not open either page.

**The argument against the specific axis, and this is the substantive finding.** It is tempting to
read §5 (the Wolfey leak) as demand for VGC-153. It is not — it points the other way:

- What leaked and what mattered was the **species list** — the six-Pokémon core of a novel Perish
  Trap team. That is precisely what VGC-153 would keep **public**.
- The thing VGC-153 would hide — EV spreads — is not what enables counter-prep at the level the
  controversy was about. Brady Smith's own defence was that the circulating sheet was *inaccurate*,
  and he brought the team anyway.
- So **tiered publishing would not have prevented the one well-documented harm in this space.**
  The axis of the real concern is **time** (don't publish before the event), not **field**
  (publish everything except the numbers).

**And there is direct counter-evidence.** The coaching workflow wants spreads *most of all*: a
coach asks students for "a pokepaste, with movesets and EV spreads" before reviewing anything
(<https://metafy.gg/@ralfdude/sessions>), and the community guide values a paste over screenshots
because it "makes small changes easier to discuss"
(<https://pokemonchampionsdiscord.com/pokemon-guides/pokemon-champions-team-help/>). Spreads *are*
the substance of review. Hiding them by default fights our strongest MEDIUM-confidence use case.

**What the evidence would actually support instead** (both cheaper than field-level tiering):

1. **A publish embargo / scheduled-public date.** Matches observed behaviour: team reports are
   published *after* the event (Traylor's Indy Regionals top-8 report went up roughly a month
   later; Mocciaro's Victory Road report covers a finished run), and Pikalytics says pros keep
   teams secret *before* large tournaments. Note honestly: **no source states this as an explicit
   norm or says anyone delays deliberately for scouting reasons** — it is inference from publication
   timing. This is a hypothesis, better-founded than VGC-153 but still unvalidated.
2. **A plain unlisted mode** — link-only, excluded from Explore. Mirrors what Showdown already
   does, and is a fraction of the work of per-field access control.

**Recommendation:** do not build VGC-153. Leave it on the board, retitled toward the *time* axis,
until someone produces a real user asking for it. Field-level tiering carries permanent cost — every
report surface (`PokemonCard`, `PokemonDetailSlide`, `SpeedTierChart`, `PdfExport`, the OG image,
the Explore row, the API) would need a redaction path, and each one is a place to leak the hidden
field by accident. That is a large, permanent attack surface to add for a need nobody has voiced.

---

## Honest summary of what this run did and did not establish

**Established (CERTAIN / HIGH):**
- Our SP converter matches outside-world consensus — the 4-then-8 ladder and the 32/stat cap are
  both right (`stat-calculator.ts:139-161`). No bug.
- VGC-226 is shipped; its "6-char" spec contradicts every available description of Champions codes
  (10 chars).
- Multiple independent, maintained OTS-readability extensions exist.
- No indexed community discussion of field-level tiered publishing exists.

**Not established — do not let this report imply otherwise:**
- Any actual Reddit sentiment. **Zero data from r/VGC or r/stunfisk.**
- What creators show on stream or complain about. **No direct creator evidence at all.**
- How *often* any complaint recurs in human terms. I counted artifacts, never posts.
- Whether any single snippet above is accurately quoted — **I could not open one primary source.**

**The cheapest way to close the real gap:** the VGC-153 question is unanswerable from public web
content in this environment, and it is a question real users could answer in a day. I have written
an **unsent draft** of a community question post at
`.swarm/drafts/vgc153-demand-validation-question.md`. **It was not posted anywhere.**

**No outbound anything occurred.** No post, DM, email, form, signup or login. No repo file outside
`.swarm/` was touched. No git operations.
