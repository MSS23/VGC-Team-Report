# Privacy redaction — run 28-12-26

Found by agent C4 (security audit) and actioned INLINE by the orchestrator.

## What was wrong

`MSS23/VGC-Team-Report` is a **public** repository. Seven auto-generated swarm
ticket bodies committed on 14-12-26 (commit `5077d8d`) carried raw PostHog event
payloads, including a per-user `distinct_id` — a UUID identifying one real end
user's PostHog device/profile. The 14-12-26 security report predicted exactly
this; it then happened.

Files: `.swarm/tickets-14-12-26/VGC-{385,386,387,388,389,404,405}.md`

## What was done tonight

1. **Redacted the `distinct_id` line in all seven files.** The value stays in the
   Linear tickets, which are private — so nothing is lost for debugging.
2. **Stripped the `token` line in the same seven files.** Calibration matters
   here: that value was `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`, PostHog's **public
   client-side project key**, which ships in the browser bundle by design. It is
   **not a secret and needs no rotation.** It was removed only to keep raw event
   payloads out of the repo, not because it leaked.
3. **Added `.swarm/tickets-*/` to `.gitignore`** so a future auto-generated batch
   cannot repeat this.

Verified afterwards: `git grep` finds no raw `distinct_id` and no live `ph[cxs]_`
key anywhere in tracked files (the only remaining matches are the `phc_xxxx…`
placeholder in `.env.example` and its copy in the secret-scanner's own test).

## ⚠️ What a human still has to do — the swarm cannot

**The redaction fixes the tip, not the history.** The `distinct_id` is still
reachable in commit `5077d8d` and in any fork or clone taken since 14 December.
Purging it needs a history rewrite and a force-push, which this run's guardrails
forbid absolutely ("never force-push anywhere, ever"), and which would in any
case need coordinating with anyone holding a clone.

A P1 Linear ticket is filed for this. The honest assessment: a PostHog
`distinct_id` on its own is a pseudonymous device identifier, not a direct
identifier — so this is a real but contained privacy issue, not an emergency.
A human should decide whether a history rewrite is proportionate or whether
redacting the tip plus the new `.gitignore` guard is sufficient.

## Generator fix still outstanding

Nothing was changed in whatever writes those ticket bodies, because it did not
run this session (no PostHog credentials). The `.gitignore` entry blocks the
symptom; the generator should still learn to strip `token` and `distinct_id`
at source. Covered by the same P1 ticket.
