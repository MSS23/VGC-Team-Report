import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHAMPIONS_TYPE_COLORS,
  NEUTRAL_TYPE_COLOR,
  championsTypeStyle,
} from "@/components/champions/type-colors";
import { TYPE_COLORS } from "@/lib/utils/type-colors";

/**
 * Regression guard for VGC-344: "Type colours are duplicated in two more
 * places, both failing contrast".
 *
 * The 16 Nov fix corrected `@/lib/utils/type-colors` and guarded it with
 * `src/lib/utils/__tests__/type-colors.a11y.test.ts`. It never reached the
 * two further copies of the palette, each pairing its own hexes with a
 * hardcoded `text-white`:
 *
 *   - `src/components/champions/type-colors.ts` (used by the /champions index
 *     and the ~75 SSG mega landing pages)
 *   - `src/components/report/InlinePokemonEditor.tsx`
 *
 * 13 of 18 types failed WCAG 2.1 AA 4.5:1 for small text in each copy —
 * Electric worst at 1.49:1 white-on-#F8D030 — and the "Coming Soon" cards on
 * /champions used `text-white/70` inside an `opacity-60` card, which was
 * worse still (1.2–2.1:1). Every pill now reads from the canonical map,
 * which supplies a readable ink colour alongside each background.
 *
 * Ratios are computed from the WCAG formula rather than snapshotted, so any
 * future re-tint fails here instead of shipping an unreadable pill, and the
 * duplication assertions fail if a fourth local palette appears.
 */

const AA_SMALL_TEXT = 4.5;

/** WCAG 2.1 relative luminance of an opaque #rrggbb colour. */
function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => {
    const srgb = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** WCAG 2.1 contrast ratio between two opaque #rrggbb colours (1:1 – 21:1). */
function contrastRatio(a: string, b: string): number {
  const [lighter, darker] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf-8");

/** Every file that renders a /champions-style type pill. */
const PILL_CONSUMERS = [
  "src/app/champions/ChampionsContent.tsx",
  "src/app/champions/[pokemon]/MegaLandingContent.tsx",
  "src/components/report/InlinePokemonEditor.tsx",
];

describe("champions type pill contrast (VGC-344)", () => {
  const entries = Object.entries(CHAMPIONS_TYPE_COLORS);

  it("covers all 18 Pokémon types with opaque 6-digit hex values", () => {
    // A malformed hex would make parseInt return NaN and quietly render the
    // ratio assertions below meaningless, so validate the inputs first.
    expect(entries).toHaveLength(18);
    for (const [type, colors] of entries) {
      for (const key of ["bg", "text"] as const) {
        expect(colors[key], `${type}.${key}`).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
    // Stellar is Tera-only; nothing on /champions renders a Tera type.
    expect(CHAMPIONS_TYPE_COLORS.Stellar).toBeUndefined();
  });

  it.each(entries)("%s pill text meets AA (4.5:1) on its own background", (type, colors) => {
    const ratio = contrastRatio(colors.text, colors.bg);
    expect(
      ratio,
      `${type}: ${colors.text} on ${colors.bg} is ${ratio.toFixed(2)}:1, needs ${AA_SMALL_TEXT}:1`,
    ).toBeGreaterThanOrEqual(AA_SMALL_TEXT);
  });

  it("gives unknown type strings a readable neutral pill", () => {
    const ratio = contrastRatio(NEUTRAL_TYPE_COLOR.text, NEUTRAL_TYPE_COLOR.bg);
    expect(ratio, `neutral pill is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(AA_SMALL_TEXT);

    // The old fallback was `backgroundColor: "#888"` with a `text-white` class
    // (3.54:1). The helper must now always return both halves of the pair.
    const style = championsTypeStyle("Bird");
    expect(style).toEqual({
      backgroundColor: NEUTRAL_TYPE_COLOR.bg,
      color: NEUTRAL_TYPE_COLOR.text,
    });
  });

  it("stays a projection of the canonical palette instead of a second copy", () => {
    for (const [type, colors] of entries) {
      const canonical = TYPE_COLORS[type as keyof typeof TYPE_COLORS];
      expect(canonical, `${type} missing from canonical TYPE_COLORS`).toBeDefined();
      expect(colors, `${type} drifted from canonical TYPE_COLORS`).toEqual({
        bg: canonical.bg,
        text: canonical.text,
      });
    }
  });

  it.each(PILL_CONSUMERS)("%s declares no local type-colour palette", (file) => {
    const source = read(file);
    // A fourth copy would show up as type names mapped straight to hexes.
    for (const type of ["Electric", "Grass", "Steel", "Fairy"]) {
      expect(source, `${file} looks like it re-declares ${type}`).not.toMatch(
        new RegExp(`${type}:\\s*(\\{\\s*bg:\\s*)?["']#`),
      );
    }
  });

  it.each(PILL_CONSUMERS)("%s never hardcodes a white pill foreground", (file) => {
    const source = read(file);
    // The bug: `text-white` / `text-white/70` on a span whose background is a
    // type colour. Pills now take their ink from the palette, so no element
    // styled with a type background may carry a text-white utility.
    const pills = source.match(/<span[^>]*?(?:championsTypeStyle|typePillStyle)\([^)]*\)[\s\S]*?>/g) ?? [];
    expect(pills.length, `${file} renders no type pills — did the markup move?`).toBeGreaterThan(0);
    for (const pill of pills) {
      expect(pill, `${file}: type pill hardcodes a white foreground`).not.toMatch(/text-white/);
    }
  });
});
