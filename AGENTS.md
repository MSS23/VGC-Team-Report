# VGC Team Report — Agent Instructions

All project rules live in **[CLAUDE.md](./CLAUDE.md)**. Read it in full and follow it exactly; where it says "Claude", it applies to you (Codex or any other coding agent).

The non-negotiables, restated for skimmers:

- **Never push without an explicit user signal** ("push"/"deploy"/"ship"). Commit locally and stop.
- Pushing builds nothing: Vercel never builds from Git. Production goes live only through the manual deploy in "Local gate" below.
- Pre-commit gate: `npm run check` must pass (see "Local gate" below). The project path contains `&`, which breaks npx — invoke binaries directly with node (see CLAUDE.md "Environment quirks").
- Branch flow: one squashed short-lived branch per change, merged locally into `dev` after a different-model review and a green `npm run check`; never open a PR with head `dev` (see CLAUDE.md "Git & deploy policy").
- Linear tickets: bugs first; `no-claude` label means hands off (except bugs); commit as `VGC-XX: description`.

## Local gate

All checks run on this PC. GitHub Actions is manual-only (`workflow_dispatch`) and Vercel never builds from Git (`git.deploymentEnabled: false` in `vercel.json`).

1. Run the gate from the repo root: `npm run check` (`node scripts/check.mjs` under the heavy lock). It stops at the first failure: lint, type-check, unit tests, production build, then a Playwright smoke of the public screens. Add `--clean` to delete `.next` afterwards.
2. Look at the screenshots in `gate-artifacts/screenshots/` (gitignored; 1280x800 and 390x844).
3. When the gate is green and a different model has reviewed the diff, squash to one commit and merge/push to `dev`.
4. Production only on Manraj's explicit yes: `vercel pull --yes --environment=production`, `vercel build --prod`, `vercel deploy --prebuilt --prod`, then verify https://pokemonvgcteamreport.com.

The gate takes the machine-wide heavy lock (fleet-ops, via `scripts/with-heavy-lock.mjs`), so it may print `[heavy-lock] waiting` until another gate ends; the verify skill is being trialled on `chore/verify-skill` (owner: VGC-Team-Report bot).

The gate's build and smoke ignore the values in `.env.local` (`scripts/gate-env.mjs` blanks them and uses a made-up Clerk key pair), so they never reach production services. Never deploy that `.next`. The smoke uses the Chromium already in `%LOCALAPPDATA%\ms-playwright`; `playwright` is pinned to the version that matches it, so do not bump it without checking which browser builds are installed.
