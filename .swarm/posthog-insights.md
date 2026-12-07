# PostHog data pull — 07-12-26 — SKIPPED (credentials absent)

Step 1 requires `POSTHOG_API_KEY` and `POSTHOG_PROJECT_ID` from the container
environment. Neither is set in this container:

```
$ env | cut -d= -f1 | grep -iE 'posthog|ph_'
(no matches)
```

`.env.local` does not exist in the container either (credentials arrive as env vars
per `CLAUDE.md`), and the swarm preflight only injects `LINEAR_API_KEY` and
`DISCORD_BUILDS_WEBHOOK`.

Per the run instructions ("If credentials are missing or the API returns errors, log the
failure and continue — do not abort the run"), the PostHog pull is skipped for this
whole run. Downstream consequences:

- R3, R5, C4, C5 received **no** PostHog context; their cross-reference sub-tasks were
  dropped from their briefs rather than guessed at.
- L0 could not elevate tickets on a PostHog signal; every dispatched ticket carries
  `posthog_signal: false`.
- Step 6 files **zero** `[PostHog]` bug tickets this run.

## Action for the human
To make PostHog-driven prioritisation work on future runs, add `POSTHOG_API_KEY`
(a personal API key with project read scope) and `POSTHOG_PROJECT_ID` to the swarm
container's environment. A Backlog ticket is filed for this in Step 6.
