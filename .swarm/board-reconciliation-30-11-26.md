# Board reconciliation — In Review vs main — run 30-11-26

## The condition

At run start the board held **64 tickets In Review** while the repository had
**0 open pull requests** and only two remote branches (`main`, and
`chore/block-preview-deploys-on-agent-branches`, itself already merged as #98).

In Review means "code is written and awaiting review". With no open PR and no
unmerged branch anywhere on the remote, nothing is actually awaiting review.
Every nightly branch that fed these tickets has been merged. This is precisely
the condition **VGC-342** ("50 tickets are already shipped — reconcile the
board") and **VGC-265** ("~30 unmerged nightly branches and 10 tickets stuck In
Review") were filed about — and the numbers have grown since.

The clone was `--unshallow`ed for this check (892 commits), because the default
shallow 119-commit window gave a misleading 26/64 and would have understated it.

## Split

**49 of 64** In Review tickets have at least one commit on `origin/main` whose
message names them. Their code is live in production. They are waiting on
nothing but the human's Done transition.

**15 of 64** have no commit on `origin/main` naming them:

| Ticket | Last updated | Title |
| VGC-224 | 2026-08-03 | Decide Cypress: install missing types + re-include in tsconfig, or del |
| VGC-225 | 2026-09-14 | PokePaste URL import — paste-to-report migration path |
| VGC-228 | 2026-08-24 | Server-render /s/[id] without app shell — TikTok-style "content is the |
| VGC-245 | 2026-10-26 | The information in the Modes' section seems not to be saving |
| VGC-246 | 2026-09-21 | Enforce true private reports + visibility-toggle hardening |
| VGC-247 | 2026-10-19 | Update PostHog SDKs (clear Critical outdated-version alerts) |
| VGC-268 | 2026-09-14 | [Perf] motion eager on 7 routes (37.8 kB gz) and move-names eager on / |
| VGC-269 | 2026-09-14 | [Tooling] No bundle-size visibility since Next 16 + Turbopack dropped  |
| VGC-270 | 2026-08-31 | [a11y] Edit-mode slide 0 renders no h1 (TeamOverview gates both headin |
| VGC-271 | 2026-09-14 | [Perf] Lazy-load the dex-subset fallback (VGC-257 follow-up: chunk is  |
| VGC-275 | 2026-10-26 | [SEO] /s/[id] serves a client redirect, not the report — ~5,000 sitema |
| VGC-297 | 2026-10-12 | Accessibility backlog: remaining WCAG findings + a light-mode contrast |
| VGC-299 | 2026-10-12 | Two smaller findings: webhook catch-all hides crashes, detect-archetyp |
| VGC-302 | 2026-10-19 | Explore: shares.created_at has no index, so sort=newest Seq Scans ever |
| VGC-303 | 2026-10-19 | Bundle wins 1 and 3 from VGC-296: /compare lazy-load (70.3 KB gz) + ga |

## Why that second number must NOT be auto-actioned

"No commit names it" is not the same as "never implemented". At least two of
these 15 demonstrably shipped under a commit message that simply did not carry
the identifier — **VGC-275** (/s/[id] serves a client redirect, not the report)
and **VGC-228** (server-render /s/[id] without the app shell) both match the
v5.32 changelog entry in `src/app/changelog/data.ts`:

> "Open a shared report link and you now see the team straight away ... Shared
> links are also now readable by search engines and AI assistants, which
> previously saw an empty page."

Others in the list look like tickets moved to In Review on the strength of a
plan or a research note rather than shipped code (several date from August and
September 2026).

Distinguishing the two cases requires reading each ticket's comments against
the diff, which is a human judgement call on 15 tickets, not a safe automated
transition. **This run changed none of the 64.** Per the run guardrails the
swarm never sets Done, and these 15 were not touched by tonight's work either,
so moving them backwards would be board surgery on someone else's tickets.

## Recommended human action

1. Bulk-move the **49** verified-shipped tickets In Review → Done. That is one
   multi-select in Linear and it clears 76% of the stale state in one go.
2. Review the **15** individually; expect most to be shipped-but-unnamed.
3. The recurring cause is structural, not clerical: the swarm can set In Review
   but by design cannot set Done, so In Review accumulates at exactly the rate
   the swarm ships unless a human drains it. VGC-342 / VGC-265 remain the right
   place to fix the process.
