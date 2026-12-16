# PostHog insights — 14 Dec 2026

**SKIPPED — credentials absent.**

`POSTHOG_API_KEY` and `POSTHOG_PROJECT_ID` are not present in this container's
environment (only `LINEAR_API_KEY` and `DISCORD_BUILDS_WEBHOOK` are injected).
Per CLAUDE.md's swarm-container rule, a missing integration is skipped for the
whole run and not retried.

Consequences for this run:
- No error/rage-click/funnel/route data was available to prioritise with.
- R3 / R5 / C4 / C5 ran without PostHog cross-referencing.
- No `posthog-signal` Bug tickets were filed.
- "PostHog signals acted on" is None in the PR body and Discord summary.

To enable for future runs, add both vars to the swarm container's env.

---

# PostHog data pull — 07-12-26 — SKIPPED (credentials absent)

Same cause as above. L0 could not elevate tickets on a PostHog signal, and Step 6 filed no
`[PostHog]` bug tickets. The missing key is a personal API key with project read scope.
