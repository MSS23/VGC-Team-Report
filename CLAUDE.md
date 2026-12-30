# VGC Team Report

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, vitest + Cypress. Vercel (Pro), Neon Postgres, Clerk auth, PostHog analytics.

Paste a Pokémon Showdown team → get a shareable VGC team report. Supports classic VGC formats and Pokémon Champions Reg M-A/M-B/M-C/M-D (nested supersets; M-D is current, Dec 2 2026 – Mar 3 2027), which uses **SP (Stat Points: 66 total, max 32 per stat)** instead of EVs.

> **Live format — read this before reasoning about "current".**
> **Reg M-D has been the live format since 2 Dec 2026** (it runs to 3 Mar 2027; the sets are additive, so everything legal in M-C stays legal), and it is the newest format the code supports. Do not treat M-C as the live format. Releasing M-D to production is held until Manraj says ship (see Git & deploy policy).

## Environment quirks (read first)

- The project path contains `&` (`Projects & Code`). This **breaks npx and npm cmd shims** on Windows — `npx tsc` resolves to a garbage path and dies. Always invoke binaries directly with node from Git Bash:

```bash
cd "/c/Users/msidh/Documents/Projects & Code/VGC Team Report"
node scripts/with-heavy-lock.mjs node scripts/check.mjs   # FULL GATE: eslint → cold tsc → vitest → next build → Playwright smoke (= npm run check)
node node_modules/typescript/bin/tsc --noEmit --incremental false   # type-check (COLD — see below)
node node_modules/vitest/vitest.mjs run           # unit tests
node node_modules/next/dist/bin/next build        # prod build
```

- `scripts/check.mjs` stops at the first failure and prints a step/PASS-FAIL/time table. Flags: `--no-build`, `--only=lint,typecheck,test,build,smoke`, `--clean` (delete `.next` and new root `*.tsbuildinfo` at the end — use it on this nearly full disk). Lint warnings don't fail it; errors do. The build and smoke run with `.env.local` blanked, so never deploy that `.next`. Full flow: `AGENTS.md` → "Local gate".

- **The type gate must run cold.** `tsconfig.json` keeps `incremental: true` so `next build` stays fast, but a warm root `tsconfig.tsbuildinfo` has previously masked real errors — a green warm `tsc` is not evidence. Always pass `--incremental false` (or run `npm run typecheck`, which is exactly `tsc --noEmit --incremental false` and is the same command CI runs). Never treat a bare `tsc --noEmit` as the pre-commit gate.

- If you must run npx (e.g. the Vercel CLI), `cd ~` first — any cwd without `&` works.
- **Overnight swarm container:** run `source scripts/swarm-setup.sh` FIRST, before `npm install`. It clears the proxy vars that cause npm ECONNRESET, sets `CYPRESS_INSTALL_BINARY=0` (the Cypress CDN 403s through the proxy), and runs the connection preflight. Credentials arrive as **env vars** (`LINEAR_API_KEY`, `DISCORD_BUILDS_WEBHOOK`) — there is no `.env.local` in the container; `linear.sh` resolves env-first. If the preflight reports an integration missing, **skip it for the whole run and say so in the report — do not retry it.** The Linear-webhook-fix P0 is stale: it has been merged on main since May; don't re-verify it.
- Vercel CLI is not installed globally, but CLI auth exists on this machine (`$APPDATA/com.vercel.cli/Data/auth.json`), so `cd ~ && npx -y vercel <cmd>` works.

## Architecture map

