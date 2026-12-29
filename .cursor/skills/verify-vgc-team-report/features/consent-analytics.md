# Cookie consent and analytics

A cookie banner asks for analytics consent. PostHog starts for every visitor in a restricted mode that stores nothing in the browser. "Accept all" upgrades it to stored identifiers and session recording. `/privacy` describes this behaviour.

## Sub-features

- Banner with "Accept all", "Reject all" and "Preferences".
- Anonymous events before a choice and after a rejection.
- The stored `ph_*` cookie and localStorage key after acceptance.
- The preferences dialog, also reachable from "Cookie Settings" in the footer.
- UTM attribution in localStorage `vgc-utm-attribution`. This applies only once `feat/utm-posthog` is merged. The journey does not check it yet.

## How to get to it (user POV)

1. Open any page as a new visitor. The banner appears at the top, above the header, and pushes the page down.
2. Choose a button.
3. To change the choice later, open a page with a footer, such as `/champions`, and click "Cookie Settings".

## Driving it with verify.mjs

```bash
node .cursor/skills/verify-vgc-team-report/scripts/verify.mjs drive consent-analytics
```

| Element | Selector |
|---|---|
| Banner | `#cc-main .cm` |
| Preferences dialog | `#cc-main .pm` |
| Analytics switch | `input.section__toggle[value=analytics]`; click its label |
| Save | button "Save preferences" |

`analytics.json` tags each request with a phase: `before-choice`, `after-accept`, `before-reject`, `after-reject`, `before-manage` or `after-manage`. Evidence: that file, plus `banner-1280.png` and `banner-390.png`.

## Gotchas

- **Events are sent before consent.** A `$pageview` goes out in `before-choice` and in `after-reject`. This is deliberate: see `initPostHogAnonymous` in `src/components/providers/PostHogProvider.tsx`. Consent controls storage and recording, not whether events are sent.
- The banner never appears while `navigator.webdriver` is true, because the library hides from bots.
- PostHog drops events from user agents that look automated.
- Session recording cannot be proven here. The intercepted PostHog config is `{}`, which never enables it.
- Clarity cannot be proven here. `script-src` in `next.config.ts` does not allow `clarity.ms`, so the browser refuses the script after acceptance.
- `cc_cookie` stores the choice. Reading it alone does not prove that PostHog followed it.
