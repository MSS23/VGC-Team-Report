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
| `src/lib/parser/paste-lines.ts` | The line rules of a paste (spaces, line endings, fields split over several lines, titles, blocks, spread lines, `@ Item`). The parser, hidden-field redaction, `extractSpecies` and the team graphic share them. Never add a second copy of a rule: a mismatch leaks fields the author hid. |
| `src/lib/analysis/stat-calculator.ts` | Stat formulas + Champions SP: `convertToChampionsSp` (EV→SP, passthrough for SP-form pastes), budget constants. |
| `src/lib/validation/champions-legality.ts` | Reg M-A/M-B/M-C/M-D legality (`getChampionsDex(reg)`): dex, per-reg Mega Stones, restricted (max 2), item/species clauses, SP/EV budgets. |
| `src/lib/data/` | Champions dexes, mega list, natures, base stats. |
| `src/components/report/` | Report UI — `PokemonCard`, `PokemonDetailSlide` (via `pokemon-detail/`), `SpeedTierChart` all derive SP via `convertToChampionsSp`. |
| `src/components/report/PokemonSprite.tsx`, `FallbackSprite.tsx` | `PokemonSprite` follows the gen theme and print mode; `FallbackSprite` (own file, so it never loads `useTheme`) is the theme-independent sprite with the URL fallback chain (`proxied` for canvas capture). Use one of these, not a local `<img>` fallback copy. |
| `src/lib/sharing/og-sprite.ts` | Server-side sprites for `next/og` renders (team graphic, Mega og:image): `resolveOgSprite` fetches the static HOME → dex → gen5 PNGs (resvg draws nothing for GIFs), checks PNG bytes, returns a data URL or null (draw no sprite). Never pass a raw Showdown URL to `ImageResponse` — a 404 body fails the whole image. |
| `src/app/s/[id]/opengraph-image/route.ts` | Link-preview card for a report with no stored Blob card that matches its current data (`src/lib/sharing/og-image.ts`; a stale card is never advertised). Cached 30 s for every report, so hiding a field or going private takes effect. Always 200 PNG: private, missing and failed all return the same branded image. `/s/[id]` has no `loading.tsx` on purpose: it would send 200 before `notFound()` can set 404. |
| `src/app/champions/[pokemon]/` | SSG mega guide pages (SEO-critical). |
| `src/app/api/cron/`, `src/app/api/cleanup/` | Crons in `vercel.json` (UTC): `cleanup` daily 03:00 (purge soft-deleted/stale shares), `daily-ops` daily 09:00 and `weekly-report` Fri 17:00 → Discord #builds, `posthog-errors` Mon 08:00 (PostHog errors → Linear tickets), `weekly-digest` Mon 09:00 (user emails via Resend). Keep crons daily/weekly max. |
| `src/lib/db.ts` | Neon client + the whole schema in `ensureTable()` (run by `GET /api/setup`). `src/lib/db/migrations/*.sql` are hand-applied; nothing runs them. |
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

All UI work follows `.claude/skills/ui-ux-pro-max/SKILL.md`: contrast 4.5:1, focus rings, aria-labels, keyboard nav, 44×44px touch targets, SVG icons only, semantic color tokens, one primary CTA per screen, `max-w-5xl`, 4/8px spacing rhythm, 150–300ms transform/opacity animations, reduced-motion respected. Run `ui-checklist-reviewer` before shipping UI changes.

## Design skills

- **Source of truth:** the existing UI and its tokens in `src/app/globals.css` (accent palettes in `src/lib/accent-themes.ts`, rules in "UI standards" above). It always wins over any skill default, `design/taste.md` or component library. Never install or apply a new design system over it (no design.how Quartz/Glaze/Lime/Sodium, no theme swaps, no design-system-boss/build/migrate playbooks).
- **Install:** skills live in `.claude/skills/` (gitignored); `skills-lock.json` pins them. Restoring them (`npx skills@latest install`, project scope, never `-g`) downloads and runs a package, so ask Manraj first.
- **Before UI work:** read the source of truth and `design/taste.md`, then use emil-design-eng, apple-design and frontend-design. design-taste-frontend is not vendored here (it ships scripts and a Stop hook); use the user-level `taste-skill:design-taste-frontend` plugin (already installed on this PC), and only for its taste rules, never its redesign or gate flow. Never install, update or restore any skill or plugin without asking Manraj first. Propose 2–3 directions only for genuinely new screens with no existing pattern.
- **How they fit with ui-ux-pro-max:** ui-ux-pro-max is for picking or generating styles/patterns for NEW UI; `ui-review` is the pre-ship check; `token-mapping` is the read-only audit before restyling. Where they disagree, the repo's existing design wins.
- **Before restyling:** run `token-mapping` on the files you'll touch. It is a read-only report; use existing tokens and list gaps for Manraj rather than inventing new tokens.
- **Before shipping any UI change:** run `ui-review` (alongside `ui-checklist-reviewer`) on the changed screens against a local build at 390 and 1280 px (keyboard, focus, loading and error states). It reports, it does not auto-fix: fix `blocking` items, list `should-fix` items in the PR or handoff. Save reports to `.ui-review/` (gitignored). Never click anything that writes to shared or production data.
- **Screenshots:** use Playwright with the Chromium already in `%LOCALAPPDATA%\ms-playwright`; never download more browsers.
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
