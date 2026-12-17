# R4 — VGC Creator & Top-Player Sentiment on Team-Sharing Tools
**Date:** 2026-12-14 · **Agent:** R4 (UX Researcher) · **Scope:** what Wolfey/Cybertron/Baek/Forbes-tier creators link when they share a team, what stops them linking a third-party report tool, and the 5 product changes that would make us the natural link.

## 0. Method & limits (read before trusting anything below)

- **Network:** `WebFetch` is DNS-blocked in this container for every external host tried (`metavgc.com`, `pokebase.app`, `victoryroad.pro`, a redlib Reddit mirror — all `ENOTFOUND`). Per instructions I stopped after three. **All findings below come from `WebSearch` snippets only.** No page was read in full, no X/Twitter post was read directly.
- Consequence: I can characterise *platform mechanics and ecosystem structure* with decent confidence, but **no direct creator quote from 2026 was retrievable**. Where a claim rests on a fan guide or SEO page I say so.
- **Stale-findings note on prior R4 reports** (`r4-creator-sentiment.md` 2026-05-07, `r4-twitter-creator-sentiment.md` 2026-05-10): both conclude "pokemonvgcteamreport.com is the closest existing competitor — audit it carefully." **That is our own product.** Those two "strategic implications" bullets are wrong and should not be actioned. Their Patreon/attribution/image-first conclusions still hold and I have not repeated them; this report only covers what changed since May or what they missed.

## 1. What changed since the May 2026 R4 reports

The sharing substrate moved. Pokémon Champions is now the competitive game (Reg M-C, Sep 9 – Dec 2 2026), and it has **its own native sharing primitive that competes with the Pokepaste link**:

- A player shares a Battle Team from Train → Replica Teams → "Share Your Battle Teams"; the game prints a **Team ID** the player screenshots. Recipients use "Create using Team ID". Format is reported as a 10-character alphanumeric code (sources disagree, some say 10-digit).
- **RK9 now asks for the Team ID as the "Replica Code" on the Champions team-list submission form** — so the code is an official artefact, not just a fan convention.
- **Hard constraint creators hit:** community guides report only **10 replica share slots per account**, and redeeming/sharing **overwrites whatever is in the slot**. A prolific creator *must* recycle slots.
- A code is **not self-sufficient**: "You can only use the Replica Team Codes if you own the same Pokémon and held items" — otherwise the recipient has to buy the items / unlock the mons.
- The official **2026 VGC Tournament Handbook** (updated March 2026) keeps open team lists for in-person events, containing "all Pokémon information […] except for the Pokémon's stats and Nature". Same update **removed local communication from Champions**, which drew public criticism (2× Regional Champion Stefan Mott: "absolutely trash"; caster Gabby Snyder: "definitely another barrier").

New ecosystem entrants since May (none existed in the prior reports): **pokebase.app** (very large player-submitted team archive — paginated into the hundreds, incl. Worlds 2026 Top 32/64 teams), **pokemon-zone.com** (community-tournament results + usage, the de-facto bracket archive for Champions community events), **champdex.com**, **metavgc.com** (team builder + team pages that surface pastes/Pokepaste links, Worlds 2026 hub promising "Pokémon, Pokepastes, and official rental codes"), **poketools.com** (Champions builder, Showdown import/export, shareable link, Reg M-C aware), **dittobase.com** (PokePaste import/export, SP+nature speed tool). Pikalytics shipped a Champions builder but its usage pages still read "last updated May 2026".

Also worth knowing: **Victory Road's written team-report hub says "last updated 15 January 2026"** and still recruits reports by "send us a DM over on Twitter". The community's canonical long-form report pipeline is a manual DM queue that has not been refreshed in ~11 months. That is the gap we are actually competing for.

## 2. What creators link today, and why

Ranked by what the evidence supports, strongest first:

