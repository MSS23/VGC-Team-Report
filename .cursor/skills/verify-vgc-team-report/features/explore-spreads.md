# Explore and usage ranking

`/explore` lists public team reports with search and filters. `/explore/spreads` ranks the most-used Pokémon across those reports. Both read the database, so locally only the page frame can be proven.

## Sub-features

- Search box, sort order, and filter chips for regulation and placement.
- The list of public reports, each linking to `/s/<id>`.
- The usage ranking, each entry linking to `/explore/spreads/<species>`.

## How to get to it (user POV)

1. Click "Explore" in the top navigation.
2. Search, or click a chip such as "M-C".
3. Click "See the most-used Pokémon" for the ranking.

## Driving it with verify.mjs

```bash
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs drive explore-spreads
```

| Element | Selector |
|---|---|
| Search box | label "Search team reports" |
| Regulation chip | button "M-C" (exact) |
| Report card | `a[href^='/s/']` |
| Ranking heading | level 1 heading "Most-Used Pokémon" |
| Ranking entry | `a[href^='/explore/spreads/']` |

Evidence: `explore-*.png` and `spreads-*.png`.

## Gotchas

- **This journey exits 1 locally.** "/explore lists public reports" and "/explore/spreads ranks at least one Pokémon" fail because there is no database. Any other failure is a real problem.
- Without a database, `/explore` shows "Couldn't load reports" and a "Retry" button, because `/api/explore` returns 500. That is the error state, not the empty state.
- Without a database, `/explore/spreads` shows "Usage stats are temporarily unavailable".
- Never point `DATABASE_URL` at the real database to make these pass.
- `cypress/e2e/explore.cy.ts` covers the filled list with stubbed API responses.
