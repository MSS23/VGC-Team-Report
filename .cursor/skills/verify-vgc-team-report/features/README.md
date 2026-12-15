# Feature map

| Feature | Covers | Local result |
|---|---|---|
| [paste-import-report](paste-import-report.md) | Paste on `/`, both submit routes, sample teams, What's new | passes |
| [report-export](report-export.md) | OTS sheet, PDF, PNG, clipboard, print | passes |
| [champions-megas](champions-megas.md) | `/champions`, a Mega page, the regulation selector | passes |
| [explore-spreads](explore-spreads.md) | `/explore`, `/explore/spreads` | fails two checks: no database |
| [consent-analytics](consent-analytics.md) | Cookie banner and PostHog payloads | passes |

## Baseline preconditions

- `launch` has finished and `doctor` is all PASS.
- The visitor is new and signed out.
- `vgc-whats-new-v10` and `vgc-walkthrough-seen` are set in localStorage, so no overlay covers the page.
- The cookie banner has been answered with "Reject all". `consent-analytics` is the exception, because it tests the banner.
- The machine is online. Sprites come from `play.pokemonshowdown.com`.

## Driving conventions

- Find controls by role and name first, then by label, then by `data-walkthrough`. Do not use Tailwind classes.
- Create a page with `ctx.visitor()`. It sets up interception. Never call `browser.newContext()` directly.
- Go to a page with `open(page, path)`. It checks for status 200 and clears the overlays.
- Wait for a visible result. Do not add fixed sleeps.
- Clicks before hydration are lost. `open` waits for the banner, which only appears after hydration.

## Proof rules

- A check asserts what the user sees, a real downloaded file, or a captured payload. "No error" is not proof.
- A failed check is recorded and the journey goes on. One failure makes the command exit 1.
- If local data is missing, the check must fail. Write the reason under Gotchas. Never weaken or skip the check.
- When a check fails, suspect the selector or the timing first. Open the screenshot before you blame the app.

## Feature entry contract

One file per feature. The name matches a key of `JOURNEYS` in `../scripts/verify.mjs`. Each file has an H1 and one paragraph, then exactly these H2s in this order:

1. `Sub-features`
2. `How to get to it (user POV)`
3. `Driving it with verify.mjs`
4. `Gotchas`
