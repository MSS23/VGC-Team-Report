---
name: verify-vgc-team-report
description: Launch VGC Team Report (Next.js web app) locally without production data, drive real user flows in headless Chromium, and save screenshots at 390, 768, 1024, 1280, 1440 and 1920 px plus captured analytics payloads. Use when you need proof that a change to the web UI, report, exports, Champions pages, Explore or cookie consent works in the running app.
---

# Verify VGC Team Report

Run every command from the repo root in Git Bash, on Windows. One full cycle is: launch, doctor, drive, shots, cleanup.

Each command exits 0 on success and 1 on failure. `drive` and `shots` print one PASS or FAIL line per check.

## Launch

```bash
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs launch
```

This runs `next build`, then `next start` on `http://localhost:3217`, bound to loopback only. It took about 35 seconds when this skill was written. It returns once the running server has rendered `/champions/mega-kangaskhan`.

`.env.local` holds production secrets and Next loads it by itself. `launch` sets every variable named in the env files to a single space, so the file cannot win. These are the exceptions:

| Variable | Value | Reason |
|---|---|---|
| Clerk publishable and secret key | kept | Pages do not render without them. |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` | `phc_local_verify_not_real` | PostHog must start so its payloads can be captured. |
| `NEXT_PUBLIC_POSTHOG_HOST` | `http://127.0.0.1:9` | Server-side events go nowhere. |

Never start the app for verification with plain `next dev` or `next start`. Those connect to the production database.

`launch` refuses to run in these cases:

- `.next` exists. Stop any `next dev`, delete `.next`, and launch again. The script only uses a `.next` it created.
- Playwright or Chromium is missing or does not start. The error says which one and what to set.
- Port 3217 is taken. Set `VERIFY_PORT=3218` on every command of the cycle.
- A state file exists. Run `doctor` to reuse that server, or `cleanup` to remove it.

A code change needs `cleanup` and a new `launch`. There is no hot reload.

## Doctor

```bash
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs doctor
```

Doctor changes nothing. All five lines must say PASS:

1. Our server process is alive. The line shows the pid we started and its live process tree.
2. Every listener on the port belongs to that tree. The line shows the owner pid, which can be a child.
3. `GET /` returns 200 with the app title.
4. The running server logged `[db] DATABASE_URL is not set`. This proves it is not on the production database.
5. The build id on disk and in the served page matches the one we built.

`drive` and `shots` run doctor first and stop if it fails.

## Drive

```bash
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs drive paste-import-report
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs drive report-export
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs drive champions-megas
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs drive explore-spreads
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs drive consent-analytics
```

`explore-spreads` fails two checks locally, because there is no database. That is the correct result. The other four pass.

Pick the feature from [features/README.md](features/README.md). Read its file before you change or extend its journey.

For clean screenshots of any routes:

```bash
MSYS_NO_PATHCONV=1 node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs shots / /champions
```

`MSYS_NO_PATHCONV=1` stops Git Bash from rewriting `/` to a Windows path. `shots` rejects the cookie banner, checks that the What's new dialog is closed, and then captures each route at 390, 768, 1024, 1280, 1440 and 1920 px (`SCREENSHOT_SIZES` in `scripts/browser.mjs`).

What every browser visit does:

- It starts with empty storage, a desktop Chrome user agent and `navigator.webdriver` set to false.
- It answers every PostHog and Clarity request itself with `{}` and records the body.
- It blocks `/api/views/**`, `/api/pokepaste` and the production Clerk host.

The repo's own end-to-end suite is Cypress (`cypress/e2e/*.cy.ts`, run with `node node_modules/cypress/bin/cypress run` against a server on port 3000). It is an alternative for regression tests. It does not neutralise `.env.local` or capture analytics.

## Evidence

Each `drive` or `shots` run creates one folder and prints its path and file sizes:

```
%USERPROFILE%\.vgc-verify\evidence\<time>-<feature>\
```

| File | Content |
|---|---|
| `doctor.txt` | The doctor lines for the server that was driven. |
| `result.json` | Commit, build id, and every check with its result or error. |
| `analytics.json` | Every intercepted analytics request: journey phase, time, path, decoded events. |
| `<name>-<width>.png` | Screenshots, one per size. |
| `ots.pdf`, `ots.png`, `tournament-sp.png`, `tournament-stats.png`, `tournament-evs.png` | Files downloaded by `report-export`. |

`commit` is the checked-out commit, not proof of a clean tree. Run `git status` as well when you cite evidence.

Open the screenshots before you call something proven. Evidence is outside the repo and is never deleted by this skill. Set `VERIFY_EVIDENCE_DIR` to store it elsewhere.

## Cleanup

```bash
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs cleanup
```

Cleanup touches only what this run can prove it made:

- **Processes:** the recorded server and its children. Each one must match on pid and on creation time, so a reused pid is never killed.
- **`.next`:** deleted only if the state file says `launch` created it and its `BUILD_ID` is still the recorded one. Otherwise cleanup prints `kept .next` and leaves it.
- **State:** `%USERPROFILE%\.vgc-verify\state-3217` is always deleted. Evidence stays.

Run it after a failed launch too. If a launch was killed in the middle of a build, cleanup may keep `.next`. Delete it yourself once you know nothing uses it.

## Helpers

`scripts/verify.mjs` is the only script. It adds no dependency.

- **Playwright:** it uses the newest `playwright-core` in `%LOCALAPPDATA%\npm-cache\_npx`. Set `VERIFY_PLAYWRIGHT_CORE` to use another folder.
- **Browser:** it uses the newest `%LOCALAPPDATA%\ms-playwright\chromium-*\chrome-win64\chrome.exe`. Set `VERIFY_CHROMIUM` to use another `chrome.exe`. It never downloads one.
- **Server log:** `%USERPROFILE%\.vgc-verify\state-3217\server.log` holds the build output, then the server output. Cleanup deletes it, so copy it first if you need it.

What this skill cannot verify:

- **Anything that needs stored data:** saving, quick share, shared reports at `/s/<id>`, Explore results, usage rankings, comments and the dashboard.
- **Signed-in flows:** the Clerk keys are production keys, which reject localhost.
- **Session recording and Clarity:** the fake PostHog config never enables recording. The Content Security Policy in `next.config.ts` blocks the Clarity script.
