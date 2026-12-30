# Paste import to report

A visitor pastes a Pokémon Showdown team on the home page and gets a team report made of slides. This is the core flow of the app and needs no account or database.

## Sub-features

- Paste box with validation.
- Submit with the "Analyze Team" button or with Ctrl+Enter.
- Sample team cards that open a report in one click.
- Slide navigation in the report.
- The What's new dialog for returning visitors.

## How to get to it (user POV)

1. Open `/`.
2. Paste a Showdown export into the large text box.
3. Click "Analyze Team", or press Ctrl+Enter in the box.
4. The report opens on the Overview slide.

With an empty box, the cards under "Try a sample team" do the same.

## Driving it with verify.mjs

```bash
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs drive paste-import-report
```

| Element | Selector |
|---|---|
| Paste box | `textarea`, label "Paste your Showdown team export, PokéPaste URL, or replay URL" |
| Submit | button `/Analyze Team/` |
| Validation error | `p[role=alert]` |
| Sample card | button "Try Mega Charizard Y Sun sample team" |
| Report is open | `[data-walkthrough='slide-nav']` |
| Team cards | `[data-walkthrough='pokemon-grid']` |
| Slide buttons | buttons "Next slide" and "Previous slide" |
| What's new | `[role=dialog][aria-labelledby=whats-new-title]`, button "Close" |

Evidence: `report-1280.png` and `report-390.png`, scrolled to the team cards.

## Gotchas

- The submit button's name includes its "Ctrl+Enter" hint on desktop. Match it with a pattern, not the exact text.
- The paste box is rendered in the browser. It is not in the HTML that `fetch` returns.
- What's new opens when localStorage has `vgc-has-visited` but not `vgc-whats-new-v10`, and only after the cookie notice is answered. A first visit sets both keys.
- The swipe hint shows once, for 4 seconds, on touch screens only. It replaces the caption in the bottom slide bar. The helper's browser has no touch, so `report-390.png` never shows it.
- Escape does not close What's new while focus is outside it. A user closes it with "Close", "Create a Report" or a click on the backdrop. The helper clicks "Close".
- A pasted `pokepast.es` link changes the button to the fetch action. That path calls a third-party site and is not driven.
- Signed out, "Share" opens a dialog that makes a 30-day guest link. Opening the dialog is as far as sharing goes here: creating the link needs a database.
