# Champions and Mega pages

`/champions` is the Pokémon Champions hub. It lists every legal Mega Evolution grouped by regulation, and each card opens a guide page. Inside a report, the regulation selector decides whether spreads show as Stat Points (SP) or EVs.

## Sub-features

- The hub with three groups: Regulation M-C, M-B and M-A.
- The Mega guide page: stats, ability, Mega Stone and legality.
- Automatic regulation detection for a pasted Mega team.
- The regulation selector on the report's Overview slide.

## How to get to it (user POV)

1. Click "Champions" in the top navigation.
2. Scroll to "Every Legal Mega Evolution" and click a card.
3. For the selector, open a report from `/` and use the first dropdown under "Tags".

## Driving it with verify.mjs

```bash
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs drive champions-megas
```

| Element | Selector |
|---|---|
| Group headings | `h3#megas-reg-m-c`, `h3#megas-reg-m-b`, `h3#megas-reg-m-a` |
| Mega card | `a[href='/champions/mega-kangaskhan']` |
| Mega page | level 1 heading "Mega Kangaskhan", level 2 heading "Base Stats" |
| Regulation selector | label "Tournament regulation" |

The journey compares each group's printed count with its number of cards. It then switches a report between Reg M-C and Reg I, and checks that "SP" appears and disappears. Evidence: `champions-hub-*.png`, `mega-page-*.png`, `report-reg-m-c-*.png`.

## Gotchas

- The hub has no regulation selector. It shows all groups at once on purpose, so crawlers see every link.
- A pasted team is tagged with the earliest regulation it fits. The test team is detected as Reg M-A, not the current M-C.
- "SP Spreads & Competitive Teams" on a Mega page is always empty locally, because it reads the database.
- The three group ids are fixed in the journey. Add the new id when a regulation is added.
