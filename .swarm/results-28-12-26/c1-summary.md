# C1 dead-code scan — key outcomes

- 8 of 9 actionable 14-12 items have landed. Classic dead-export seam is EMPTY:
  all 718 exports in src/ have a reference; zero orphan modules, zero dead routes
  (59 API + 26 pages), zero orphan components, zero unused deps.
- **NEW-1 (high confidence) — dispatched for implementation tonight.**
  `getRegMCMegasWithSprites` is test-only and two of three callers assert the
  WRONG regulation. Production builds from `getRegMDMegasWithSprites()`, but
  `og-sprite.test.ts:23` and `featured-teams.test.ts:100,159,172` iterate the
  narrower M-C set. `featured-teams.test.ts:172` asserts the opposite of
  production behaviour. The three Tatsugiri Megas' hand-mapped joined slugs are
  unguarded, so a broken og:image there would ship unnoticed.
- NEW: 3 i18n keys × 7 locales (`appSubtitle`, `appInputHint`, `builtBy`) and
  `STORAGE_KEYS.championsBannerDismissed` orphaned by the Dec 25 release itself
  (`git log -S` pins them to 5a97c95).
- NEW-4 (`applyAccentTheme`'s dead `--accent-dark` writes) was fixed by a sibling
  agent DURING the scan; marked resolved, ticket withdrawn.
- Still unfixed: the report-template chain (unreachable, 3 of 4 templates dead)
  and `summarizeChangedFields`.
- 78 module-internal over-exports recorded but NOT recommended — wide cosmetic
  diff, worth doing only behind a tool like `knip`.
