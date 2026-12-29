import { Dex } from "@pkmn/dex";
import { describe, expect, it } from "vitest";
import { itemIconPosition } from "@/lib/data/item-icons";

describe("itemIconPosition", () => {
  it("has a place inside the 384 x 1152 sheet for every item in the dex", () => {
    const items = Object.values(Dex.data.Items) as { name?: string; isNonstandard?: string | null }[];
    const names = items.filter((item) => item.name && item.isNonstandard !== "CAP").map((item) => item.name!);
    expect(names.length).toBeGreaterThan(500);
    expect(names.filter((name) => {
      const at = itemIconPosition(name);
      return !at || at.x > 360 || at.y > 1128 || (at.x === 0 && at.y === 0);
    })).toEqual([]);
  });

  // Regression (post-release): these five have no file of their own on Showdown, so their icons never loaded.
  it.each([["Assault Vest", 581], ["Booster Energy", 745], ["Safety Goggles", 604], ["Loaded Dice", 751], ["Hearthflame Mask", 760]])("finds %s", (item, place) => {
    expect(itemIconPosition(item)).toEqual({ x: (place % 16) * 24, y: Math.floor(place / 16) * 24 });
  });

  it("gives nothing for text that is no item", () => {
    expect(itemIconPosition("(item hidden)")).toBeNull();
  });
});
