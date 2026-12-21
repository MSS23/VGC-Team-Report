import { describe, expect, it } from "vitest";
import { TYPE_COLORS } from "@/lib/utils/type-colors";
import { typeBadgeColors } from "@/lib/sharing/team-graphic-image";

/**
 * Regression guard: the share card's type badges used to come from a second,
 * hand-maintained palette in `team-graphic-image.tsx` — a full `TYPE_BG` plus a
 * `TYPE_TEXT` dark-ink override covering only Electric/Ice/Ground/Steel, with
 * `TYPE_TEXT[t] ?? "#FFF"` at the render sites. The canonical map gives dark
 * ink to fourteen types, so the nine remaining pastels shipped white ink at
 * 2.08:1 (Grass) to 3.15:1 (Psychic) against the WCAG AA 4.5:1 floor for small
 * text. The badges are 8–14px in the rendered PNG, so the 4.5:1 bar applies.
 *
 * `src/lib/utils/__tests__/type-colors.a11y.test.ts` guards the canonical map's
 * own contrast and bans duplicate palettes; this file asserts the share card
 * actually reads that map, because satori cannot resolve CSS custom properties
 * and the colours therefore have to be concrete hex at render time.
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

describe("share card type badges", () => {
  const types = Object.keys(TYPE_COLORS) as (keyof typeof TYPE_COLORS)[];

  it("covers every canonical type", () => {
    expect(types.length).toBeGreaterThanOrEqual(19);
  });

  it.each(types)("%s uses the canonical background/ink pair", (type) => {
    expect(typeBadgeColors(type)).toEqual({
      background: TYPE_COLORS[type].bg,
      color: TYPE_COLORS[type].text,
    });
  });

  it.each(types)("%s badge ink meets AA (4.5:1) on the card", (type) => {
    const { background, color } = typeBadgeColors(type);
    const ratio = contrastRatio(color, background);
    expect(
      ratio,
      `${type}: ${color} on ${background} is ${ratio.toFixed(2)}:1, needs ${AA_SMALL_TEXT}:1`,
    ).toBeGreaterThanOrEqual(AA_SMALL_TEXT);
  });

  it("never pairs white ink with one of the nine pastels that used to fail", () => {
    // The exact set the old `TYPE_TEXT[t] ?? "#FFF"` fallback caught.
    const previouslyFailing = [
      "Grass", "Bug", "Normal", "Rock", "Flying", "Fire", "Fairy", "Water", "Psychic",
    ] as const;
    for (const type of previouslyFailing) {
      expect(typeBadgeColors(type).color.toUpperCase(), type).not.toBe("#FFFFFF");
    }
  });

  it("falls back to a readable neutral for type strings outside the dex", () => {
    // Generated data has shipped oddities like "Bird"; white on #666666 is 5.74:1.
    const fallback = typeBadgeColors("Bird");
    expect(fallback).toEqual({ background: "#666666", color: "#FFFFFF" });
    expect(contrastRatio(fallback.color, fallback.background)).toBeGreaterThanOrEqual(AA_SMALL_TEXT);
  });

  it("sanity-checks the ratio maths against known WCAG reference pairs", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#7AC74C", "#7AC74C")).toBeCloseTo(1, 5);
  });
});
