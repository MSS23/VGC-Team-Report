# Design taste — VGC Team Report
Updated: 2026-12-29

The repo's existing design wins over this file: the live UI and its tokens in `src/app/globals.css` (with the accent palettes in `src/lib/accent-themes.ts` and the "UI standards" section of `CLAUDE.md`). If this file disagrees with them, they are right and this file is stale.

## Mood (3–5 words)
TBD

## Colours
- Ground: #FAF9F6 (dark #0B0B1A)  Ink: #1A1A2E (dark #F0EDE6)  Accent: #DF1D47 (dark #FB7185) — Rose, the default; other palettes in `src/lib/accent-themes.ts`, and the user's gen theme picks it; site pages no longer apply a random accent. Text on accent: `--accent-foreground` #FFFFFF (dark #0B0B1A).
- Supporting: surface #FFFFFF / surface-alt #F2F0EB, border #E0DDD5 (dark #141428 / #1C1C38 / #2A2A52). Accent text #BE123C. Status: success #047857, warning #92400E, danger #B91C1C (dark #4ADE80 / #FBBF24 / #F87171).
- Domain colours: Pokémon stat colours (`--stat-*`) and type-heatmap cells (`--cell-*`) in `globals.css`. Dark mode keys off `[data-dark-mode]`, not the OS setting.
- Text contrast 4.5:1 minimum in both modes (CLAUDE.md UI standards).

## Type
- Display: Sora (`--font-sora`, via `next/font/google` in `src/app/layout.tsx`); weights/tracking TBD
- Body: Sora; 16px / 24px, card data 14px, 12px minimum for badges (scale in `docs/DESIGN.md`; inputs forced to 16px on mobile in `globals.css`). Mono: JetBrains Mono (`--font-mono`).

## Spacing & layout
- Density: TBD · margins: content `page-container` (1024px) · rhythm: 4/8/12/16/24/32/48/64px · radius: 8 controls, 12 cards, 16 dialogs, `rounded-full` for pills/avatars
- Touch targets 44×44px minimum. Fixed top nav `--nav-height` 6rem; mobile bottom slide-nav `--bottom-nav-height` 3.5rem.

## Motion
- Feel: quick, subtle · durations 150–300ms (existing keyframes use 100–200ms ease-out) · animate transform/opacity only · easing: `ease-out` / `ease` as in `globals.css`
- Reduced motion: `prefers-reduced-motion: reduce` collapses animation and transition durations to 0.01ms (`globals.css`).

## Imagery & icons
- Pokémon sprites through `PokemonSprite` / `FallbackSprite` (`src/components/report/`); follows the gen theme and print mode. Never a local `<img>` fallback copy.
- SVG icons only (no emoji icons).

## References
TBD

## Avoid
- New design systems or theme swaps over the existing tokens.
- Hard-coded colours where a semantic token exists (`bg-surface`, `text-text-secondary`, `bg-accent text-accent-foreground`, …).
- More than one primary CTA per screen.
