# Claimed files — swarm run 21-12-26
Union of every Wave 2 agent's declared `files_changed`, plus the two inline
orchestrator fixes and the Updates page. Anything modified but NOT on this
list is unclaimed and gets stashed.

## VGC-410 (team-links guard)
src/lib/utils/team-links.ts
src/lib/utils/__tests__/team-links.test.ts
## VGC-407 (duplicate type-colour map guard)
src/lib/utils/__tests__/type-colors.a11y.test.ts
## VGC-421 (sync regression test — TEST ONLY, ticket did not reproduce)
src/app/api/sync/[id]/__tests__/route.test.ts
## VGC-412 (email redaction)
src/lib/utils/redact.ts
src/lib/utils/__tests__/redact.test.ts
src/lib/email.ts
src/app/api/webhooks/clerk/route.ts
## VGC-409 (SpeedTierChart light-mode contrast)
src/components/report/SpeedTierChart.tsx
src/components/report/__tests__/SpeedTierChart.test.tsx
## VGC-411 (creator-profile case takeover — SECURITY)
src/lib/db.ts
src/app/api/user/profile/route.ts
src/app/api/creator/[name]/route.ts
src/lib/__tests__/ensure-table.test.ts
src/app/api/user/profile/__tests__/creator-profile-case-takeover.test.ts
## F1 (validated remote share state)
src/lib/api/fetch-json.ts
src/lib/api/__tests__/fetch-json.test.ts
src/hooks/useShareUrl.ts
src/hooks/__tests__/useShareUrl-conflict-validation.test.ts
src/components/home/HomePageClient.tsx
src/components/home/version-snapshot.ts
src/components/home/__tests__/version-snapshot.test.ts
## F2 (unlisted share hero)
src/app/s/[id]/hero.tsx
src/app/s/[id]/page.tsx
src/app/s/[id]/__tests__/share-hero.test.tsx
## F3 (parser warnings)
src/lib/parser/showdown-parser.ts
src/lib/parser/__tests__/showdown-parser.test.ts
src/components/layout/Navbar.tsx
## F4 (team graphic type colours)
src/lib/sharing/team-graphic-image.tsx
src/lib/sharing/__tests__/team-graphic-type-colors.test.ts
## Orchestrator inline (no agent budget spent)
src/components/layout/PageFooter.tsx
src/app/explore/spreads/__tests__/spreads-index.test.ts
src/components/report/PokemonSprite.tsx
src/components/report/__tests__/PokemonSprite.test.tsx
## Updates page
src/app/changelog/data.ts
