import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TeraType } from "@/lib/types/pokemon";
import { TYPE_COLORS } from "@/lib/utils/type-colors";
import { TypeBadge } from "../TypeBadge";

/**
 * VGC-344: two local copies of the type palette paired pastel colours with
 * `text-white`. These checks went away with the Champions palette module. They
 * now hold for the one palette and the one badge that replaced it.
 * `type-colors.a11y.test.ts` covers the contrast of the solid pairs.
 */

const css = readFileSync("src/app/globals.css", "utf8");
const token = (selector: string, name: string) => css.split(selector)[1].match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))![1];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (color: number[]) => {
  const [r, g, b] = color.map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number[], b: number[]) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

const sources = readdirSync("src", { recursive: true, encoding: "utf8" })
  .map((file) => join("src", file).replace(/\\/g, "/"))
  .filter((file) => file.endsWith(".tsx") && !file.includes("__tests__"))
  .map((file) => ({ file, source: readFileSync(file, "utf8") }));

describe("type palette", () => {
  it("covers the 18 types and Stellar", () => {
    expect(Object.keys(TYPE_COLORS).sort()).toEqual([
      "Bug", "Dark", "Dragon", "Electric", "Fairy", "Fighting", "Fire", "Flying", "Ghost", "Grass",
      "Ground", "Ice", "Normal", "Poison", "Psychic", "Rock", "Steel", "Stellar", "Water",
    ]);
  });

  it.each([["light", ":root {"], ["dark", "[data-dark-mode] {"]])("shows every badge at 4.5:1 or better in %s mode", (_, selector) => {
    const surface = rgb(token(selector, "--surface"));
    const ink = rgb(token(selector, "--text-primary"));
    for (const type of [...Object.keys(TYPE_COLORS), "Bird"]) {
      const html = renderToStaticMarkup(<TypeBadge type={type as TeraType} />);
      const [, hex, alpha] = html.match(/background-color:(#[0-9a-fA-F]{6})([0-9a-fA-F]{2})/)!;
      expect(html, type).toContain("color:var(--text-primary)");
      const share = parseInt(alpha, 16) / 255;
      const tint = rgb(hex).map((c, i) => c * share + surface[i] * (1 - share));
      expect(contrast(ink, tint), type).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("has no second palette in a component", () => {
    // The team graphic runs in next/og and keeps its own map.
    const copies = sources.filter(({ file, source }) =>
      file !== "src/lib/sharing/team-graphic-image.tsx" && /\b(Electric|Grass|Steel|Fairy):\s*(\{\s*bg:\s*)?["']#/.test(source));
    expect(copies.map(({ file }) => file)).toEqual([]);
  });

  it("never puts white text on a type pill", () => {
    const pills = sources.flatMap(({ file, source }) =>
      [...source.matchAll(/<TypeBadge\b[^>]*>|<\w+(?:(?!<\w)[\s\S])*?(?:TYPE_COLORS\[|\btc\.bg\b|moveTypeStyle\()(?:(?!<\w)[\s\S])*?>/g)].map(([tag]) => ({ file, tag })));
    expect(pills.length).toBeGreaterThan(10);
    expect(pills.filter(({ tag }) => /text-white/.test(tag))).toEqual([]);
  });
});
