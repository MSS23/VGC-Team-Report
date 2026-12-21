# R4 — VGC Creator & Top-Player Sentiment on Team-Sharing Tools
**Date:** 2026-12-21 · **Agent:** R4 (UX Researcher) · **Run:** overnight swarm
**Scope:** what top-tier creators (Wolfey, Cybertron, Baek tier) actually do when they share a team, the tooling they and their casters already reach for, and what would earn us a link in a video description.

---

## 0. Method, limits, and how this differs from the 14-Dec report

- **Network:** per the swarm brief, `WebSearch` only. No page was fetched in full; no X/Twitter post was read directly. Everything below is from search-result snippets plus direct reads of this repo.
- **Attribution discipline:** I only attribute a statement to a named person where the search result surfaced that person's own post text. Those are marked with a direct quote and a URL. Everything else is described as a **pattern** or marked `[unverified]`. Several claims in this file are about *what tools exist*, which is checkable; claims about *what creators feel* are mostly inference and are labelled as such.
- **Relationship to `r4-creator-sentiment-14-12-26.md`:** that report is good and I have not re-derived it. Two of its five recommendations **have since shipped** (verified in git): the 1.91:1 card (`bc1982e feat(share): 1200x630 share card that survives X/Discord crops (VGC-416)`, `WIDE_GRAPHIC_SIZE = 1200×630`, now the OG default) and `Copy for Showdown` (`b25dc7e`, VGC-415). This report therefore covers **(a) what moved in the ecosystem in the last two weeks, (b) the creator/broadcast tooling layer the prior report did not look at, and (c) verbatim-evidenced posting patterns** — and does not repeat the OG-aspect-ratio or Showdown-copy arguments.
- One prior-report caution still worth repeating to the lead: the two May-2026 R4 reports mis-identify **our own domain** as a competitor. Do not carry those conclusions forward.

---

## 1. What creators currently use to share teams — and the friction

### 1.1 The two posting models, both now verifiable

Search surfaced the actual post text for two of the three named creators, across years, and they use **opposite** models. This is the most load-bearing distinction in this report, because a tool that suits one actively annoys the other.

**Model A — "result in public, build behind the paywall." Wolfe Glick.** His own posts carry a consistent formula: placement + an honest read on a Pokémon + a pointer to Patreon for the build. Verbatim from his posts:

