# Design

Read `CLAUDE.md` ("UI standards" and "Design skills") first. It holds the rules. `design/taste.md` holds mood, colour and type notes. This file maps where things live and adds what those two do not say. The live UI wins over any document or skill.

## Principles
- Restyle with existing tokens. List gaps for Manraj instead of inventing tokens (`CLAUDE.md`).
- Fix a look in the token or the shared component, not on one page.
- The report is read on phones and desktops, and in print or export. Check 390 and 1280 wide (`scripts/smoke.mjs`), plus print when a report slide changes.
- Light and dark are both first class. Dark mode keys off `data-dark-mode`, not the OS query (`src/app/globals.css`).

## Tokens
- Colours, heatmap cells, stat colours, nav heights, keyframes: `src/app/globals.css`. It has a print and export override block that repeats light and dark values, so change both places.
- Accent palettes: `src/lib/accent-themes.ts`, `src/lib/utils/random-accent.ts`, `src/hooks/useTheme.ts`, and the pre-paint script in `src/app/layout.tsx`. These are separate lists. Site pages no longer apply a random accent (Dec 2026 redesign); `random-accent.ts` keeps `clearRandomAccent`, used on report entry.
- Text on an accent uses `text-accent-foreground`, never plain white (`src/app/globals.css`).
- Accent-coloured text uses `text-accent`. It reads `--accent-text` (#BE123C in light Rose), which is darker than the `--accent` fill. `useTheme.ts` derives it for the other gen themes.
- Status text: `text-success` #047857, `text-warning` #92400E, `text-danger` #B91C1C. Dark mode has its own values. Muted dark text is #9898B8.
- Never put opacity on readable text (`text-text-tertiary/60`, `opacity-60`). Use `text-text-secondary` or `text-text-tertiary`. A disabled control is the only exception.
- `--slide-bar-height` is the real height of the report's bottom bar with the safe area. Anything fixed above that bar, and the space below a slide, is placed from it.
- Fonts: Sora and JetBrains Mono (`src/app/layout.tsx`).

## Scale
| What | Values |
|------|--------|
| Text | `text-xs` 12 (badges, axis labels), `text-sm` 14 (card data, controls), `text-base` 16 (body), `text-lg` 18, `text-xl` 20, `text-2xl` 24 (slide title), `text-3xl` 28 (page title), `text-4xl` 32, `text-5xl` 40 |
| Spacing | 4, 8, 12, 16, 24, 32, 48, 64 px (`1 2 3 4 6 8 12 16`) |
| Radius | 8 controls and badges (`rounded-lg`), 12 cards (`rounded-xl`), 16 dialogs (`rounded-2xl`), full for pills and avatars |
| Width | content 1024 px (`page-container`), long text 68ch (`max-w-prose`) |
| Controls | 44 px, large 48 px, compact 36 px from 640 px up (44 px on a phone) |

- The text and radius steps are set in the `@theme` block of `src/app/globals.css`. ESLint rejects `text-[13px]` and every other arbitrary font size in `src/` (`eslint.config.mjs`).
- Headings and labels use sentence case. No all-caps labels.

## Layout patterns (Dec 2026 redesign)
- Concept: the team sheet. Every main screen leads with the six Pokémon in a row, read like a tournament team sheet; type colours carry the colour and the speed line is the signature visual. No decorative gradients, glows or glass.
- Lead each view with the one thing the user came for (the team, the live format, the view count), not a grid of equal stat cards. Lists are plain divided rows (sprites, title, quiet meta line, chevron), not a card per row. Cards are for objects you open (a sample team, a report), not for every block.
- Home: hero left (live-format chip, h1, one paragraph), composer card (label, paste box, footer bar with the one accent button), `ReportPreview` still on the right at `lg`. `LandingShell` must mirror `PasteInput` (prerender test).
- Section labels: `text-base font-semibold text-text-primary` as `h2` or `h3`. Cards: the `Card` component. Secondary blocks sit under a `border-t` instead of in a card.
- A card that is not a link or a button has no hover or press effect.
- Pokémon cards: one column below 640 px, two from there. Species names wrap at word boundaries and are never cut off.
- The EV/SP switch and the bar-colour note are shown once per report, above the team (`ReportUnitsBar`). Other slides follow it and print the unit.
- One notice strip at most above the report (`NoticeStrip` in `ReportNotices.tsx`), with its actions inside.
- Reserve the height of anything that loads late (Explore spotlight, homepage navbar, cookie notice), so the page does not jump. When the text of the cookie notice changes, measure its heights again in `globals.css`.
- A reader does not see an empty team summary. On a phone, a Pokémon slide opens on Moves.
- Move pills: ink text on a faint type tint with an even type border, no one-sided stripe (`src/lib/utils/move-type-style.ts`). Never type-coloured text.
- Report editor overview: team (stats + cards) first, then details in a card.

## Reuse before writing
- Actions: `src/components/ui/Button.tsx` (primary, secondary, ghost; `sm`, `md`, `lg`). A link that looks like a button uses `buttonClass()` from the same file.
- Surfaces: `Card.tsx` (16 px padding, 24 px from 640 px, `compact` 12 px). Also `Toggle.tsx`.
- The content column: `src/components/layout/PageContainer.tsx`, or the `page-container` class on an element that is not a `div`. Do not write `max-w-5xl mx-auto px-*` again.
- Joining classes: `cn` from `src/lib/utils/cn.ts`. The last class wins, so a `className` prop can override a default.
- Stat rows: `src/components/report/StatBars.tsx`. The bar colour names the stat, the number stays `text-text-primary`.
- Icons: `src/components/ui/icons.tsx`.
- Sprites: `src/components/report/PokemonSprite.tsx` or `FallbackSprite.tsx`.
- Type badges: `src/components/report/TypeBadge.tsx` everywhere, also on Champions pages and in exports: a tint, a border and ink text.
- Page chrome: `src/components/layout/PageNavbar.tsx`, `PageFooter.tsx`.
- UI text goes through `src/lib/i18n/`, with English plus es, fr, it, ja, ko and zh.

## Accessibility
- Contrast 4.5:1 in both modes, on every accent, status colour and type badge (`src/lib/utils/__tests__/accent-contrast.test.ts`).
- Keep the global `focus-visible` outline and the skip link (`src/app/globals.css`, `src/app/layout.tsx`).
- 44px touch targets, labelled icon buttons, keyboard support (`CLAUDE.md`).

## Motion
- 150 to 300 ms, transform and opacity, subtle (`CLAUDE.md`, `design/taste.md`).
- CSS motion is cut by the `prefers-reduced-motion` block in `globals.css`.
- That block does not reach `motion/react`. Wrap those props with `useMotionSafe` (`src/hooks/useMotionSafe.ts`).
