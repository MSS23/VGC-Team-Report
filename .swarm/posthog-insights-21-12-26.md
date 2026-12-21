# PostHog insights — 21 Dec 2026

## SKIPPED THIS RUN — credentials absent from the container.

`POSTHOG_API_KEY` and `POSTHOG_PROJECT_ID` are both unset in the swarm container
(only `LINEAR_API_KEY` and `DISCORD_BUILDS_WEBHOOK` are injected). There is no
`.env.local` in the container to fall back to.

Per the CLAUDE.md swarm rule — "If the preflight reports an integration missing,
skip it for the whole run and say so in the report — do not retry it" — PostHog
was skipped for the whole run and NOT retried.

### Consequences for this run
- No PostHog cross-referencing was passed to R3, R5, C4, C5.
- No `posthog-signal` Bug tickets were filed (no data to file them from).
- `posthog_signal` is `false` for every Wave 2 ticket by default, not by assessment.

### To re-enable for future runs (human action)
Add `POSTHOG_API_KEY` (a personal API key with `insight:read` + `event:read`) and
`POSTHOG_PROJECT_ID` to the swarm container's environment configuration.
Note the app already has `src/app/api/cron/posthog-errors/route.ts`, which turns
PostHog errors into Linear tickets on a Monday 08:00 cron — so that path may
already be covering the signal the swarm would have duplicated.