| Path | What lives there |
|------|------------------|
| `src/lib/parser/showdown-parser.ts` | Showdown paste → `ParsedTeam`. No EVs line ⇒ all-zero spread. |
| `src/lib/parser/paste-lines.ts` | The line rules of a paste (spaces, line endings, fields split over several lines, titles, blocks, spread lines, `@ Item`). The parser, hidden-field redaction, `extractSpecies` and the team graphic share them. Never add a second copy of a rule: a mismatch leaks fields the author hid. A stray blank line inside a set is dropped here, and `pokemonBlocks` gives the blocks that are Pokémon, in the parser's order. It is in the homepage's first-load JS: never import a dex into it. Brackets hold a species only if `src/lib/data/species-names.ts` (names and forms only, 7 KB gzipped) knows it, anything else is a note; add new species there, its test fails until you do. Redaction fails closed: when EVs or IVs are hidden, no line keeps spread numbers, and a header such as `SP: 1 HP (Pikachu) @ Light Ball` keeps only its species and item. When natures are hidden, no line keeps a nature, with any note or layout; only a nickname such as `Timid (Pikachu)` stays, with no number, label, `@`, spread word or `Nature` in it. `src/lib/data/move-ids.ts` (move names only, 4.5 KB gzipped) tells the move `- Protect (Miraidon)` from the nickname `- Ace (Miraidon)`; add new moves there in their real spelling, its test fails until you do. `isNicknamedHeader` decides from the line alone if a line with a species in brackets is a Pokémon: a gender or an `@` always makes it one, whatever the nickname looks like (`- Protect (Raichu) (F)`, `252 HP Atk (Raichu) @ Life Orb`, `Item: Berry (Raichu) (F)`). Only without them can it be a set line with a note (`isNotedHeader`). Directly below another set line it is one. Below a blank line it starts a Pokémon, as in `252 HP Atk (Ditto)`, `- HP Atk (Ditto)` or `Item: Berry (Ditto)`, whatever stands below it. `continuesSet` keeps only two with the set above: a known move with nothing but moves below it that the set can hold (`- Protect (Miraidon)` above `- Thunderbolt`; the whole text before the last brackets must be the move in its real spelling, with its own punctuation only (`isMoveSpelling`), so `- Fly / Ace (Ditto)`, `- Fly [Ace] (Ditto)` and `- F.L.Y (Ditto)` are nicknames), and a note about the set above itself (`isOwnNote`: its own species, or `Ability: As One (Glastrier)` below Calyrex). Add no other exception there: three rounds of them lost Pokémon. Never reject a header anywhere else; ask `namesPokemon` only of the first line of a block. The redactor writes only the species of such a header, because the lines that proved it can be hidden. When items are hidden, an item goes wherever it stands: after an open `@` on the next line, after `Pikachu (M)@`, after `Item:`, cut in half by a line break, or loose in a set line, even as `- Light Ball`. Below a hidden field with no value yet (`Item:`, `@`, `EVs:`, `Nature:`), list lines are hidden up to the first known move (`openFieldValues`); a real move such as `- Metronome` stays, except directly below an open item. Below a blank line, a line that names a known species is always the next Pokémon (`opensPokemon`), asked before any rule that joins lines; the one exception is an item with a note about its own Pokémon, such as `Light Ball (Pikachu)` below `Pikachu @`. An item can then be split over two Pokémon, so both halves are hidden (`withoutItemHalf`, `openFieldValues`), except in a complete ability or Tera Type (`KNOWN_VALUE`: add a new ability when `paste-lines.test.ts` names it). Redaction must stay linear in the size of the paste: look names up a few words at a time, never every start of a line, and join no more text to a line over `LONGEST_LINE`; the same test file times hostile pastes. `src/lib/data/item-ids.ts` (item names only, 3 KB gzipped) tells the item in `Ace@Light Ball (Pikachu)` from the nickname `S@sh (Pikachu)`; add new items there, its test fails until you do. A nickname that contains an item name is dropped, the species stays. `splitItem` is the one place that finds the `@` of the item, also for the species editor (`paste-edit.ts`): the `@` after the last species in brackets (and its gender) wins over an `@` in the nickname, as in `Mew@home (Raichu) (F) @ Life Orb`, `@Ace (Raichu) @ Life Orb` and `A (Mew)@B (Raichu) (F) @ Life Orb`. `nicknamed` asks it which brackets hold the species. When items are hidden, a nickname with a leading or spaced `@`, or with an `@` after a species name, is dropped; the species and gender stay. With any field hidden, a line below the header that the parser does not read is dropped (`isReadLine`). Invisible characters (zero-width, soft hyphen, all of Unicode Cf, default ignorables, control characters) go through `src/lib/parser/invisible-characters.ts` first: nothing inside a word, a space between two parts of a set. Never strip them elsewhere: joined parts such as `TimidNature` match no rule and leak. |
| `src/lib/sharing/paste-limit.ts` | `MAX_PASTE_LENGTH` (16,000) and its messages. It counts for every paste in a report: `paste` and each `matchupPlans[].opponentPaste`. Add a new stored paste field to `pasteLengthError`. `reportJson` (`src/lib/api/report-json.ts`) enforces it for every write of `shares.data` and `share_versions.data` (share, drafts, fork, restore, claim, migrate); `validateQuickPaste` does it for `quick_shares`. Never `JSON.stringify` a report into SQL: `paste-cap-writes.test.ts` fails. The one exception is the history copy (`originalJson` in `keepHistory`, `src/lib/api/report-history.ts`): a save that shortens an older, longer report first keeps the original in `share_versions`, whatever its length and also within the ten minute window. If that copy fails, the save is refused with 503 and the report stays as it is. It can be read and compared, not restored. Every route that overwrites the data of a report calls `keepHistory` first, also when `POST /api/share` finds the report by its team paste. Drafts have no history page: a draft over the limit is never overwritten or deleted by a publish (`isLongDraft`), and the shorter version becomes a new draft. Only `pasteLengthError` and `isPasteTooLong` decide if a stored paste is over the limit. Never compare a length in SQL: Postgres counts an emoji as one character, the limit counts two. It is not in `ShareableStateSchema`, because that schema also reads older, longer reports. Code that parses many stored pastes in one request (`species-spreads.ts`) skips longer ones. Other server readers stop at the limit: `extractSpecies` reads only the Pokémon that end within it (`withinPasteLimit`), because the text after a cut can be part of a name (`Light Ball` above `(Raichu)`). `isDifferentTeam` reads the whole paste. Every list, page and image that shows a stored report reads its species through `publicSpecies`, or its paste through `publicPaste` (both `redact-paste.ts`), never `extractSpecies` on the raw paste: `redact-readers.test.ts` fails. `publicPaste` gives nothing for a longer paste with hidden fields, because a cut can remove the line that marks a value as hidden. Parser and redaction code must stay linear in the paste size: never use a regex with an unanchored `\s*`/`\s+` before a required character, or one that can restart at every bracket. |
| `src/data/tournament-teams.ts`, `src/components/tournaments/` | Real teams from recent tournaments, on Explore (`TournamentTeamsSection`, `#tournament-teams`), the homepage and `/champions` (`TournamentTeamsPreview`). They are repo data, never rows in the database, and never shown as reports of users: no author, views or likes. Add a team only with a placing that its source records, its own team link and the results link, and say if the event is official or community. Sources publish no stat spreads: never add one, the paste has no `EVs:` or `SP:` line. Types are stored with each set, so the homepage loads no dex; `tournament-teams.test.ts` checks them, and that every team is legal and detected as the current regulation. When the regulation changes, replace the teams. |
| `src/data/vgc-events.ts` | The events of `/tournaments`, `/champions` and their JSON-LD. `eventsByDate(today)` splits them into upcoming and finished; both pages revalidate daily, so nobody moves an event by hand. `regulation: null` shows "regulation to be confirmed": use it when the sources disagree. |
| `src/lib/data/tags.ts` (`CURRENT_CHAMPIONS_REG`), `src/lib/analysis/detect-regulation.ts` | The one place that names the current Champions regulation. A team with any Champions signal is detected as it, never as the earliest regulation that fits. Detection runs only for a report without a regulation tag; never rewrite stored tags. |
| `src/data/champions-sample-teams.ts`, `src/data/retired-sample-pastes.ts`, `src/lib/parser/sample-paste.ts` | The sample teams (legal in the current regulation, always labelled as samples or examples), the samples that the site no longer shows, and `isSamplePaste`, the only check for an untouched sample (homepage, share and drafts APIs). A paste is a sample exactly when it parses to the same Pokémon as a sample: every parsed field, the order and the count. When you replace a sample, move its old paste to the retired list, or an untouched copy in a browser is saved as a real team. Never compare the text: `252HP` is the sample, `2 52 HP` is an edit. A team title, the level and lines that the parser does not read do not count. It compares `parseEveryPokemon`, which is `parseShowdownPaste` without the limit of six, so a seventh Pokemon is an edit and a block that the parser drops (`Unknown`) is not. Never count blocks yourself. It loads the parser, so the homepage gets it from the lazy `analyze-team` chunk: `parseTeam(paste, onSample)` answers in the same render as the team, and nothing is saved before that. |
| `src/lib/analysis/stat-calculator.ts` | Stat formulas + Champions SP: `convertToChampionsSp` (EV→SP, passthrough for SP-form pastes), budget constants. |
| `src/lib/validation/champions-legality.ts` | Reg M-A/M-B/M-C/M-D legality (`getChampionsDex(reg)`): dex, per-reg Mega Stones, restricted (max 2), item/species clauses, SP/EV budgets. |
| `src/lib/data/` | Champions dexes, mega list, natures, base stats. |
| `src/components/report/` | Report UI — `PokemonCard`, `PokemonDetailSlide` (via `pokemon-detail/`), `SpeedTierChart` all derive SP via `convertToChampionsSp`. |
| `src/lib/utils/team-card.ts` | The content of the saved team card, of its preview in the Share dialog and of the link preview: `teamCardMembers` (Pokémon, form, ability and item), `teamCardHeader` (title and credits), `CARD_COLORS`. The ability is that of the form shown: a base form next to its Mega Stone never shows a pasted ability that only the Mega has. When the author hides items, it gives no item, no Mega that comes from a stone, and no pasted ability that the base form cannot have, also to the owner. It knows that from `abilities` in `pokemon.ts`, so keep that list complete (`team-card.test.ts` checks it against the dex). There is no setting that hides abilities. Never read items or abilities for a shared picture from `parsed`. |
| `src/lib/sharing/link-preview-image.tsx` | The 1200x630 link preview of a report on X and Discord (`renderLinkPreview`), also the stored Blob card and `/api/team-graphic?style=wide`. It is the saved team card (`TeamCardExport.tsx`) laid out for satori with larger text: change the two together, then raise `OG_CARD_VERSION` in `og-image.ts`, so that X and Discord fetch the picture again. It reads the site font from `src/lib/sharing/fonts`. |
| `src/lib/analysis/damage-calculator.ts`, `calc-benchmarks.ts` | The damage calculator of the Pokémon slides, on `@smogon/calc`, which is vendored (`vendor/README.md`) because npm has no Reg M-D. Wrong damage is worse than none: an unknown species, move, item, ability or nature throws a message that the author sees. `withMegaForm` turns the holder of a Mega Stone into its Mega. Champions descriptions name the unit (`32 SP HP`). The example opponents must be legal in the current regulation; a test checks it. When the regulation changes, check that the calculator knows its Pokémon, moves and items. |
| `src/lib/analysis/item-boosts.ts` | The stats that a held item multiplies on the stat bars, as `stats` and `multiplier`. Multiply the stat on screen, never a stored value. |
| `src/components/report/ReportUnits.tsx` | The report-wide EV/SP switch, shown once per report (`ReportUnitsBar`, above the team). `StatView` (`evs`, `sp`, `stats`) picks both the label and the values of a tournament sheet, on screen and exported. Never write the unit by hand. |
| `src/components/ui/Button.tsx`, `Card.tsx`, `src/components/layout/PageContainer.tsx`, `src/lib/utils/cn.ts` | The shared look: `Button`/`buttonClass` for every action, `Card` for surfaces, `PageContainer` (or the `page-container` class) for the 1024 px column, `cn` to join classes (the last one wins). Text sizes, radii and colours are tokens in `src/app/globals.css`; ESLint rejects `text-[Npx]`. Scale and rules: `docs/DESIGN.md`. |
| `src/components/report/PokemonSprite.tsx`, `FallbackSprite.tsx` | `PokemonSprite` follows the gen theme and print mode; `FallbackSprite` (own file, so it never loads `useTheme`) is the theme-independent sprite with the URL fallback chain (`proxied` for canvas capture). Use one of these, not a local `<img>` fallback copy. |
| `src/hooks/useBrowserPrint.ts`, `src/lib/utils/print-images.ts` | The browser's own print shows `PrintableReport`, as Export All Slides does. Nothing can load after `beforeprint`, so a shared report stays on its loading screen until `printReady`: the printable report (`src/lib/utils/print-module.ts`) is there and its pictures have loaded, one of them failed, or `PRINT_WAIT_MS` (1.5 s from the moment the report data is there, for both together) has passed. Without the printable report the browser prints the slide on screen, and the export button tries the download again. Never let the report wait for a download without that deadline. A print right after the report appears must give every page. Print layout rules: `docs/DESIGN.md` → "Print". |
| `src/app/s/[id]/shared-report.tsx` | Puts the interactive report (`HomePageClient`) in place of the server hero after hydration, on `/s/[id]` itself. Never redirect to `/?s=<id>`: the page then gets the homepage's canonical and social tags too. Older `/?s=<id>` links still open. |
| `src/lib/sharing/og-sprite.ts` | Server-side sprites for `next/og` renders (team graphic, Mega og:image): `resolveOgSprite` fetches the static HOME → dex → gen5 PNGs (resvg draws nothing for GIFs), checks PNG bytes, returns a data URL or null (draw no sprite). `resolveOgPng` does the same for one URL, such as the sheet of item icons. Never pass a raw Showdown URL to `ImageResponse` — a 404 body fails the whole image. |
| `src/app/s/[id]/opengraph-image/route.ts` | Link-preview card for a report with no stored Blob card that matches its current data (`src/lib/sharing/og-image.ts`; a stale card is never advertised). Cached 30 s for every report, so hiding a field or going private takes effect. Always 200 PNG: private, missing and failed all return the same branded image. Give link preview bots this URL, never one under `/api/`: `isSuspiciousRequest` answers 403 there to a request with no Referer, Origin or Sec-Fetch header. `/s/[id]` has no `loading.tsx` on purpose: it would send 200 before `notFound()` can set 404. |
| `src/app/champions/[pokemon]/` | SSG mega guide pages (SEO-critical). |
| `src/app/api/cron/`, `src/app/api/cleanup/` | Crons in `vercel.json` (UTC): `cleanup` daily 03:00 (purge soft-deleted/stale shares), `daily-ops` daily 09:00 and `weekly-report` Fri 17:00 → Discord #builds, `posthog-errors` Mon 08:00 (PostHog errors → Linear tickets), `weekly-digest` Mon 09:00 (user emails via Resend). Keep crons daily/weekly max. |
| `src/lib/db.ts` | Neon client + the whole schema in `ensureTable()` (run by `GET /api/setup`). `src/lib/db/migrations/*.sql` are hand-applied; nothing runs them. |
| `src/hooks/useShareFlow.ts`, `useShareUrl.ts` | Sharing from the page. Visibility and comments belong to one report and one account. `closeReport` ends both: it runs for New Team and imports (`clearStoredShare`), a new address and a change of account, and a new way to start a report must call `clearStoredShare`. It raises `session`, which sets the choices back to link-only without comments; a shared report then takes them from its own fetch. After every `await`, compare with `sessionRef`: an answer for a closed report, also of the clipboard, changes nothing. A fork starts private and without comments. Only a share with a new id makes the caller the owner, because collaborators can reshare too. |
| `src/hooks/useAutoDraft.ts` | Drafts of signed-in users. Each team has a session with its draft id, a creation key (UUID) and a queue of saves. `vgc-draft-id` holds `{key, id, paste}`: a reload uses it only for the same paste (`resumeStoredDraft`), and a late answer changes it only when the key is its own, because all tabs share the storage. `POST /api/user/drafts` derives the id of a new draft from the owner and the creation key (`draftIdFor`), so a create that is sent twice updates one row. There is no column for the key. When `/?draft=` opens a draft, `loadDraft` (`useHomePage.ts`) applies its summary, notes and plans only to the analysis of its own parsed team, because the team that the browser restores can be analyzed in between. |
| `src/lib/api/` | Shared route helpers — use instead of a local copy: `ids.ts` (share/collection ids, edit tokens, `STRICT_SHARE_ID_RE`/`ShareIdSchema`), `display-name.ts` (`clerkDisplayName`), `search-vector.ts` (`weightedSearchVector` for share INSERT/UPDATE), `json-body.ts` (`readJsonBody`: malformed JSON → 400), `report-summary.ts` (`reportSummaryFields` for `user/*` list rows). |
| `src/lib/collaboration-access.ts` | Editor checks: `hasEditorAccess` (owner or accepted collaborator), `isAcceptedCollaborator` (share row already loaded), `collaborationAccess(id)` (id + auth + editor check → 400/401/403 for collaboration routes). |
| `src/components/layout/PageNavbar.tsx`, `PageFooter.tsx` | Site chrome. Header: four jobs (Create, Explore, Champions, Compare) plus "More"; links stay in the prerendered HTML (`PersistentNavbar.ssr.test.tsx`). Site pages use the user's gen-theme accent (rose by default); pages no longer roll a random accent. `applyRandomAccent` in `src/lib/utils/random-accent.ts` is unused and kept only until the accent policy is confirmed. |
| `src/hooks/useConsentDecided.ts` | One prompt at a time: anything that opens by itself (What's new, tour offer, swipe hint, install prompt) waits for the cookie answer. The cookie notice is in the page flow at the top (`#cookie-banner` in `layout.tsx`), never floating. |
| `src/lib/utils/safe-storage.ts` | SSR-safe localStorage (`readStorage`/`writeStorage`/`readStorageJSON`/…) and every key in `STORAGE_KEYS`/`STORAGE_KEY_BUILDERS`. Use for all localStorage access; never rename a key. |
| `.claude/scripts/linear.sh` | All Linear/Discord API helpers. `source` it first. |

## Git & deploy policy

**Commit locally after every task. NEVER push without an explicit user signal** ("push", "deploy", "ship", "go live"). Ambiguous ⇒ ask.

**Branch flow (dev branch):**

- `dev` is the long-lived integration branch. Each change gets its own short-lived local branch (`fix/…`, `feat/…`, `chore/…`), squashed to ONE commit, merged into `dev` locally, then the branch is deleted locally (and remotely if it was ever pushed). Feature branches are normally never pushed.
- Never open or merge a GitHub PR whose head is `dev` — GitHub auto-deletes head branches after merge.
- Every change is reviewed by a different model from the one that wrote it (Codex reviews Claude-written code and vice versa) before it is merged into `dev`.
- Gate before merging into `dev`: `npm run check` (or `node scripts/check.mjs`) passes.
- Production promotion = merge `dev` into `main` locally, push `main`, then the manual production deploy (see Deploy model). Only with Manraj's go-ahead or a standing rule he has set. Reg M-D format work is held until he says ship.
- Batch work and push at most once per working session.
- Agents on Manraj's PC: never create git worktrees, clones, or copies of the project (the disk is nearly full). Use `git switch` in the one folder, and delete build output you created (`node scripts/check.mjs --clean`).

Pre-commit gate — every commit, no exceptions (delegate to the `verification-gate` subagent to keep output out of context): `npm run check` — eslint, cold tsc, vitest, build, smoke must all pass. Never commit broken code. Two failed fix attempts ⇒ stop and ask.

Commit messages: `VGC-XX: description` for Linear work, `fix:`/`chore:`/`ci:` otherwise.

**Deploy model (two steps — pushing is NOT going live):**

1. Pushing builds nothing. Vercel never builds from Git (`git.deploymentEnabled: false` in `vercel.json`), so there are no automatic previews.
2. Production (`pokemonvgcteamreport.com`) updates only by a manual deploy on Manraj's explicit yes ("promote"/"go live"): `vercel pull --yes --environment=production` → `vercel build --prod` → `vercel deploy --prebuilt --prod`, then verify the live URL.

Vercel usage is dashboard-only (vercel.com/dashboard → Usage); Claude can't query it. Neon is on the 512MB free tier — never add autosave/snapshot-style DB writes without checking storage impact (July 2026: `share_versions` snapshots consumed 447MB).

## CI

`.github/workflows/ci.yml` is manual-only (`workflow_dispatch`) and runs `npm run typecheck`, `npm run lint` (errors fail, warnings do not) and `npm test`. The local gate (`npm run check`) is the real check.

## Linear workflow

At session start: `source .claude/scripts/linear.sh && linear_get_in_progress`, list the tickets, then work through them without asking between each:

1. **Bugs always first** — the `no-claude` label never applies to bugs. Non-bug issues with `no-claude`: skip entirely.
2. Remaining tickets by priority.
3. Per ticket: implement → `verification-gate` → commit `VGC-XX: …` → next. Record each ticket's issue UUID + title + commit sha for later.
4. Nothing is pushed until the user says so.

On the push signal: `git push origin main` (once), then hand the recorded `VGC-XX | UUID | title | sha` lines to the `linear-discord-updater` subagent (posts commit comment, moves to In Review via `$STATE_IN_REVIEW`, notifies Discord #builds). If Linear/Discord fail, the push still stands — report which tickets need manual follow-up. Confirm: "Pushed N commits (no cloud build) → Linear/Discord updated for X, Y, Z. Say go live to deploy."

## Subagents (`.claude/agents/`, local-only — `.claude/` is gitignored)

| Agent | Use |
|-------|-----|
| `verification-gate` | After every code change, before committing. Returns PASS/FAIL + failing lines only. |
| `ui-checklist-reviewer` | After touching any `.tsx`/styles. Checks the diff against the UI standards below. |
| `linear-discord-updater` | Only after a push happened. Handles all Linear comments + Discord notifications. |

## UI standards

All UI work follows `.claude/skills/ui-ux-pro-max/SKILL.md`: contrast 4.5:1, focus rings, aria-labels, keyboard nav, 44×44px touch targets, SVG icons only, semantic color tokens, one primary CTA per screen, `PageContainer` (1024 px), the text/spacing/radius scale in `docs/DESIGN.md`, 150–300ms transform/opacity animations, reduced-motion respected. Run `ui-checklist-reviewer` before shipping UI changes.

## Design skills

- **Source of truth:** the existing UI and its tokens in `src/app/globals.css` (accent palettes in `src/lib/accent-themes.ts`, rules in "UI standards" above). It always wins over any skill default, `design/taste.md` or component library. Never install or apply a new design system over it (no design.how Quartz/Glaze/Lime/Sodium, no theme swaps, no design-system-boss/build/migrate playbooks).
- **Install:** skills live in `.claude/skills/` (gitignored); `skills-lock.json` pins them. Restoring them (`npx skills@latest install`, project scope, never `-g`) downloads and runs a package, so ask Manraj first.
- **Before UI work:** read the source of truth and `design/taste.md`, then use emil-design-eng, apple-design and frontend-design. design-taste-frontend is not vendored here (it ships scripts and a Stop hook); use the user-level `taste-skill:design-taste-frontend` plugin (already installed on this PC), and only for its taste rules, never its redesign or gate flow. Never install, update or restore any skill or plugin without asking Manraj first. Propose 2–3 directions only for genuinely new screens with no existing pattern.
- **How they fit with ui-ux-pro-max:** ui-ux-pro-max is for picking or generating styles/patterns for NEW UI; `ui-review` is the pre-ship check; `token-mapping` is the read-only audit before restyling. Where they disagree, the repo's existing design wins.
- **Before restyling:** run `token-mapping` on the files you'll touch. It is a read-only report; use existing tokens and list gaps for Manraj rather than inventing new tokens.
- **Before shipping any UI change:** run `ui-review` (alongside `ui-checklist-reviewer`) on the changed screens against a local build at 390, 768, 1024, 1280, 1440 and 1920 px (keyboard, focus, loading and error states). It reports, it does not auto-fix: fix `blocking` items, list `should-fix` items in the PR or handoff. Save reports to `.ui-review/` (gitignored). Never click anything that writes to shared or production data.
- **Screenshots:** use Playwright with the Chromium already in `%LOCALAPPDATA%\ms-playwright`; never download more browsers. Never open a visible browser window: start every browser with `launchHeadless` from `scripts/browser.mjs`, which also sets a normal user agent (`src/proxy.ts` answers 403 to HeadlessChrome). ESLint rejects any other launch and `headless: false`. Take screenshots with `takeScreenshots` from the same file: it saves the six widths, and `SIZE_4K` is the 3840 px spot-check.
- **Components:** 21st.dev, Magic UI, OriginKit, MotionSites (see `ui-component-sources` in Manraj's Notion Agent HQ > Skills; it is not an installed skill). The 21st MCP now signs in with OAuth; its Claude Code plugin is `/plugin install 21st --marketplace 21st-dev/magic-mcp` (user-level, ask Manraj before installing).

## Production breakage

For genuine prod breakage: `git revert <commit>`, treat the user's "revert it" as the push signal, and remember prod also needs the manual production deploy. After the revert lands: notify Discord, move the Linear issue back to In Progress (`$STATE_IN_PROGRESS`). Use `/incident` or `/hotfix` for the structured flow.

## Slash commands

`/plan-week` Monday planning · `/cancel-build` revert + ticket back to In Progress · `/hotfix` emergency fix + post-mortem · `/incident` structured incident response · `/doctor` local env health · `/security-audit` npm audit + secrets + OWASP · `/competitive-intel` VGC tool/competitor scan · `/dead-code` unused exports/routes · `/onboard` contributor guide · `/linear-add` create Linear issue from conversation

## Conventions

- Follow existing patterns; focused diffs; no drive-by refactors.
- VGC is always level 50 — ignore pasted Level lines.
- New logic in `src/lib/` gets a vitest test beside it (`__tests__/`); regressions get a test that names the bug.
- `AGENTS.md` (for Codex/other agents) is a pointer to this file — don't duplicate content there.

## Agent skills

### Issue tracker

Issues are tracked in this repo's GitHub Issues via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Product, design, security, verify

Before a product, UI or security decision read `docs/PRODUCT.md`, `docs/DESIGN.md` or `docs/SECURITY.md`. To prove a change works, use the `verify` skill (`.claude/skills/verify/SKILL.md`).
