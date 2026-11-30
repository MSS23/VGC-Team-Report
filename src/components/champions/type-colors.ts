import { TYPE_COLORS } from "@/lib/utils/type-colors";

/**
 * Pill colours for the /champions pages.
 *
 * This is a projection of the canonical `@/lib/utils/type-colors` palette, not
 * a second palette of its own: the /champions pills show the same 18 Pokémon
 * types as every other type badge in the app, so they use the same
 * test-guarded background/ink pairs. The copy that used to live here carried
 * pre-fix hexes with a hardcoded `text-white` and measured 1.49:1 (Electric) —
 * 13 of 18 types failed WCAG AA (VGC-344). Entries therefore ship the ink
 * colour alongside the background so callers never hardcode a foreground
 * again, and `__tests__/type-colors.a11y.test.ts` fails if any pair drops
 * below 4.5:1.
 *
 * Only `Stellar` is left out: it is a Tera-only type and nothing on
 * /champions renders a Tera type.
 */
export interface ChampionsTypeColor {
  bg: string;
  text: string;
}

export const CHAMPIONS_TYPE_COLORS: Record<string, ChampionsTypeColor> = Object.fromEntries(
  Object.entries(TYPE_COLORS)
    .filter(([type]) => type !== "Stellar")
    .map(([type, { bg, text }]) => [type, { bg, text }]),
);

/**
 * Fallback pill for type strings that are not in the dex (generated data has
 * shipped oddities like "Bird"). White on #4B5563 is 7.56:1; the old `#888`
 * fallback with white text was 3.54:1.
 */
export const NEUTRAL_TYPE_COLOR: ChampionsTypeColor = { bg: "#4B5563", text: "#FFFFFF" };

/** Inline style for a /champions type pill — always a readable bg/ink pair. */
export function championsTypeStyle(type: string): { backgroundColor: string; color: string } {
  const { bg, text } = CHAMPIONS_TYPE_COLORS[type] ?? NEUTRAL_TYPE_COLOR;
  return { backgroundColor: bg, color: text };
}
