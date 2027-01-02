# Security threat model

## What is protected
- Private reports and fields the author hid.
- Ownership of reports, comments, collections and creator names.
- Account data: email, identity, push subscriptions (`src/app/privacy/page.tsx`).
- Server secrets and the production database.
- Cost: database storage, function invocations, email and third-party quotas (`CLAUDE.md`).

## Trust boundaries
- Browser to API routes. All input is untrusted.
- Third-party content coming in: pastes, team links, sprites, webhook bodies.
- Secret-authenticated servers: cron, webhooks, Discord.
- A developer PC, where `.env.local` holds production values (`.cursor/skills/verify-vgc-team-report/SKILL.md`).

## Realistic attackers
- A visitor or signed-in user trying to read or change another user's report.
- Spammers and vandals: comments, flags, likes, guest links.
- Scrapers and bots that run up cost.
- Someone who finds a leaked secret or webhook URL.

## Controls that exist
- Auth is Clerk, checked inside each route. `src/proxy.ts` does not enforce sign-in.
- Editor checks: `src/lib/collaboration-access.ts`. Saving needs a session and ownership or accepted collaboration (`src/app/api/share/route.ts`).
- Private reports: only the owner and accepted collaborators read them. Saved lists, collections and exports check again with `canStillRead` (`src/lib/collaboration-access.ts`). A pending invite shows the title and the inviter, no team. Likes of a private report are not readable. Saving a report never changes who can see it (`src/app/api/share/route.ts`).
- This device: after a sign-out or a change of account the team in the browser is removed (`src/hooks/useLocalTeamOwner.ts`), and the service worker never caches `/api/user/*` (`public/sw.js`).
- Analytics: the team in a `#data=` link is removed from every event, and session recordings mask typed text (`src/components/providers/PostHogProvider.tsx`). The report, its print copy, its server hero and every dialog that shows its text mask it with both `ph-mask` and `data-clarity-mask="true"`. A new dialog with team text outside the report element needs both. An image that holds a code or link needs `ph-no-capture`, because masking keeps its `src` and `alt`.
- Redaction of hidden fields for non-owners: `src/lib/sharing/redact-paste.ts`. Guest links are redacted in the browser before the paste is sent, so the server never stores the hidden fields. Redaction uses the parser's own line rules (`src/lib/parser/paste-lines.ts`), and every page or metadata reader redacts before it reads the paste. `/explore/spreads` does too: a report that hides its spread is left out of the spread counts, and a hidden item or nature is not counted. Explore search and the Mega guides do not match on a hidden value. Hiding a field also removes the calcs and the notes of the spread builder, because they state the spread.
- Rate limit and body size cap: `src/lib/security/api-guard.ts`, `src/lib/rate-limit.ts`. A stored team paste, or opponent paste of a matchup, has at most 16,000 characters (`src/lib/sharing/paste-limit.ts`); every route that stores a report gets its JSON from `reportJson` (`src/lib/api/report-json.ts`), which refuses a longer one (only the history copy of an older, longer report is exempt, `src/lib/api/report-history.ts`), public pages and lists read a stored paste only through `publicPaste` or `publicSpecies` (`src/lib/sharing/redact-paste.ts`: hidden fields removed first, then at most that much of it, and nothing of a longer paste with hidden fields), and the parser takes time linear in the paste size, because the server parses pastes from strangers. Client IP from trusted headers only (`src/lib/security/input-validation.ts`).
- Origin allowlist with no credentialed CORS: `src/lib/security/cors.ts`. CSRF token: `csrf.ts`. Bot filter: `bot-detection.ts`.
- Secrets compared in constant time and fail closed: `src/lib/auth/verify-bearer.ts`. Webhooks verify signatures or secrets (`src/app/api/webhooks/`). Discord verifies signature and timestamp and allowlists admins (`src/app/api/discord/route.ts`).
- Sprite proxy: one host, path prefix, type and size limits (`src/app/api/sprite/route.ts`). Paste proxy parses the link and does not follow redirects blindly (`src/app/api/pokepaste/route.ts`).
- Headers and CSP: `next.config.ts`. No page can be framed, except `/embed/<id>`: it shows public reports only and has no account actions. Never add a control that changes data to it. JSON-LD escaping: `src/components/seo/JsonLd.tsx`. Email escaping: `src/lib/utils/sanitize.ts`.
- Committed secrets are caught by `src/lib/security/__tests__/no-hardcoded-secrets.test.ts`.
- Account deletion removes user rows (`src/app/api/user/delete/route.ts`).
- The gate and verify skill run without production values (`scripts/gate-env.mjs`).

## Accepted risks
- CSP allows inline scripts (`next.config.ts`).
- Without Upstash, rate limits are per instance (`src/lib/rate-limit.ts`).
- Bot filtering reads the user agent, which is easy to fake. It is a cost control, not access control.
- Unlisted means anyone with the link can read.
- Hidden fields do not cover what the author types into notes. The rental code is left out with them (`applyPrivateFieldRedaction`).
- Session recordings can show Pokémon pictures and names, and text outside the open report and its dialogs.
- After a report goes private, a picture or page that a CDN already holds can stay up to 30 s, and a prerendered list up to one hour.
- `/s/[id]` answers 200 for a private report and 404 for a missing one, so an id can be checked for existence. It shows nothing else.
- `/api/sprite` skips the proxy checks and relies on its own limits (`src/proxy.ts`).

## Not worth defending against
- Copying public or unlisted team data. Publishing is the point.
- Forged teams, impossible stats or a false tournament claim in a report. It is user content; terms allow removal (`src/app/terms/page.tsx`).
- Tampering with a user's own localStorage, theme unlocks or drafts.
- Determined scrapers that imitate a browser.

## Rules for agents
- Every new mutating route checks auth and ownership, calls `apiGuard` and validates input with zod.
- Never add a CORS or bot exemption for a route that does not exist (`src/proxy.ts`).
- Never put secrets in `NEXT_PUBLIC_*` (`.env.example`).
