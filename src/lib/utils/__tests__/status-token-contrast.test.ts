import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Contrast guard for the semantic STATUS tokens (VGC-424).
 *
 * `--success` / `--warning` / `--danger` shipped as the Tailwind-600 values
 * (#16A34A / #D97706 / #DC2626). On the light surfaces they measured
 * 3.13 / 3.03 / 4.59 : 1 against `--background` and 2.89 / 2.80 / 4.24 : 1
 * against `--surface-alt`, so no component could legally put small text in
 * `text-success` or `text-warning`, and `text-danger` failed on cards. That
 * put CLAUDE.md's "semantic colour tokens" rule in direct conflict with its
 * 4.5:1 rule: any component following the first broke the second. VGC-409
 * hit exactly this and had to fall back to literal light/dark Tailwind pairs
 * (the VGC-316 convention) for SpeedTierChart's speed-tie badge.
 *
 * Status text appears on the page, on cards (`--surface`) and on the inset
 * panels (`--surface-alt`), so all three are asserted, in both themes and in
 * the print container — every block in globals.css that declares these
 * tokens. Values are read out of the stylesheet rather than copied, the same
 * way accent-contrast.test.ts and random-accent.test.ts read it, so the
 * guard tracks the tokens instead of a snapshot of them.
 */

const GLOBALS_CSS = readFileSync(
  resolve(process.cwd(), "src/app/globals.css"),
  "utf-8",
);

// ── WCAG 2.1 relative luminance / contrast ratio ────────────────────

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  expect(full, `not a 6-digit hex: ${hex}`).toMatch(/^[0-9a-fA-F]{6}$/);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const AA_NORMAL = 4.5;

// ── token extraction ────────────────────────────────────────────────

/**
 * Read a custom property out of a selector's block in globals.css.
 *
 * A selector can open more than one block (`#print-container` has a display
 * rule as well as the colour pin), so every block is searched and the LAST
 * declaration wins, which is what the cascade does.
 */
function cssToken(selector: string, prop: string): string {
  const segments = GLOBALS_CSS.split(selector).slice(1);
  expect(
    segments.length,
    `selector not found in globals.css: ${selector}`,
  ).toBeGreaterThan(0);
  const re = new RegExp(`${prop}:\\s*(#[0-9a-fA-F]{3,8})`);
  let found: string | undefined;
  for (const segment of segments) {
    const m = segment.slice(0, segment.indexOf("}")).match(re);
    if (m) found = m[1];
  }
  expect(found, `${prop} not found in ${selector}`).toBeTruthy();
  return found!;
}

const STATUS_PROPS = ["--success", "--warning", "--danger"] as const;
const SURFACE_PROPS = ["--background", "--surface", "--surface-alt"] as const;

/**
 * Every block that re-declares the status tokens, with the surfaces that are
 * live inside it. `:root` is light mode, `[data-dark-mode]` re-declares all
 * six names, and `#print-container` pins the light set for PDF export.
 * `[data-creator-mode]` re-declares only the surfaces (#ffffff / #ffffff /
 * #FAFAF7) and inherits the `:root` status values, so it is folded into the
 * light case as three extra backdrops.
 */
const BLOCKS = {
  ":root {": [":root {", "[data-creator-mode] {"],
  "[data-dark-mode] {": ["[data-dark-mode] {"],
  "#print-container {": ["#print-container {"],
} as const;

type Case = {
  label: string;
  token: string;
  value: string;
  surface: string;
  backdrop: string;
};

const CASES: Case[] = Object.entries(BLOCKS).flatMap(
  ([tokenBlock, surfaceBlocks]) =>
    STATUS_PROPS.flatMap((prop) =>
      surfaceBlocks.flatMap((surfaceBlock) =>
        SURFACE_PROPS.map((surfaceProp) => ({
          label: `${prop} on ${surfaceProp} (${tokenBlock.replace(" {", "")}${
            surfaceBlock === tokenBlock ? "" : ` + ${surfaceBlock.replace(" {", "")}`
          })`,
          token: prop,
          value: cssToken(tokenBlock, prop),
          surface: surfaceProp,
          backdrop: cssToken(surfaceBlock, surfaceProp),
        })),
      ),
    ),
);

describe("semantic status token contrast (VGC-424)", () => {
  it("found every status token in every block that declares them", () => {
    // 3 blocks × 3 tokens × 3 surfaces, plus creator-mode's 3 extra light
    // backdrops × 3 tokens. If a block stops declaring the tokens, or a new
    // one starts, this count moves and the matrix below is no longer honest.
    expect(CASES).toHaveLength(36);
    for (const prop of STATUS_PROPS) {
      expect(
        cssToken(":root {", prop).toLowerCase(),
        `${prop} light`,
      ).not.toBe(cssToken("[data-dark-mode] {", prop).toLowerCase());
    }
  });

  it("exposes all three to Tailwind, so the utilities exist at all", () => {
    for (const prop of STATUS_PROPS) {
      expect(GLOBALS_CSS).toContain(
        `--color-${prop.slice(2)}: var(${prop})`,
      );
    }
  });

  // REGRESSION: this is the assertion that `text-warning` (3.03 : 1) and
  // `text-success` (3.13 : 1) failed on --background, and that all three
  // failed on --surface-alt. Small status text has to clear AA on every
  // surface it can land on, or the token is unusable for text by
  // construction.
  it.each(CASES.map((c) => [c.label, c] as const))(
    "%s clears AA for small text",
    (_label, c) => {
      expect(
        contrast(c.value, c.backdrop),
        `${c.token} ${c.value} on ${c.surface} ${c.backdrop}`,
      ).toBeGreaterThanOrEqual(AA_NORMAL);
    },
  );

  // The print container pins light values so a dark-mode report still
  // exports readable on white; if it drifts from :root the PDF gets a
  // different (and unverified) status palette from the screen.
  it("print container matches the light-mode status palette", () => {
    for (const prop of STATUS_PROPS) {
      expect(cssToken("#print-container {", prop).toLowerCase(), prop).toBe(
        cssToken(":root {", prop).toLowerCase(),
      );
    }
  });

  // The one place a status token is used as a solid FILL rather than as text
  // (`bg-danger text-white`, the report error toast). Darkening the token for
  // the text case must not be allowed to flip the fill case, in either
  // direction — so the white-ink pairing is pinned too.
  it("keeps white ink legible on the light-mode status fills", () => {
    for (const prop of STATUS_PROPS) {
      expect(
        contrast("#FFFFFF", cssToken(":root {", prop)),
        `white on ${prop}`,
      ).toBeGreaterThanOrEqual(AA_NORMAL);
    }
  });
});
