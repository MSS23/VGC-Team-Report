# Report export

From an open report, the visitor can take the team out as an open team sheet (OTS), a PDF, an image, text or a printout. Everything here runs in the browser, so it works without an account or database.

## Sub-features

- Visual OTS Sheet dialog: "Download OTS PDF", "Save as PNG", "Copy text OTS".
- "Copy Paste": the full Showdown text, with spreads.
- "Export Tournament (EVs)" and "Export Tournament (Stats)": an image, after a light or dark choice.
- "Export All Slides": the browser's print dialog.
- "Create PokéPaste (OTS)" and "Create PokéPaste (CTS)": an upload to `pokepast.es`.

## How to get to it (user POV)

1. Open a report (see [paste-import-report](paste-import-report.md)).
2. Click the three-dot button at the top right. Its accessible name is "Settings".
3. Choose an export.

## Driving it with verify.mjs

```bash
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs drive report-export
```

| Element | Selector |
|---|---|
| Menu | button "Settings" (exact) |
| OTS dialog | dialog "Open Team Sheet" |
| Image confirmation | button "Download PNG (EVs)" |

The journey checks the `%PDF-` and PNG file signatures and prints the PNG sizes. It checks that the open sheet and its text contain no EVs or Nature, and that "Copy Paste" contains both. Evidence: `ots-sheet-*.png`, `ots.pdf`, `ots.png` and `tournament-evs.png`.

## Gotchas

- "Create PokéPaste" publishes a real page on a third-party site. The helper blocks `/api/pokepaste`. Never drive it.
- `window.print` is replaced by a counter. The check proves the app asks to print. It does not prove the printed layout.
- "Copy Paste" leaves the menu open. Every other export closes it.
- "Export Tournament (Stats)" uses the same code path as EVs and is not driven.
- The "Download card" button needs a saved share, so it does not exist locally.
