import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { getMoveTypeColor, getMoveTypeStyle } from "../move-type-style";
import { TYPE_COLORS } from "../type-colors";

describe("getMoveTypeStyle", () => {
  // Regression: pale types (Electric, Ice, Ground) rendered tinted text on a
  // tinted fill, well under 4.5:1. Text stays ink; the type colour tints the pill.
  it.each(["Thunderbolt", "Ice Beam", "Earthquake", "U-turn", "Flare Blitz"])("keeps %s text in ink with an even type border", (move) => {
    const style = getMoveTypeStyle(move);
    const color = getMoveTypeColor(move);
    expect(style?.color).toBe("var(--text-primary)");
    expect(Object.values(TYPE_COLORS).map((c) => c.bg)).toContain(color);
    expect(style?.borderColor).toBe(`${color}66`);
    expect(style).not.toHaveProperty("borderLeftColor");
    expect(style).not.toHaveProperty("borderLeftWidth");
  });

  it("returns null for unknown moves", () => {
    expect(getMoveTypeStyle("Not A Real Move")).toBeNull();
    expect(getMoveTypeColor("Not A Real Move")).toBeNull();
  });

  it("reads its colours from the canonical palette, never a local copy", () => {
    // VGC-426 was filed on the belief that this module carried a fifth copy of
    // the type palette. It does not — but nothing pinned that, so assert it.
    const source = readFileSync(resolve(process.cwd(), "src/lib/utils/move-type-style.ts"), "utf-8");
    expect(source).toMatch(/from "@\/lib\/utils\/type-colors"/);
    expect(source, "move-type-style must not hardcode colours").not.toMatch(/#[0-9A-Fa-f]{3,8}/);
    // The pre-fix code derived a darker text colour per type; the fix dropped
    // both the derivation and the "light types" exception list.
    expect(source).not.toMatch(/\bdarken\b|LIGHT_TYPES/);
  });
});

/**
 * Regression guard for VGC-426: "[A11y] Move-type pills fail contrast in BOTH
 * themes".
 *
 * Move pills used to paint the move's own type colour as the *text* colour on
 * a 10% tint of the same colour (`darken()`-ed for Electric, Ice, Ground,
 * Steel and Normal). Measured against `--surface`, 13 of 19 types fell under
 * WCAG 2.1 AA 4.5:1 in light mode (Grass worst at 1.94:1) and 10 of 19 in dark
 * mode (Dark worst at 2.53:1); against `--surface-alt` it was 17 and 10.
 *
 * The pill now keeps `--text-primary` as its text colour, so the type colour
 * only ever appears as the tint and the border. This test composites the tint
 * over the real surface tokens from `globals.css` and pins every type in both
 * themes, so flipping the text colour back to a type colour fails here instead
 * of shipping an unreadable pill.
 */
describe("move-type pill contrast (VGC-426)", () => {
  const AA_SMALL_TEXT = 4.5;

  const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf-8");

  /** Read a custom property out of one selector's block in globals.css. */
  function token(selector: string, name: string): string {
    const start = css.indexOf(`${selector} {`);
    expect(start, `globals.css no longer declares ${selector}`).toBeGreaterThanOrEqual(0);
    const block = css.slice(start, css.indexOf("\n}", start));
    const match = block.match(new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})`));
    expect(match, `${selector} no longer declares ${name} as a 6-digit hex`).not.toBeNull();
    return match![1];
  }

  // Light tokens live in `:root`, dark tokens in `[data-dark-mode]`. Reading
  // them (rather than copying the hexes) means a future re-tint of a surface
  // re-runs the contrast maths instead of silently invalidating this test.
  const THEMES = {
    light: {
      text: token(":root", "--text-primary"),
      surfaces: { "--surface": token(":root", "--surface"), "--surface-alt": token(":root", "--surface-alt") },
    },
    dark: {
      text: token("[data-dark-mode]", "--text-primary"),
      surfaces: {
        "--surface": token("[data-dark-mode]", "--surface"),
        "--surface-alt": token("[data-dark-mode]", "--surface-alt"),
      },
    },
  } as const;

  /** WCAG 2.1 relative luminance of an opaque sRGB triple. */
  function relativeLuminance([r, g, b]: readonly number[]): number {
    const [lr, lg, lb] = [r, g, b].map((v) => {
      const srgb = v / 255;
      return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
  }

  /** WCAG 2.1 contrast ratio between two opaque sRGB triples (1:1 – 21:1). */
  function contrastRatio(a: readonly number[], b: readonly number[]): number {
    const [lighter, darker] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
    return (lighter + 0.05) / (darker + 0.05);
  }

  const toRgb = (hex: string): number[] => [1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16));

  /** Composite `#rrggbb` at `alpha` over an opaque `#rrggbb` backdrop. */
  function composite(hex: string, alpha: number, backdrop: string): number[] {
    const fg = toRgb(hex);
    const bg = toRgb(backdrop);
    return fg.map((v, i) => v * alpha + bg[i] * (1 - alpha));
  }

  /** The pill's effective text/fill pair on a given surface, as rendered. */
  function pillPair(move: string, backdrop: string, themeText: string) {
    const style = getMoveTypeStyle(move);
    expect(style, `${move} is not in the move database`).not.toBeNull();

    const fill = String(style!.backgroundColor);
    const match = fill.match(/^(#[0-9A-Fa-f]{6})([0-9A-Fa-f]{2})$/);
    expect(match, `pill fill ${fill} is no longer an 8-digit hex tint`).not.toBeNull();
    const [, tint, alphaHex] = match!;

    // The text colour must stay a theme token — a type colour here is the bug.
    expect(style!.color, "pill text must be the theme ink token").toBe("var(--text-primary)");

    return {
      text: toRgb(themeText),
      fill: composite(tint, parseInt(alphaHex, 16) / 255, backdrop),
    };
  }

  /** One move per type, so every palette entry is exercised through MOVES. */
  const MOVE_PER_TYPE: Record<string, string> = {
    Normal: "Body Slam",
    Fire: "Flare Blitz",
    Water: "Surf",
    Electric: "Thunderbolt",
    Grass: "Energy Ball",
    Ice: "Ice Beam",
    Fighting: "Close Combat",
    Poison: "Sludge Bomb",
    Ground: "Earthquake",
    Flying: "Brave Bird",
    Psychic: "Psychic",
    Bug: "U-turn",
    Rock: "Rock Slide",
    Ghost: "Shadow Ball",
    Dragon: "Dragon Claw",
    Dark: "Knock Off",
    Steel: "Iron Head",
    Fairy: "Moonblast",
  };

  it("covers every non-Tera type in the canonical palette", () => {
    // Stellar is Tera-only: no move has it as its type.
    const covered = new Set(Object.keys(MOVE_PER_TYPE));
    for (const type of Object.keys(TYPE_COLORS)) {
      if (type === "Stellar") continue;
      expect(covered, `no sample move for ${type}`).toContain(type);
    }
  });

  it.each(Object.entries(MOVE_PER_TYPE))(
    "%s move pills (%s) meet AA in both themes on every surface",
    (type, move) => {
      expect(getMoveTypeColor(move), `${move} resolved to no type colour`).toBe(
        TYPE_COLORS[type as keyof typeof TYPE_COLORS].bg,
      );

      for (const [theme, cfg] of Object.entries(THEMES)) {
        for (const [surface, backdrop] of Object.entries(cfg.surfaces)) {
          const { text, fill } = pillPair(move, backdrop, cfg.text);
          const ratio = contrastRatio(text, fill);
          expect(
            ratio,
            `${type} (${move}) in ${theme} on ${surface}: ${ratio.toFixed(2)}:1, needs ${AA_SMALL_TEXT}:1`,
          ).toBeGreaterThanOrEqual(AA_SMALL_TEXT);
        }
      }
    },
  );

  it("sanity-checks the ratio and compositing maths", () => {
    expect(contrastRatio(toRgb("#000000"), toRgb("#FFFFFF"))).toBeCloseTo(21, 5);
    expect(contrastRatio(toRgb("#7AC74C"), toRgb("#7AC74C"))).toBeCloseTo(1, 5);
    // A fully transparent tint leaves the backdrop untouched; a fully opaque
    // one replaces it.
    expect(composite("#7AC74C", 0, "#FFFFFF")).toEqual([255, 255, 255]);
    expect(composite("#7AC74C", 1, "#FFFFFF")).toEqual(toRgb("#7AC74C"));
  });

  it("would fail if the pill went back to painting type colour as the text", () => {
    // Proves the assertions above have teeth rather than passing vacuously:
    // the pre-fix pairing is re-measured here and must still be unreadable.
    const grass = TYPE_COLORS.Grass.bg;
    const preFix = contrastRatio(toRgb(grass), composite(grass, 0x1a / 255, THEMES.light.surfaces["--surface"]));
    expect(preFix).toBeLessThan(AA_SMALL_TEXT);
  });
});
