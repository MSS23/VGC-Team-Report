# Product

## Who it is for
Competitive Pokemon VGC players who write up a team for teammates, a stream or a tournament recap, and people who browse those write-ups (`README.md`).

## The job
Paste a Pokemon Showdown team and get a shareable, slide-style team report: sets, notes, speed tiers, type coverage, damage calcs, threat matrix and matchup plans (`README.md`).

## Principles that settle trade-offs
1. **Authored reports, not paste dumps.** The value is the author's notes, calcs and plans on top of the paste (`public/llms.txt`).
2. **Reading is free and needs no account.** Anyone with a public or unlisted link can read it (`src/app/api/share/[id]/route.ts`).
3. **Saving needs a sign-in.** An edit token alone never grants writes (`src/app/api/share/route.ts`). Signed-out users get an expiring guest link instead, 30 days (`src/lib/sharing/quick-share.ts`), from the home page or from Share in the editor. It holds the team paste only, without the fields the author hid.
4. **The author controls what viewers see.** Public, unlisted or private, plus hidden fields such as EVs or item (`src/lib/sharing/redact-paste.ts`).
5. **Every report has a named author.** Sharing without a "By" name is rejected (`src/app/api/share/route.ts`).
6. **The core stays free.** Donations are optional and unlock nothing today (`src/app/support/page.tsx`, `docs/STRIPE_PAID_REPORTS_ARCHITECTURE.md`).
7. **Format accuracy beats convenience.** Champions uses Stat Points (66 total, 32 per stat), not EVs (`CLAUDE.md`). Tests pin the public SP docs to the code (`src/lib/analysis/__tests__/sp-docs-drift.test.ts`).
8. **Analytics storage and session recording wait for consent** (`src/app/privacy/page.tsx`).
9. **Running cost is a design limit.** Database storage and crons are kept small. No autosave snapshot writes without checking storage impact (`CLAUDE.md`).
10. **Champions photo import is off by default** behind a flag (`src/lib/feature-flags.ts`).

## What it deliberately does not do
- It is not an official product and is not affiliated with The Pokemon Company or Nintendo (`src/app/terms/page.tsx`).
- It is not a usage-statistics site in the Pikalytics sense. Its usage pages are built from reports on the site (`public/llms.txt`, `src/app/explore/spreads/`).
- It does not use pasted level lines. VGC is always level 50 (`CLAUDE.md`).
- It does not sell access to reports. Paid reports exist only as a proposal (`docs/STRIPE_PAID_REPORTS_ARCHITECTURE.md`).
- It does not adopt a new design system over the existing one (`CLAUDE.md`).
