# PostHog insights — run 28-12-26

**SKIPPED — credentials absent.**

`POSTHOG_API_KEY` and `POSTHOG_PROJECT_ID` are not present in this container's
environment (only `LINEAR_API_KEY`, `DISCORD_BUILDS_WEBHOOK`, `GITHUB_TOKEN` are
injected). Per the swarm setup rule — "if the preflight reports an integration
missing, skip it for the whole run and say so in the report, do not retry it" —
no PostHog API calls were attempted.

Consequences for this run:
- No error-event, rage-click, funnel or route-popularity data to pass to R3, R5, C4, C5.
- No `[PostHog]` bug tickets filed in Step 6 (nothing to source them from).
- `posthog_signal` is `false` for every Wave 2 ticket by construction.
- The webhook route's invocation history could not be cross-referenced.

Unchanged from 16-11-26 and 30-11-26. A standing ticket to inject PostHog
credentials into the swarm container already exists on the board (see
run-summary history); not re-filed.
