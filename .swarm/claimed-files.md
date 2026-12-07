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