1. **An image, with the link demoted to a reply or the description.** This is platform mechanics, not taste. Buffer's analysis of 18.8M posts (Oct 2025) found link posts from non-Premium accounts have had **median engagement effectively zero since March 2025**; Premium accounts keep some reach but still less than native formats. Musk's own guidance was "just write a description in the main post and put the link in the reply." X's head of product has since said the reply hack is no longer needed, but the habit is entrenched. **Practical read: the first-class artefact of a team reveal on X is a PNG. The URL is a second-class citizen attached to it.** Any tool that assumes "creator pastes our link in the main tweet" is designing against the platform.
2. **The in-game Team ID / rental code, as text or a screenshot.** It is the lowest-friction thing an audience can act on (type it, get the team), it is the thing the official @Pokemon_Champs account propagates, and it is now also the tournament-submission artefact. Community compendiums (Victory Road's Champions replica pages, PokePaste's running replica list) are built around codes, and Victory Road explicitly states teams are "credited to their respective creators, and those active on Twitter will be linked as well" — i.e. credit is *manual, third-party-bestowed*, not something the creator controls.
3. **A Pokepaste link** — still the lingua franca for Showdown-format builds and what aggregators attach to team pages. Two structural weaknesses matter to us: a scan of a Pokepaste page shows `<meta name="robots" content="noindex">` (**pastes are invisible to search engines**, so a creator gets zero discoverability or SEO equity from one, and old teams are unfindable), and a paste link carries no meaningful unfurl — it dies as a bare URL in a feed or a Discord channel.
4. **A gated long-form write-up** (Patreon post, Medium, Victory Road report) for the full spreads and reasoning. Unchanged since May; the handbook's "stats and Nature are not disclosed" rule is the reason this stays monetisable — EV spreads are genuinely private information even at open-team-sheet events.
5. **Video-only reveal / stream reveal** where the build is walked through on screen and nothing complete is posted. Chosen when the creator wants the retention on the video rather than on an external page.

Discord is the second distribution surface and behaves oppositely to X: there, a link's **preview image is the content**. The one concrete data point found: Pokemon Draft Lab advertises that "a team's preview picture shows up if you send the website link in a Discord message" as a feature. Rich unfurl is a selling point in VGC Discords, which is where the serious discussion actually happens.

## 3. Frictions that stop a creator linking a third-party report tool

Grouped by the brief's axes. (a)–(d) are evidenced; (e)–(g) are inference from platform mechanics and are labelled.

**(a) Control over what is revealed — the single biggest one.** The handbook draws the line at stats and Nature. A creator who links a page that shows full EV/IV spreads has given away the part they sell on Patreon *and* the part opponents scout. A tool is only linkable if the creator can prove to themselves, in one glance before posting, exactly which fields a stranger sees. Our `redact-paste.ts` already does this (`evs`/`ivs`/`nature`/`item`), but the field set does not match the official OTS line (OTS reveals the item; we treat item as hideable and lump all four together), and nothing on the page tells a viewer "this is an official-OTS-equivalent view" vs "this creator chose to hide things". Fail-closed normalisation is right; the *labelling* is missing.

**(b) Branding / credit asymmetry.** Credit in this scene is currently granted by third parties (Victory Road says it will credit creators and link their Twitter "where active"). A creator linking our page is sending their audience to a site whose footer says `pokemonvgcteamreport.com` and whose OG card they do not control the styling of. Our graphic does render `@{creatorName}`, which is most of the fix — but there is no verified-handle mechanism, no link back out to their channel, and the `/creator/[name]` route keys on a free-text decoded name, so anyone can publish under "WolfeyVGC". **Impersonation risk is itself a reason a top creator will not touch the tool.**

**(c) Link rot, in two directions.** Outward: our OG card pointer lives in Redis with a 90-day TTL (`OG_TTL_SECONDS`) and the Blob is re-rendered lazily on view; an old tweet whose card expired and whose share was never revisited unfurls as text. Inward and worse: **the Team ID in a creator's six-month-old video description probably no longer resolves to that team**, because of the 10-slot overwrite limit. Nobody in the ecosystem is solving that, and it is the strongest argument we have for a permanent external page.

**(d) Discoverability is third-party-owned.** Pokepaste is `noindex`; pokemon-zone/pokebase/Victory Road own the archive layer and the creator is a row in someone else's table. A creator has no durable, self-owned, searchable home for "all my teams" — which is exactly what `/creator/[name]` could be and currently is not positioned as.

**(e) Format/aspect friction (inference, high confidence, and checkable in our code).** `OG_IMAGE_SIZE` is **1200×400 — a 3:1 card**. X `summary_large_image` is specified around 1.91:1 (1200×628); a 3:1 image gets letterboxed or centre-cropped, which eats the header/footer rows where tournament, placement and `pokemonvgcteamreport.com` live. The `wrapped` style is already 1080×1920 (good — vertical for Shorts/TikTok/Stories exists) and `compact` is 800×600 (4:3). **There is no 1.91:1 asset, i.e. no card shaped for the exact surface where the team reveal happens.**

**(f) Trust/speed on mobile (inference).** The audience clicks from a phone, inside the X or YouTube in-app browser. A report that is slow, or that demands an account to see spreads, converts the creator's goodwill into complaints aimed at them. Our public graphic path is well cached (`s-maxage=86400`) and the share page points og:image at a static Blob, which is the right architecture; the risk is the interactive report, not the card. No ads on our side — that is a genuine advantage over the SEO-farm code-list sites (progameguides, allthings.how, nerdschalk) currently ranking for "Champions team codes".

