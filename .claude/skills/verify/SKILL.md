---
name: verify
description: Prove a change to VGC Team Report works. Runs the local gate and, for UI, report, export, Champions, Explore or cookie consent changes, drives the built app in headless Chromium with screenshots. Use before committing or saying a change is done.
---

# Verify VGC Team Report

Read `.cursor/skills/verify-vgc-team-report/SKILL.md` and follow it. It owns the commands, the safety rules and the list of what cannot be verified. Feature journeys are listed in `.cursor/skills/verify-vgc-team-report/features/README.md`.

Run from the repo root in Git Bash.

1. Gate, for every change: `npm run check`. Then look at `gate-artifacts/screenshots/`.
2. Behaviour in the running app, when the change is user visible:

```bash
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs launch
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs doctor
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs drive <feature>
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs cleanup
```

`<feature>` is one of `paste-import-report`, `report-export`, `champions-megas`, `explore-spreads`, `consent-analytics`. `explore-spreads` fails two checks locally because there is no database.

For screenshots of other routes: `MSYS_NO_PATHCONV=1 node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs shots / /champions`.

Never verify with plain `next dev` or `next start`: `.env.local` points at production. Saving, shared reports and signed-in flows cannot be verified this way, so say so.
