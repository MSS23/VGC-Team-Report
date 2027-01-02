# Design

Read `CLAUDE.md` ("UI standards" and "Design skills") first. It holds the rules. `design/taste.md` holds mood, colour and type notes. This file maps where things live and adds what those two do not say. The live UI wins over any document or skill.

## Principles
- Restyle with existing tokens. List gaps for Manraj instead of inventing tokens (`CLAUDE.md`).
- Fix a look in the token or the shared component, not on one page.
- The report is read on phones and desktops, and in print or export. Check every changed screen at 390, 768, 1024, 1280, 1440 and 1920 px (`takeScreenshots` in `scripts/browser.mjs`), at 3840 px when a layout changes, plus print when a report slide changes.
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
| Text | `text-xs` 12 (badges, axis labels), `text-sm` 14 (dense data and controls), `text-base` 16 (body), `text-lg` 18, `text-xl` 20, `text-2xl` 24 (slide title), `text-3xl` 28 (page title), `text-4xl` 32, `text-5xl` 40 |
| Spacing | 4, 8, 12, 16, 24, 32, 48, 64 px (`1 2 3 4 6 8 12 16`) |
| Radius | 8 controls and badges (`rounded-lg`), 12 cards (`rounded-xl`), 16 dialogs (`rounded-2xl`), full for pills and avatars |
| Width | content 1024 px (`page-container`), long text 68ch (`max-w-prose`) |
| Controls | 44 px, large 48 px. In a report every control is at least 44x44 px at every width. Dashboard rows and editor forms still have compact 36 px controls from 640 px up |

- The text and radius steps are set in the `@theme` block of `src/app/globals.css`. ESLint rejects `text-[13px]` and every other arbitrary font size in `src/` (`eslint.config.mjs`).
- Body copy is 16 px on every width: sentences, notes, plans, calcs, abilities, items and moves. 14 px is for dense data only: stat rows, tables, badges, chart labels, meta lines, buttons, form fields, and text in menus, dialogs and notices. In print, moves and items go back to 14 px (`print:text-sm`).
- Headings and labels use sentence case. No all-caps labels.