**(g) "Does it even help my audience?" (inference from the ownership constraint).** A Champions code hands the viewer a team they may not be able to assemble — missing items must be bought, mons unlocked. A page that answers "here is what you need to own to run this" is useful in a way a paste or a code is not, and usefulness to the audience is the actual reason a creator links anything.

## 4. Five product changes that would make us the natural link

### 4.1 Ship a 1.91:1 share card and treat the image as the post
Add a 1200×630 style to `renderTeamGraphic` and point `OG_IMAGE_SIZE`/`OG_IMAGE_STYLE` at it, keeping 1200×400 only for in-page use. Make the card self-sufficient for a reader who never clicks: six sprites + items, tournament + placement + record, creator handle, the Team ID/rental code, and the bare domain. Then add a one-tap **"Copy post + reply"** in `ShareModal` that yields two clipboard payloads — the image plus caption for the main post, the URL for the reply — because that is the posting shape X's ranking has enforced since March 2025. Raise the `graphic` rate limit (currently `max: 10`) for authenticated owners so a creator can iterate styles without hitting it.
`TICKET: Share card: 1.91:1 OG variant + "copy post, link in reply" composer | priority: High | confidence: high`

### 4.2 Make the Replica/Team ID a first-class, permanent artefact
`rentalCode` is today `z.string().optional()` in both `url-codec.schemas.ts` and `/api/share`, is absent from the team graphic entirely, and the UI still calls it a "rental code" — SwSh/SV vocabulary, not Champions'. Validate and normalise a 10-character alphanumeric Team ID (accept the legacy rental format too), label it "Team ID (Replica Code)" for Champions regulations, render it on all graphic styles, and show it copyable at the top of the report. Add a dated "code shared on <date>" line plus a short explainer that **in-game codes get overwritten when a share slot is reused, while this page keeps the full build** — that sentence is our entire durability pitch, and it is true because of the 10-slot limit. Add `rentalCode` to `ogCardFingerprint` so editing the code re-renders the card.
`TICKET: Champions Team ID as first-class field — validation, graphic rendering, durability note | priority: High | confidence: high`

### 4.3 An "Official Open Team Sheet" visibility preset
Add a one-click preset to the visibility controls that sets `privateFields` to exactly the official line — hide stats (EVs/IVs) and Nature, show everything else including the item — and badge the rendered report and the share card "Open Team Sheet view · stats & Nature hidden, as at official events". Show the creator a live "what a stranger sees" preview before they publish. This converts our existing redaction from a settings grid into the thing a tournament player already understands, and it is the precise answer to friction (a): the creator can link publicly without giving away the spreads they sell or get scouted on.
`TICKET: "Official OTS" privacy preset + viewer-facing redaction badge | priority: High | confidence: high`

### 4.4 Creator identity: claimed handles, outbound links, one permanent index page
Make `/creator/[name]` worth linking once in a YouTube description or X bio forever: let a signed-in user **claim** a creator handle (block impersonation of a free-text name), show their channel/X links from the profile (`rel="me"`), and render the profile as the canonical "every team I have published" index. Lean hard on the fact that **Pokepaste is `noindex` and we are not** — a creator's teams become searchable under their own name, on a page they control, instead of a row in pokebase/Victory Road. Carry the claimed handle into the share card and the report byline.
`TICKET: Claimed creator handles + canonical creator index page with outbound profile links | priority: Medium | confidence: med`

### 4.5 "What you need to run this team" — make the page useful to the audience
Derive, from the parsed paste, the items and Pokémon a viewer must already own for a Team ID to actually work, and show it as a checklist beside the code, with the Showdown paste as the fallback for people playing on sim. This directly answers the documented Champions failure mode ("you'll have to purchase the held items and unlock the Pokémon"). It is the one thing neither a code, nor a paste, nor a screenshot gives the audience — and it makes the creator's link feel like a service to their viewers rather than a traffic favour to us.
`TICKET: "What you need to own" item/species checklist for Champions replica teams | priority: Medium | confidence: med`

**Deliberately not recommended:** a vertical/Shorts card (the 1080×1920 `wrapped` style already exists); anything Patreon-integration-shaped (prior R4 reports already proposed it; 4.3 is the cheaper 80% of it); chasing the code-list SEO farms.

## 5. Outreach

Drafted, UNSENT, at `/home/user/VGC-Team-Report/.swarm/drafts/r4-creator-outreach-14-12-26.md`. Public handles only, no contact details. **Nothing was sent to anyone.**

