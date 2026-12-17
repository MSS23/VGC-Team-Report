# PostHog data pull — run 30-11-26

**NOT AVAILABLE.** `POSTHOG_API_KEY` and `POSTHOG_PROJECT_ID` are both absent
from this container's environment, and `app.posthog.com` is outside the
session's network allowlist in any case (general web egress fails DNS — see
`run-meta.md`).

Consequences for this run, stated plainly rather than quietly dropped:

- No top-error-event list, so no PostHog-sourced Bug tickets were filed (Step 6
  target: unknown count → actual 0).
- No rage-click / dead-click data, so R3 and R5 had no behavioural signal to
  cross-reference even had egress allowed the scrape.
- No funnel drop-off data, so Wave 2 feature prioritisation used the Linear
  board's own priorities instead of observed user behaviour.
- `posthog_signal` is `false` for every Wave 2 ticket by default, not by
  assessment.

This is the third consecutive run with this gap. It is already ticketed:
**VGC-220** — "[INFRA] Populate POSTHOG_API_KEY + DISCORD_WEBHOOK_URL in swarm
container so future runs have data" (P3, Backlog). No duplicate filed.

Note the `DISCORD_WEBHOOK_URL` half of VGC-220 is effectively resolved: the
container exports `DISCORD_BUILDS_WEBHOOK`, which `linear.sh` resolves
environment-first, and it is reachable. Only the PostHog half still bites.
