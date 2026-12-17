# Claimed files — run 30-11-26

Union of all 9 Wave 2 agents' reported `files_changed` (54 files), plus the
orchestrator's own fix to the stale clerk signature mock.

- `src/app/api/comments/[shareId]/__tests__/route.test.ts`
- `src/app/api/comments/[shareId]/route.ts`
- `src/app/api/cron/weekly-digest/__tests__/route.test.ts`
- `src/app/api/cron/weekly-digest/route.ts`
- `src/app/api/discord/__tests__/route.test.ts`
- `src/app/api/discord/route.ts`
- `src/app/api/reactions/[shareId]/__tests__/route.test.ts`
- `src/app/api/reactions/[shareId]/route.ts`
- `src/app/api/share/[id]/collaborators/route.ts`
- `src/app/api/share/[id]/fork/route.ts`
- `src/app/api/share/__tests__/collaborators-authz.test.ts`
- `src/app/api/user/__tests__/search-oracle.test.ts`
- `src/app/api/user/search/route.ts`
- `src/app/api/webhooks/clerk/__tests__/route.test.ts`
- `src/app/api/webhooks/clerk/__tests__/signature.test.ts`
- `src/app/api/webhooks/clerk/route.ts`
- `src/app/api/webhooks/posthog/__tests__/route.test.ts`
- `src/app/api/webhooks/posthog/route.ts`
- `src/app/champions/ChampionsContent.tsx`
- `src/app/champions/[pokemon]/MegaLandingContent.tsx`
- `src/app/explore/spreads/[species]/page.tsx`
- `src/app/explore/spreads/__tests__/spreads-index.test.ts`
- `src/app/explore/spreads/page.tsx`
- `src/app/s/[id]/hero.tsx`
- `src/app/sitemap.ts`
- `src/app/tools/ev-to-sp/page.tsx`
- `src/components/champions/__tests__/type-colors.a11y.test.ts`
- `src/components/champions/type-colors.ts`
- `src/components/explore/ExploreContent.tsx`
- `src/components/layout/PageFooter.tsx`
- `src/components/report/DefensiveCoverageChart.tsx`
- `src/components/report/InlinePokemonEditor.tsx`
- `src/components/report/OffensiveCoverageChart.tsx`
- `src/components/report/__tests__/DefensiveCoverageChart.test.tsx`
- `src/components/report/__tests__/OffensiveCoverageChart.test.tsx`
- `src/components/report/__tests__/SpeedTierChart.test.tsx`
- `src/components/social/CommentSection.tsx`
- `src/components/social/DoubleTapLikeOverlay.tsx`
- `src/lib/__tests__/email.test.ts`
- `src/lib/email.ts`
- `src/lib/i18n/__tests__/translations.test.ts`
- `src/lib/i18n/translations/en.ts`
- `src/lib/i18n/translations/es.ts`
- `src/lib/i18n/translations/fr.ts`
- `src/lib/i18n/translations/it.ts`
- `src/lib/i18n/translations/ja.ts`
- `src/lib/i18n/translations/ko.ts`
- `src/lib/i18n/translations/zh.ts`
- `src/lib/sharing/__tests__/redact-readers.test.ts`
- `src/lib/sharing/redact-paste.ts`
- `src/lib/sharing/team-graphic-image.tsx`
- `src/lib/utils/__tests__/safe-storage.test.ts`
- `src/lib/utils/export-report.ts`
- `src/lib/utils/safe-storage.ts`

---

# Claimed-files manifest — run 07-12-26

Every file each Wave 2 agent reported changing. Anything in `git status` that is NOT here was
to be stashed and logged as unclaimed.

| Agent | Ticket | Files |
|---|---|---|
| W-A | VGC-371 | `src/app/api/share/__tests__/share-flow.test.ts` |
| W-B | VGC-356 | `src/lib/sharing/og-image.ts`, `src/lib/sharing/__tests__/og-image.test.ts`, `src/app/api/user/delete/route.ts`, `src/app/api/user/delete/__tests__/route.test.ts` |
| W-C | VGC-369 | `src/components/home/HomeLandingShell.tsx` (new), `src/components/home/HomePageServer.tsx`, `src/components/home/__tests__/HomeLandingShell.ssr.test.tsx` (new) |
| W-D | VGC-372 | `public/llms-full.txt`, `public/llms.txt` |
| W-F | VGC-366 | `src/app/changelog/ChangelogContent.tsx`, `src/app/dashboard/profile/page.tsx`, `src/app/feedback/FeedbackContent.tsx`, `src/app/tournaments/TournamentsContent.tsx`, `src/components/explore/ExploreEmpty.tsx`, `src/components/explore/ReportCard.tsx`, `src/components/social/CreatorProfile.tsx`, `src/components/ui/WhatsNewModal.tsx`, `src/hooks/useRandomAccent.ts` (comment only), `src/hooks/__tests__/useRandomAccent.test.ts` |
| W-G | VGC-365 pt2 | `src/app/faq/__tests__/page.test.tsx` (new) |
| W-H | VGC-367 | `tsconfig.json`, `src/components/layout/Navbar.tsx`, `src/hooks/useSlideSystem.ts`, `src/components/report/MatchupPlanSlide.tsx` |
| W-I | — | `src/lib/security/__tests__/no-hardcoded-secrets.test.ts` |
| W-J | — | `src/components/ui/TeamCardExport.tsx`, `src/components/ui/__tests__/TeamCardExport.test.tsx` (new) |
| W-K | — | `scripts/check.mjs`, `scripts/__tests__/check.test.mjs` |
| orchestrator | — | `src/app/changelog/data.ts`, `.swarm/**` |

Agents that changed NOTHING, deliberately: the 8 Wave 1 auditors (read-only by brief, reports
only). W-E (VGC-236) was never dispatched — see `.swarm/run-meta.md`.