## 6. Blockers for the swarm lead

- `WebFetch` has no DNS egress here, so this is snippet-level research. The claims most worth re-verifying by hand before anyone builds on them: the **10 replica-share-slot limit and overwrite behaviour** (fan guides only, and 4.2's pitch leans on it), the **exact Team ID format** (sources split 10-char alphanumeric vs 10-digit), and **X's current link-reach penalty** (Buffer's data is Oct 2025; X product has since said the reply hack is unnecessary).
- Two prior R4 reports mis-identify our own domain as a competitor; worth correcting wherever those conclusions were carried forward.

## Sources
- [RK9 — Submitting Champions Team List](https://support.rk9.gg/kb/article/59-submitting-champions-team-list)
- [RK9 — Submitting your VGC Team List](https://support.rk9.gg/kb/article/9-submitting-your-vgc-team-list)
- [Serebii — Champions Replica Teams](https://www.serebii.net/pokemonchampions/replicateams.shtml)
- [Victory Road — Champions Replica Teams](https://victoryroad.pro/champions-replica/)
- [Victory Road — Champions Replica Teams, Reg M-A](https://victoryroad.pro/champions-replica-m-a/)
- [Victory Road — SV Team Reports](https://victoryroad.pro/sv-reports/)
- [Victory Road — SV Rental Teams](https://victoryroad.pro/sv-rental-teams/)
- [Destructoid — Best replica team codes and how to use them](https://www.destructoid.com/best-replica-team-codes-in-pokemon-champions-and-how-to-use-them/)
- [Insider Gaming — Best Pokémon Champions replica teams](https://insider-gaming.com/best-pokemon-champions-replica-teams/)
- [Insider Gaming — More Champions team slots for free](https://insider-gaming.com/how-to-get-more-pokemon-champions-team-slots-for-free/)
- [ProGameGuides — Pokémon Champions Team Codes](https://progameguides.com/codes/pokemon-champions-team-codes/)
- [Vandal — Pokémon Champions best replicated teams](https://vandal.elespanol.com/en/pokemon-champions/pokemon-champions-best-replicated-teams.html)
- [Bulbagarden — Champions axes local communication; VGC Handbook update](https://www.bulbagarden.net/threads/pokemon-champions-axes-local-communication-options-new-information-released-in-vgc-handbook.310263/)
- [Bulbagarden — 2026 Worlds results and teams](https://bulbagarden.net/threads/2026-pokemon-vgc-world-championships-results-and-teams-takuma-yamazaki-is-your-2026-world-champion.311448/)
- [Buffer — Do posts with links affect performance on X?](https://buffer.com/resources/links-on-x/)
- [Washington Times — Musk on deprioritising links](https://m.washingtontimes.com/news/2024/nov/26/elon-musk-hints-x-deprioritizes-links-keep-users-p/)
- [SAN — Even our tech overlords don't know how X works](https://san.com/cc/even-our-tech-overlords-dont-know-how-x-works-is-there-hope-for-the-rest-of-us/)
- [Cloudflare Radar DOM scan showing pokepaste `noindex`](https://v2.radar.cfdata.org/scan/cf8a8ae1-1677-4444-bd63-2070752d6dbf/dom)
- [Smogon — Pokemon Draft Lab (Discord link preview)](https://www.smogon.com/forums/threads/pokemon-draft-lab-draft-league-all-in-one.3792163/)
- [MetaVGC](https://www.metavgc.com/) · [MetaVGC team builder](https://www.metavgc.com/team-builder) · [MetaVGC Worlds 2026](https://metavgc.com/tournaments/worlds-2026)
- [PokeTools — Champions team builder](https://www.poketools.com/champions-team-builder)
- [Dittobase — Champions team builder](https://www.dittobase.com/champions/team-builder)
- [Pikalytics — Champions team builder](https://pikalytics.com/team/championstournaments)
- [Pokebase — Pokémon Champions teams](https://pokebase.app/pokemon-champions)
- [Pokemon Zone — Wolfey Patreon Tournament, Champions #5](https://www.pokemon-zone.com/champions/tournaments/wolfey-patreon-tournament-pokemon-champions-5/)
- [Limitless VGC — Emilio Forbes results](https://limitlessvgc.com/players/157/results)
- [Limitless standings — LA Regional 2026](https://standings.limitlessvgc.com/0028/player?p=1)
- [VGC Reflections podcast — What do Pokémon pros think of Pokémon Champions](https://www.buzzsprout.com/2402237/episodes/19051015-what-do-pokemon-pros-think-of-pokemon-champions)