## Layout patterns (Dec 2026 redesign)
- Concept: the team sheet. Every main screen leads with the six Pokémon in a row, read like a tournament team sheet; type colours carry the colour and the speed line is the signature visual. No decorative gradients, glows or glass.
- Type fields: the cards of the team, the saved team card and the link preview stand on a flat colour of the main type, with a slanted seam in the second type behind the art (a lighter band for one type). `typeField` in `src/lib/utils/type-colors.ts` gives the colours. Text stands only on the main colour, in the ink that belongs to it, or on a `bg-surface` chip. Never put text on the seam or on the art. The colours are the same in dark mode.
- Lead each view with the one thing the user came for (the team, the live format, the view count), not a grid of equal stat cards. Lists are plain divided rows (sprites, title, quiet meta line, chevron), not a card per row. Cards are for objects you open (a sample team, a report), not for every block.
- Home: hero left (live-format chip, h1, one paragraph), composer card (label, paste box, footer bar with the one accent button), `ReportPreview` still on the right at `lg`. The tournament teams stand directly below the hero. `LandingShell` must mirror `PasteInput` (prerender test).
- Section labels: `text-base font-semibold text-text-primary` as `h2` or `h3`. Cards: the `Card` component (see "Surfaces"). Secondary blocks sit under a `border-t` instead of in a card.
- A card that is not a link or a button has no hover or press effect.
- Pokémon cards: one column below 640 px, two from there. The type field holds the MVP mark, name, types, Tera, item, ability, form switch, IVs and role; the editor row, moves and stats stand below it on the surface. The art is the 192 px HOME picture, the largest one Showdown has, in a column of fixed width. It does not animate here, only on the Pokémon slide. The sizes follow the width of the card (`@container`), not of the screen. Species names wrap at word boundaries and are never cut off, also in opponent names on the matchup sheet, where the name keeps a column of 160 px or more (`scripts/smoke.mjs` checks this from 390 to 1280 px).
- The EV/SP switch and the bar-colour note are shown once per report, above the team (`ReportUnitsBar`). Other slides follow it and print the unit.
- One notice strip at most above the report (`NoticeStrip` in `ReportNotices.tsx`), with its actions inside.
- Nothing floats over a report except the header and the bottom bar. A prompt such as "Like this team?" (`ShareViewCTA`) stands in the page flow, below the slide.
- Reserve the height of anything that loads late (dashboard tabs, homepage navbar, cookie notice), so the page does not jump. A section that can stay empty (the featured report on Explore, the meta snapshot on `/champions`) shows nothing at all until it has something, and stands below the first screen, so that it moves nothing in view. Never show an empty box for it. When the text of the cookie notice changes, measure its heights again in `globals.css`.
- A reader does not see an empty Common modes slide (nor its tab), an empty team summary, an empty note or an empty list of calcs. The Notes and Calcs tabs are hidden too. A slide with neither puts the stats beside the moves, so no column is empty. On a phone, a Pokémon slide opens on Moves. In presentation mode, which is also how a reader sees a shared report, the calcs stand open below the tabs: nobody has to tap to see them.
- Presentation mode shows no site header (`data-site-nav`), draft notice or tour offer. The report header stays: a reader needs Home, Share and the menu, and the author needs Edit. The set on a Pokémon slide stands on its type colour (`typeField`), on the screen only.
- The page footer is one wrapping row of links, then one small line with the credit, the disclaimer and Cookie Settings. No headings, no tagline.
- The site navbar shows [Jude Lee’s Singapore Champions team](https://www.vrpastes.com/WKC2L7ah) using [Pokémon Showdown’s pixel sprites](https://play.pokemonshowdown.com/sprites/gen5/) in one local asset, `public/champions-team.svg`. The mark is 54×36 px below 360 px and 72×48 px from there. The name wraps below 480 px. The links stand in the header from 1024 px. Below that the bottom tab bar has them, because the links and the account group do not fit on one line (`scripts/smoke.mjs` checks 360 to 1280 px).
- Bottom bar of a report: the four section names (`overview`, `modesTab`, `teamTab`, `matchupsTab`) are short enough for one line at 360 px in every language. They are never cut with an ellipsis. Below 1024 px a thin line above them names the slide and its number, with the progress through the whole report, and the tabs share one row with the step buttons. The tabs can scroll sideways, so the next button always stays on the screen.
- Scrolling in a report: in the editor, and when a reader leaves presentation mode, only the page scrolls. No slide or column has its own vertical scroll area. The report header sticks and the site header scrolls away (the small style sheet in `HomePageClient.tsx`). In presentation mode the slide scrolls inside `<main>`.
- Report header: Share is the one accent button while the author edits. A reader's Share stays plain, because "Build your own" has the accent. The title is never cut. In presentation mode it has its own row below 768 px. The logo always reads "VGC Team Report".
- Dashboard: the tab area is at least one screen high, and everything that loads with a tab stands inside it, so a tab switch moves nothing.
- Leaning type colours: `TypeLaneField` (`src/components/ui/`) draws them for the team card preview and for the tournament team cards. A tournament team card shows a result, not a report: player, place, event, "Official event" or "Community event", and its source links. It never shows an author, views, likes or a stat spread. Names and items stand below the art, not on the type colour. The open sheet lists each Pokémon in one column: art on its type colour, then ability and nature, then one move per line at 16 px with a type-coloured dot in a `text-tertiary` ring, for contrast (`lookupMoveType`). Cards are about 300 to 480 px wide, so there is no wide layout.
- Never show a counter that reads zero (likes on a report card, for example). Leave it out.
- Move pills: ink text on a faint type tint with an even type border, no one-sided stripe (`src/lib/utils/move-type-style.ts`). Never type-coloured text.
- Report editor overview: team (stats + cards) first, then details in a card.

## TV (a shared report, or presentation mode, from 1920 px)
- `globals.css` enlarges `/s/<id>`, and any report in presentation mode, with `zoom`: 1.5 times from 1920 px, 2 from 2560 px, 3 from 3840 px. It also raises `text-xs` to 14 px and `text-sm` to 16 px before the zoom, so nothing on a TV is under 21 px. In the two coverage charts (`data-coverage-chart`) `text-xs` is 16 px too, 24 px on the TV. A TV therefore shows the layout of a 1280x720 screen, so check a layout change at 1280 px first. Other pages keep their size. The markers are `data-shared-report` in `src/app/s/[id]/page.tsx`, in the server HTML, and `data-presentation-mode` on `<html>`.
- `zoom` enlarges `dvh` too. For a height in a report, or in a dialog that opens over it, write `calc(100*var(--dvh))`, never `100dvh` or `h-screen`.
- A size that JavaScript measures (`getBoundingClientRect`, `innerHeight`) is in screen pixels. Divide it by `element.currentCSSZoom` before you set it as a CSS size (the settings menu in `Navbar.tsx`, the tour, the double-tap heart).
- Paper and saved pictures do not follow the zoom: the rule is for screens only, and `getHtml2Canvas` removes both markers from the copy that it draws. The hidden frame of the copy (`.html2canvas-container`) also cancels the zoom.
- Never show text in a scaled copy (`transform: scale`): its real size is the font size times the scale. The team card preview in the Share dialog has its own layout with normal text sizes: the same leaning lanes, in two rows when there are more than three Pokémon, and only the hidden 800x450 card is saved, at 1600x900 (`TeamCardExport.tsx`). Its header is made smaller before the capture until it fits, to 12 px at least; for a longer text the picture grows. Nothing on it is cut. `teamCardMembers` (`src/lib/utils/team-card.ts`) decides what both show: the form on screen with its ability and item, and when the author hides items, no item, no Mega that comes from a stone and no ability that only the Mega has.
- The link preview (`link-preview-image.tsx`, 1200x630) shows the same content as the saved team card in the same style. X shows it at less than half its size, so its text is larger, and up to four Pokémon get larger text and art. A name, ability or item gets smaller until its longest word fits the lane; it is never cut inside a word. A long title takes two lines, then ends with an ellipsis.
- The slide dots are 44 px, so they do not all fit. The strip follows the current slide.

## Print
- Slides follow each other on paper. Do not force a page per slide, and do not keep a large block whole: both leave near-empty pages. Every `.grid` and its cells stay whole. Add `print-split` to a grid that can be long (team grid, calcs, game plan), and `print-keep-together` to a small block that is not a grid. Text can break inside a card. On paper a Pokémon slide has its stats beside the moves, its notes and calcs below, and no empty calcs box.
- Anything hidden behind a tab or below a width on screen needs `print:block` (game plans). `presenting:` styles are for the screen only.
- The browser's own print (Ctrl+P) gives the same pages as Export All Slides (`src/hooks/useBrowserPrint.ts`). Nothing can load after `beforeprint`, so a shared report appears only when the printable report (`src/lib/utils/print-module.ts`) and its pictures are loaded. It waits at most 1.5 seconds for both together. If the printable report is not there, the browser prints the slide on screen, and Export All Slides stops after the same 1.5 seconds with a message that asks to try again. Add a new kind of picture to `preloadPrintImages`. A page without a report prints itself.
- Item icons come from Showdown's one icon sheet (`ItemIcon`, `src/lib/data/item-icons.ts`), because most items have no icon file of their own. The icon is moved inside a clipped box, because html2canvas does not draw `object-position`.
- The type field prints with its colour (`print-color-adjust: exact`), because its text can be white. The large shadow behind the art is for the screen only.
- Do not add padding below a slide. On a full page it made a blank page.
- The page count depends on the content. The reference report (six Pokémon, one note, one matchup plan) prints on 7 pages, and on 5 without the plan. Each extra matchup plan with full spreads and two long game plans adds about three pages. Render the PDF again when a report slide changes.

## Surfaces
Use `Card` for every static surface with a border. The `as` prop sets the element (`section`, `article`, `aside`, `li`), and `className` can change the padding. These stay hand-written, for a reason:
- Links and buttons that look like a card (blog posts, Mega tiles, sample teams, report cards). They have hover, press and focus states, and `Card` has none.
- Lists and panels with rows or pictures up to the edge (dashboard cards, notifications, comments, match tracker, tables, tournament sheet). They need `overflow-hidden` and no padding.
- Dialogs, menus, popovers and floating prompts. They have a shadow, a 16 px radius and their own layer.
- Form fields.
- Notices and tinted boxes (`bg-surface-alt`, warning, danger). The colour is the message.
- Loading skeletons that copy one of the surfaces above.

## Reuse before writing
- Actions: `src/components/ui/Button.tsx` (primary, secondary, ghost; `sm`, `md`, `lg`). A link that looks like a button uses `buttonClass()` from the same file.
- Surfaces: `Card.tsx` (16 px padding, 24 px from 640 px, `compact` 12 px). Also `Toggle.tsx`.
- The content column: `src/components/layout/PageContainer.tsx`, or the `page-container` class on an element that is not a `div`. Do not write `max-w-5xl mx-auto px-*` again.
- Copy buttons: `useCopy` and `CopyError` (`src/hooks/useCopy.ts`, `src/components/ui/CopyError.tsx`). A button says "Copied" only after a successful copy; a refused copy shows the message until the next try.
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
- 44px touch targets in both directions (footer links have `min-h-11` and side padding on every width), labelled icon buttons, keyboard support (`CLAUDE.md`).

## Motion
- 150 to 300 ms, transform and opacity, subtle (`CLAUDE.md`, `design/taste.md`).
- CSS motion is cut by the `prefers-reduced-motion` block in `globals.css`.
- That block does not reach `motion/react`. Wrap those props with `useMotionSafe` (`src/hooks/useMotionSafe.ts`).