> "Here's the team I used to finish second at the Pittsburgh Regional Championships! … **Rental Code + EV spreads + explanations up on Patreon!**" — [@WolfeyGlick](https://x.com/WolfeyGlick/status/1701243340170096974)

> "I placed 5th in a big online tournament with Magmar! … **Rental Code, EVs and explanation, and the live stream vod all up on Patreon!** Video in a few weeks" — [@WolfeyGlick](https://x.com/WolfeyGlick/status/1754195402784375257)

> "I played 6th in a 150+ player tournament with Mega Golisopod! **The team breakdown + rental is available on Patreon for all tiers**" — [@WolfeyGlick](https://x.com/WolfeyGlick/status/2097834886283293073)

> "Out in top 16! … **rental code + export are up on the Patreon.**" — [@WolfeyGlick](https://twitter.com/WolfeyGlick/status/1705982747133489612)

The last of those is a Champions-era Mega post, so the pattern is current, not historical. Two further points from the same search: his YouTube channel copy indicates the **full VOD is all-tiers while the team report sits at a higher tier**, and at least one post pairs the rental code with **custom-commissioned graphics** made by named artists ([post](https://x.com/WolfeyGlick/status/1498380083278532612?lang=en)), i.e. the visual is a deliberately produced asset, not a screenshot.

**The product implication is blunt: the EV spread and the written breakdown *are* the thing being sold.** Any tool whose default public view shows spreads is not neutral to this creator — it is a competing free substitute for his paid product. That is the single strongest reason a Wolfey-tier creator would decline to link a report tool, and it is a product problem we can fix, not a relationship problem.

**Model B — "paste in the main post, free." Cybertron / Aaron Zheng.** His posts put the build in the open with a short rationale in the tweet itself:

> "❄️🐴 Glastrier Trick Room! This team centers around Glastrier… You generally want to lead Indeedee/Dusclops or Incineroar/Dusclops to set up Trick Room, but there's also a fast mode with DD Dragapult. **Paste:** [pokepast.es link]" — [@CybertronVGC](https://x.com/CybertronVGC/status/1323620910973231104)

His long-form reports (2013 Worlds 3rd, 2014 Worlds) were hosted on **Nugget Bridge** ([author archive](http://nuggetbridge.com/author/cybertron/)), which no longer operates as a live report hub. Combined with the prior report's finding that Victory Road's written-report hub is ~11 months stale and recruited by Twitter DM, **the community's long-form team-report slot is vacant.** Creators on Model B have nowhere canonical to publish a writeup, so they compress it into a tweet; creators on Model A fill the gap with Patreon. Neither is a happy equilibrium and both are addressable.

I found **no** post text for James Baek on this topic; the only hit was a 2021 slide deck. Treat any claim about his sharing practice as `[unverified]` — I make none.

### 1.2 The repository layer, and its friction

**VGCPastes** (`@VGCPastes`, now branded "Champions MD") is the de-facto repository. Its Reg M-D update went live around **7 Dec 2026 with 171 teams and 154 replica codes**, plus an updated "Sandshrew" Discord search bot ([account](https://x.com/vgcpastes)). Documented frictions, all from the repository's own posts:

- **Submission is a DM queue.** "If you have a team you'd like to submit please let us know on Twitter or Discord" ([post](https://x.com/VGCPastes/status/1764741794938724789)); "If you have a team to share please tag us or submit on our Discord" ([post](https://x.com/VGCPastes/status/2042107582069010730)). There is no self-serve submission. A creator cannot publish; they can only petition.
- **The substrate is a Google Sheet, and it breaks on phones.** "Some mobile users are having trouble opening the sheet, our Discord's `submit-reg-ma-teams` channel has links to the replicas as well" ([post](https://x.com/VGCPastes/status/2042695109754654984)). Third parties have had to build an [unofficial search tool](https://github.com/Aiesar/vgc-team-repository-search) over it, whose README states all team data "belongs to VGCPastes and the players who built and shared the teams."
- **Codes decay, and everyone knows it.** The repository tells users to "DM us in Discord if Rental Code is not available anymore!" A separate tracker notes codes are **tied to a regulation** and that **authors can delete their shared teams, after which the code returns an error** ([champsdex](https://champsdex.com/posts/pokemon-champions-rental-teams-codes-2026/)). This independently corroborates the prior report's 10-slot/overwrite thesis from a second and third direction, and adds a new wrinkle: **revocation is deliberate and author-controlled**, not just accidental.
- **During a regulation transition there is a window where no paste exists at all.** VGCPastes, at M-C launch: "Pokepastes for these teams will be unavailable until Champions is updated in Showdown, but you can check stats by viewing the replica in game" ([post](https://x.com/VGCPastes/status/2042107582069010730)); and at M-D, "Champions is now live on Showdown and our Repository is updated with both Pokepastes and Replica Codes" ([post](https://x.com/VGCPastes/status/2043019220095734204?lang=en)). **For the first weeks of a new regulation the in-game code is the only artefact that exists.** We are a paste-first tool. That is a recurring, predictable blackout against us, four times a year.

### 1.3 The credit layer is fragmented and nobody verifies it

Credit is granted by third parties, inconsistently:

- [suckerpunch.gg/teams/replicas](https://suckerpunch.gg/teams/replicas/) tabulates **creator + Twitter handle + replica code**, sourced from VGCPastes — but several rows are blank. It lists DiaIingA as winner of the r/VGC Regulation M-D Kickoff Cup (3 Dec 2026) with **WolfeyGlick as runner-up**.
- [championscodes.com/codes](https://championscodes.com/codes/) is a tournament-results log (player, event, date) rather than a credit registry.
- [Victory Road](https://victoryroad.pro/champions-replica/) lists flag, player name, best result and code.
- A long tail of SEO guides ([Destructoid](https://www.destructoid.com/best-replica-team-codes-in-pokemon-champions-and-how-to-use-them/), [games.gg](https://games.gg/pokemon-champions/guides/pokemon-champions-best-replica-teams-codes/), [Insider Gaming](https://insider-gaming.com/best-pokemon-champions-replica-teams/), [game8](https://game8.co/games/Pokemon-Champions/archives/594181), [pokemonchampionsguide.com](https://pokemonchampionsguide.com/pokemon-champions/replica-team-codes/), [playerauctions](https://www.playerauctions.com/pokemon-champions-guide/tips-guides/best-replica-team-codes/), [gamingpromax](https://gamingpromax.com/pokemon-champions-best-replica-teams-codes/)) republishes the same codes with creator names, at different dates, with lists that disagree.

**I found no verification process on any of them.** I also found **no documented dispute, takedown policy or complaint** about uncredited reposting — so I will not claim creators are upset about it. What I *can* say factually: a creator's name travels attached to their team across at least eight sites they do not control, with no mechanism to correct it. Treat "creators resent this" as `[unverified]`.

---

## 2. Creator-specific needs

### 2.1 Stream legibility is a solved-but-fragmented problem, and we are absent from it

This is the part the 14-Dec report did not cover, and it is the most actionable new ground. A small ecosystem of purpose-built tools already exists specifically to put a VGC team on a screen legibly:

| Tool | What it is | Signal |
|---|---|---|
| [Teamsheet Graphic](https://chromewebstore.google.com/detail/teamsheet-graphic/iojdhogpjfkegdomgbnegegfbcbfehij) (Chrome) | Renders a visual graphic for OTS formats on Showdown | Listing's own pitch: makes reading the opponent's team "much easier and quicker" |
| [VGC OTS](https://github.com/robsonbittencourt/vgc-ots) (Chrome + [Firefox](https://addons.mozilla.org/en-US/firefox/addon/vgc-ots/)) | Fork of OpenTeamsheetGraphic that pins the OTS **above the chat log, fixed, constantly visible** | ~1,000 users, 5.0/3 ratings ([chrome-stats](https://chrome-stats.com/d/codeajknmgnkbobmhjeenehcmfhmegkf)) |
| [Lance's VGC Display](https://github.com/hughlance/Lance-s-VGC-Display) | **Twitch extension** for sharing a VGC team on stream: config page with team editor + library + display settings + preview, a compact on-stream view, and a separate responsive mobile viewer | Team library stays in the broadcaster's browser; only the selected team + display settings go to viewers |
| [Pokémon Team Stream Overlay](https://coboldthefox.itch.io/pokemon-team-stream-overlay/devlog) | Lets streamers display their team "without having to manage a large folder of sprites" | The pain being solved is sprite asset wrangling |
| [VS Recorder](https://chromewebstore.google.com/detail/vs-recorder-pok%C3%A9mon-vgc-a/fhmjjmjdcijeblnkkhckffbehppdbpob), [Extreme Speed VGC Companion](https://chromewebstore.google.com/detail/extreme-speed-vgc-compani/bfbjgdkcihehcfcncnmecmlmijoomoio?hl=en) | Adjacent VGC analytics/companion extensions | The extension surface is a normal distribution channel in this scene |

Three things follow. **First, the existence of a fork whose entire reason for being is "make the panel constantly visible" tells you the requirement: glanceable, persistent, no interaction.** Second, the Twitch extension stores the library *client-side* and publishes only the selected team — i.e. the broadcaster wants a staging area private and one team live, which is exactly a visibility model, not just a rendering model. Third, **none of these are us, and none of them produce a durable linkable page.** They are ephemeral display layers. We produce a durable page and no display layer. That is a complementary gap, not a competitive one.

I did **not** find a caster complaining on the record about broadcast team-sheet legibility. The inference "this is a felt pain" rests on the existence and adoption of four separate tools built to fix it, not on a quote. Labelled accordingly.

### 2.2 Spoiler control before an event

The need is real and structural, but my evidence for it is the rules, not creator statements:

- OTS reveals **six Pokémon, items, abilities, moves and Tera types, and omits EV and IV spreads**; the open sheet is generated from the closed submission and handed out before Round 1 (fan-guide sourced, flagged as such in search). OTS was introduced largely to counter **scouting** ([GameFAQs thread](https://gamefaqs.gamespot.com/boards/359435-pokemon-scarlet/80786734)); before it, sheets went only to organisers and judges.
- Showdown's developers have declined a separate OTS-only ladder because it would split the player pool ([Smogon thread](https://www.smogon.com/forums/threads/changing-open-team-sheet-decision-in-vgc-to-be-before-team-preview.3718165/)).
- Replica codes are **author-revocable** (§1.2), which is the only spoiler control the in-game system offers, and it is all-or-nothing and retroactive.

So: the line between "public" and "private" in this sport is **drawn exactly at stats and Nature**, it is drawn that way *because of scouting*, and a creator publishing before or during an event needs to sit precisely on that line. Our `redactPasteFields` already handles `evs | ivs | nature | item` and fails closed on malformed input (`src/lib/sharing/redact-paste.ts`) — the mechanism is right. What is missing is that the mechanism is **not named in the language the sport uses**, and **a viewer cannot tell whether a page is an OTS-equivalent view or a creator hiding things arbitrarily.** We even already generate a regulation-layout OTS PDF (`src/components/ui/OTSSheetModal.tsx`, vector via jsPDF, `teamToOpenSheet` in `src/lib/utils/export-paste.ts`) — the asset exists; the *framing* does not.

Note that our redaction set treats `item` as hideable, while official OTS **reveals** the item. Our field set and the sport's field set are not the same set, and nothing on the page reconciles them.

### 2.3 Embed / thumbnail quality

Verified in-repo:

- OG card is now 1200×630 and is the downloadable `wide` graphic (`src/lib/sharing/og-image.ts`). Styles available: `wide` (1200×630), `wrapped` (1080×1920), `compact` (800×600). Creator handle renders as `@{creatorName}`; tournament name renders. **`rentalCode` is still absent from the graphic** — it exists in `url-codec.schemas.ts` (`z.string().optional()`) and is plumbed through ~20 files, but `grep` finds it nowhere in `team-graphic-image.tsx` or the OG path. The prior report's 4.2 has not shipped.
- **We already ship an oEmbed endpoint and an iframe embed** (`src/app/api/oembed/route.ts` → `/embed/[id]`, 600×200, public-shares-only gate, 1-hour CDN cache). The embed page is a hardcoded dark card (`background: #0B0B1A`), 48px sprites, `noindex, nofollow`, with a clamped 3-line summary. This is a genuine asset nobody is told about — and in its current form it is **not** usable as an OBS browser source (no transparency, fixed dark palette, fixed 200px height, no sizing/scale params).
- **Flag for verification:** `src/app/s/[id]/page.tsx` renders an SSR hero and then client-redirects to `/?<querystring>` (`<ShareRedirectClient to={`/${qs}`} …>`). The unfurl and SSR hero are fine, but a viewer who lands from a video description and then copies their address bar gets a long query-string home URL, not the clean `/s/ID` a creator published. Worth confirming whether that is intended state-hydration behaviour; if it is, the creator-facing cost is that the shareable link does not survive being re-shared by the audience.

---

## 3. Features that would earn a link in a video description — ranked

Ranked by (evidence strength × how specific it is to creators × how little of it we already have).

1. **A public view that is credibly spread-free, and says so in the sport's own words.** Wolfey's posts are the evidence: the spread and the breakdown are the paid product. A page badged as an OTS-equivalent view — six mons, items, abilities, moves, Tera, *no stats, no Nature* — is linkable by a paywall creator **because it cannot cannibalise the paywall**, and is linkable mid-event because it matches what opponents would legitimately get anyway. This is the one feature that converts a "no" into a "yes" for Model A creators.
2. **A stream-ready view.** Four separate community tools exist to put a team on screen legibly; we have an embed endpoint and no stream story. A URL a broadcaster drops into OBS once and never thinks about again is a feature with no incumbent that also produces a *durable page*, which none of the incumbents do.
3. **Code durability as an explicit, dated promise.** Codes expire, get overwritten, are regulation-scoped, and are author-deletable — four independent mechanisms of decay, now triple-sourced. A dated, permanent page that says "code shared on <date>; codes get overwritten or withdrawn, this page keeps the build" is the strongest honest pitch we have, and a creator's six-month-old video description is exactly where it pays off.
4. **The creator's own funnel in the frame.** Links out to Patreon/YouTube/X *from the report*, and in the card. A creator links things that feed them. Today we render `@{handle}` and send traffic one way.
5. **A claimed, canonical "every team I've published" index.** `/creator/[name]` exists and keys on free-text — anyone can publish as "WolfeyVGC". Meanwhile the credit layer is eight unverified third-party sites. Carried forward from 14-Dec §4.4, unshipped; the new credit-fragmentation evidence strengthens it, and the impersonation hole makes it a prerequisite for approaching anyone.
6. **Working the first weeks of a regulation, when no paste exists.** Four times a year the in-game code is the only artefact. A code-first entry path matters for exactly the moments a creator is most likely to post.
7. **Rental/Team ID on the graphic.** Cheap, still not done, and the code is what the audience can act on. Folded into R3 below rather than given its own ticket.

---

## 4. Recommendations

Six self-contained items. Effort S/M/L, confidence high/med/low. **Deliberately product features, not outreach.** Items marked *carried forward* were proposed on 14-Dec and have not shipped; I restate them because the new evidence changes their priority, and flag them so the lead does not double-file.

### R1 — "Open Team Sheet view": a named visibility preset with a viewer-facing badge
**Effort: S/M · Confidence: high**
Add a one-click preset to the visibility controls that sets `privateFields` to the official line — hide `evs`, `ivs`, `nature`; **show** `item` — and badge both the rendered report and the share card: "Open Team Sheet view — stats and Nature hidden, as at official events." Show the creator a live "what a stranger sees" preview before publishing. Reconcile the mismatch noted in §2.2 (we treat `item` as hideable; official OTS reveals it) at least in the copy, so the badge is accurate. The redaction engine, the fail-closed normalisation and the regulation-layout OTS PDF all already exist — this is naming and surfacing, not new machinery.
*Why it earns the link:* it is the precise, legible guarantee a paywall creator needs before pointing an audience at a page, and it is the first thing I would want in place before anyone talks to a creator.
*Carried forward from 14-Dec §4.3, re-evidenced by the Wolfey post set.*

### R2 — Stream view: an OBS-ready browser source built on the embed we already have
**Effort: M · Confidence: med**
Extend `/embed/[id]` into a stream-legible variant: query params for size/scale, a transparent or chroma-key background alongside the current dark card, larger sprites, high-contrast type sized for 1080p downscale, and **no interaction required** — the VGC OTS fork's whole premise is that the panel should just stay visible. Keep the existing public-only DB gate and `noindex`. Document it in the share modal as "Add to OBS as a Browser Source" with a copy-URL button, and respect the OTS preset from R1 so a streamer can go live mid-event without leaking spreads.
*Why it earns the link:* no incumbent combines an on-stream display with a durable page, and a broadcaster who sets this up once has our domain on screen for a whole event. The lowest-risk version ships the params and contrast work only, and leaves transparency for a follow-up.

### R3 — Replica/Team ID as a first-class, dated, durable artefact
**Effort: M · Confidence: high**
Validate and normalise the Champions Team ID (accept the legacy rental format too), label it "Team ID (Replica Code)" for Champions regulations, **render it on every graphic style** (it is currently absent from `team-graphic-image.tsx` entirely), show it copyable at the top of the report, stamp it with "code shared on <date>", and add one sentence of durability copy: codes are regulation-scoped, get overwritten when a share slot is reused, and can be withdrawn by their author — this page keeps the full build. Add `rentalCode` to `ogCardFingerprint` so editing the code re-renders the card.
*Why it earns the link:* it makes the page strictly better than the code for the audience, and the durability claim is now supported by three independent sources rather than one fan guide.
*Carried forward from 14-Dec §4.2, unshipped; the revocation finding is new.*

### R4 — Claimed creator handles + outbound links + canonical index page
**Effort: M/L · Confidence: med**
Let a signed-in user claim a creator handle so `/creator/[name]` is not free-text (today anyone can publish as a real creator's name — this is a blocker for any outreach, not just a feature). Let them attach channel/X/Patreon links (`rel="me"`), render those on the report and in the card, and position the profile as "every team I have published," leaning on the fact that Pokepaste is `noindex` and we are not.
*Why it earns the link:* it gives back something the eight-site credit layer cannot — a page the creator controls, that points at their funnel. *Carried forward from 14-Dec §4.4; priority raised by §1.3.*

### R5 — Code-first entry for the first weeks of a new regulation
**Effort: M · Confidence: med**
We are paste-first, and for a window after every regulation flip there is no paste — VGCPastes said so explicitly at both M-C and M-D launch. Let a creator start a report from a Team ID plus a minimal manual roster (species/item/moves), produce the shareable page and card immediately, and offer a one-click "attach the paste when Showdown catches up" upgrade that preserves the URL. The photo-import path already behind `NEXT_PUBLIC_FEATURE_PHOTO_IMPORT` is a plausible accelerator for the roster-entry half.
*Why it earns the link:* it makes us usable in exactly the weeks creators post most and have the fewest options. Confidence is med because I have not verified how long the blackout actually lasts for M-D.

### R6 — Reconcile `/s/[id]` so the clean link survives being re-shared
**Effort: S · Confidence: low-med — verify the intent first**
`/s/[id]` SSR-renders a hero and then client-redirects to `/?<querystring>`. Confirm whether that is required for state hydration; if it is not, land on `/s/[id]` and hydrate in place, or at minimum rewrite the address bar back to the canonical `/s/ID` after hydration. A creator's description link should still be the clean link when a viewer copies it onward.
*Why it matters:* audience re-sharing is free distribution, and right now it propagates a query-string URL instead of our canonical one. Low confidence on the diagnosis, high confidence it is worth ten minutes of someone's time.

**Deliberately not recommended:** a vertical/Shorts card (the 1080×1920 `wrapped` style exists); a 1.91:1 OG card (shipped, VGC-416); `Copy for Showdown` (shipped, VGC-415); building a Patreon integration (R1 is the cheaper 80%); competing with the code-list SEO farms.

---

## 5. Outreach — DRAFT ONLY, NOTHING SENT

**No creator was contacted. Nothing was sent, DM'd, emailed, tweeted or posted.** Linear ticket **VGC-67 ("DM 5 VGC content creators with pre-built reports") was NOT actioned** and is explicitly out of scope for this run.

An unsent draft is at `/home/user/VGC-Team-Report/.swarm/drafts/r4-creator-outreach-21-12-26.md`, public handles only, no contact details, with a header stating it is unsent and awaiting human review. **My recommendation to the lead: do not send anything until R1 and R4 ship.** Approaching a top creator with a tool that (a) shows spreads by default and (b) lets strangers publish under their name is a one-shot reputational cost for no upside.

---

## 6. Flags for the swarm lead

- **Verify before building on it:** the length of the paste blackout after a regulation flip (R5 depends on it); whether the `/s/[id]` → `/?qs` redirect is deliberate (R6); whether the OTS PDF button actually renders for non-owner viewers of a shared report (it is wired into `HomePageClient`, which does serve shared state, but I did not confirm the non-owner branch).
- **Unverified by design:** no caster is on record complaining about broadcast legibility; no creator is on record complaining about uncredited reposting; nothing was found about James Baek's sharing practice. I have attributed none of these.
- **Already shipped, do not re-file:** 14-Dec §4.1 (1.91:1 card) and the Showdown-copy work.

---

## Sources

Creator posts (quoted above, snippet-sourced):
- [@WolfeyGlick — Pittsburgh 2nd, rental + EVs + explanations on Patreon](https://x.com/WolfeyGlick/status/1701243340170096974)
- [@WolfeyGlick — 5th with Magmar, rental + EVs + VOD on Patreon](https://x.com/WolfeyGlick/status/1754195402784375257)
- [@WolfeyGlick — 6th with Mega Golisopod, breakdown + rental on Patreon](https://x.com/WolfeyGlick/status/2097834886283293073)
- [@WolfeyGlick — Top 16, rental code + export on Patreon](https://twitter.com/WolfeyGlick/status/1705982747133489612)
- [@WolfeyGlick — rental code + commissioned graphics](https://x.com/WolfeyGlick/status/1498380083278532612?lang=en)
- [@WolfeyGlick — Charlotte win, rental + EV spreads on Patreon](https://x.com/WolfeyGlick/status/1749559261120569637?lang=en)
- [@CybertronVGC — Glastrier Trick Room, paste in the post](https://x.com/CybertronVGC/status/1323620910973231104)
- [Nugget Bridge — Cybertron author archive](http://nuggetbridge.com/author/cybertron/) · [2013 Worlds report](https://nuggetbridge.com/reports/swagger-god-aaron-zhengs-2013-3rd-place-vgc-world-report/)
- [WolfeyVGC YouTube](https://www.youtube.com/wolfeyvgc) · [Wolfe Glick — Wikipedia](https://en.wikipedia.org/wiki/Wolfe_Glick) · [Cybertron — Liquipedia](https://liquipedia.net/pokemon/Cybertron) · [Cybertron joins Beastcoast (names Baek as fellow creator)](https://upcomer.com/cybertron-joins-beastcoast-for-pokemon-vgc/)

Repository / sharing layer:
- [@VGCPastes profile — "Champions MD"](https://x.com/vgcpastes) · [Champions live on Showdown, pastes + replica codes](https://x.com/VGCPastes/status/2043019220095734204?lang=en) · [pastes unavailable until Showdown updates](https://x.com/VGCPastes/status/2042107582069010730) · [135 replicas, mobile sheet trouble](https://x.com/VGCPastes/status/2042695109754654984) · [submit via Twitter or Discord](https://x.com/VGCPastes/status/1764741794938724789) · [Reg H submission rules](https://x.com/VGCPastes/status/1675952209417367552) · [Reg H 103-team update](https://x.com/VGCPastes/status/1833593363985272955)
- [Unofficial VGCPastes repository search tool](https://github.com/Aiesar/vgc-team-repository-search)
- [Victory Road — Champions Replica Teams](https://victoryroad.pro/champions-replica/) · [SV Rental Teams](https://victoryroad.pro/sv-rental-teams/)
- [suckerpunch.gg — Champions Replica Teams](https://suckerpunch.gg/teams/replicas/) · [championscodes.com/codes](https://championscodes.com/codes/) · [How to use Replica Team codes](https://championscodes.com/guides/how-to-use-replica-team-codes/) · [champsdex — rental teams/codes](https://champsdex.com/posts/pokemon-champions-rental-teams-codes-2026/) · [vgcmulticalc teams](https://vgcmulticalc.com/teams/) · [pokecamp VGC teams](https://pokecamp.cc/en/champions/vgc-teams) · [game8 replica codes](https://game8.co/games/Pokemon-Champions/archives/594181) · [pokemonchampionsguide](https://pokemonchampionsguide.com/pokemon-champions/replica-team-codes/) · [Destructoid](https://www.destructoid.com/best-replica-team-codes-in-pokemon-champions-and-how-to-use-them/) · [Insider Gaming](https://insider-gaming.com/best-pokemon-champions-replica-teams/) · [games.gg](https://games.gg/pokemon-champions/guides/pokemon-champions-best-replica-teams-codes/) · [PlayerAuctions](https://www.playerauctions.com/pokemon-champions-guide/tips-guides/best-replica-team-codes/) · [gamingpromax](https://gamingpromax.com/pokemon-champions-best-replica-teams-codes/) · [joyfury](https://joyfury.com/best-pokemon-champions-rental-codes/) · [PokeFeed — Reg M-D](https://pokefeed.app/blog/pokemon-champions-regulation-m-d)

Stream / display tooling:
- [Lance's VGC Display (Twitch extension)](https://github.com/hughlance/Lance-s-VGC-Display) · [Twitch extensions list](https://twitch-tools.rootonline.de/twitch_extensions_list.php)
- [VGC OTS — GitHub](https://github.com/robsonbittencourt/vgc-ots) · [Chrome](https://chromewebstore.google.com/detail/vgc-ots/codeajknmgnkbobmhjeenehcmfhmegkf) · [Firefox](https://addons.mozilla.org/en-US/firefox/addon/vgc-ots/) · [chrome-stats](https://chrome-stats.com/d/codeajknmgnkbobmhjeenehcmfhmegkf)
- [Teamsheet Graphic (Chrome)](https://chromewebstore.google.com/detail/teamsheet-graphic/iojdhogpjfkegdomgbnegegfbcbfehij) · [Pokémon Team Stream Overlay (itch.io)](https://coboldthefox.itch.io/pokemon-team-stream-overlay/devlog) · [VS Recorder](https://chromewebstore.google.com/detail/vs-recorder-pok%C3%A9mon-vgc-a/fhmjjmjdcijeblnkkhckffbehppdbpob) · [Extreme Speed VGC Companion](https://chromewebstore.google.com/detail/extreme-speed-vgc-compani/bfbjgdkcihehcfcncnmecmlmijoomoio?hl=en)

OTS rules / norms:
- [GameFAQs — OTS and scouting](https://gamefaqs.gamespot.com/boards/359435-pokemon-scarlet/80786734) · [Smogon — OTS decision before team preview](https://www.smogon.com/forums/threads/changing-open-team-sheet-decision-in-vgc-to-be-before-team-preview.3718165/) · [alpensee — OTS contents / generated from closed sheet (fan guide, low trust)](https://alpensee.org/2026/08/04/your-first-steps-to-becoming-a-pokemon-champion/)

In-repo (read directly, not a web source): `src/lib/sharing/og-image.ts`, `team-graphic-image.tsx`, `redact-paste.ts`, `url-codec.schemas.ts`; `src/app/api/oembed/route.ts`; `src/app/embed/[id]/page.tsx`; `src/app/s/[id]/page.tsx`; `src/app/creator/[name]/page.tsx`; `src/components/ui/OTSSheetModal.tsx`; `src/lib/utils/export-paste.ts`; `git log`.
