# Design

Read `CLAUDE.md` ("UI standards" and "Design skills") first. It holds the rules. `design/taste.md` holds mood, colour and type notes. This file maps where things live and adds what those two do not say. The live UI wins over any document or skill.

## Principles
- Restyle with existing tokens. List gaps for Manraj instead of inventing tokens (`CLAUDE.md`).
- The report is read on phones and desktops, and in print or export. Check 390 and 1280 wide (`scripts/smoke.mjs`), plus print when a report slide changes.
- Light and dark are both first class. Dark mode keys off `data-dark-mode`, not the OS query (`src/app/globals.css`).

## Tokens
- Colours, heatmap cells, stat colours, nav heights, keyframes: `src/app/globals.css`. It has a print and export override block that repeats light and dark values, so change both places.
- Accent palettes: `src/lib/accent-themes.ts`, `src/lib/utils/random-accent.ts`, `src/hooks/useTheme.ts`, and the pre-paint script in `src/app/layout.tsx`. These are separate lists. Site pages no longer apply a random accent (Dec 2026 redesign); `random-accent.ts` keeps `clearRandomAccent`, used on report entry.
- Text on an accent uses `text-accent-foreground`, never plain white (`src/app/globals.css`).
- Fonts: Sora and JetBrains Mono (`src/app/layout.tsx`).

## Layout patterns (Dec 2026 redesign)
- Concept: the team sheet. Every main screen leads with the six Pokémon in a row, read like a tournament team sheet; type colours carry the colour and the speed line is the signature visual. No decorative gradients, glows or glass.
- Lead each view with the one thing the user came for (the team, the live format, the view count), not a grid of equal stat cards. Lists are plain divided rows (sprites, title, quiet meta line, chevron), not a card per row. Cards are for objects you open (a sample team, a report), not for every block.
- Home: hero left (live-format chip, h1, one paragraph), composer card (label, paste box, footer bar with the one accent button), `ReportPreview` still on the right at `lg`. `LandingShell` must mirror `PasteInput` (prerender test).
- Section labels: `text-xs font-bold uppercase tracking-wider text-text-tertiary` as `h2`. Cards: `rounded-2xl border border-border bg-surface`, only for openable objects; secondary blocks sit under a `border-t` instead.
- Move pills: ink text on a faint type tint with an even type border, no one-sided stripe (`src/lib/utils/move-type-style.ts`). Never type-coloured text.
- Report editor overview: team (stats + cards) first, then details in a card.

## Reuse before writing
- `src/components/ui/Button.tsx` (primary, secondary, ghost), `Card.tsx`, `Toggle.tsx`.
- Icons: `src/components/ui/icons.tsx`.
- Sprites: `src/components/report/PokemonSprite.tsx` or `FallbackSprite.tsx`.
- Type badges: `src/components/report/TypeBadge.tsx`.
- Page chrome: `src/components/layout/PageNavbar.tsx`, `PageFooter.tsx`.
- UI text goes through `src/lib/i18n/`, with English plus es, fr, it, ja, ko and zh.

## Accessibility
- Contrast 4.5:1 in both modes, on every accent (`src/lib/utils/__tests__/accent-contrast.test.ts`).
- Keep the global `focus-visible` outline and the skip link (`src/app/globals.css`, `src/app/layout.tsx`).
- 44px touch targets, labelled icon buttons, keyboard support (`CLAUDE.md`).

## Motion
- 150 to 300 ms, transform and opacity, subtle (`CLAUDE.md`, `design/taste.md`).
- CSS motion is cut by the `prefers-reduced-motion` block in `globals.css`.
- That block does not reach `motion/react`. Wrap those props with `useMotionSafe` (`src/hooks/useMotionSafe.ts`).
