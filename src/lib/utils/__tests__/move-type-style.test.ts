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
});
