import { Dex } from "@pkmn/dex";
import { describe, expect, it } from "vitest";
import { startsWithItem } from "@/lib/data/item-ids";

const names = (table: object) => (Object.values(table) as { name?: string; isNonstandard?: string | null }[]).filter((entry) => entry.name && entry.isNonstandard !== "CAP").map((entry) => entry.name!);

describe("startsWithItem", () => {
  // An item missing here can show in a nickname or below an ability when items are hidden.
  it("knows every item in the dex", () => {
    const items = names(Dex.data.Items);
    expect(items.length).toBeGreaterThan(500);
    expect(items.filter((name) => !startsWithItem(name))).toEqual([]);
  });

  it("finds no item in a species, or after the first word of a move or ability", () => {
    expect(names(Dex.data.Species).filter(startsWithItem)).toEqual([]);
    const rest = [...names(Dex.data.Moves), ...names(Dex.data.Abilities)].flatMap((name) => name.split(/[^\w]+/).slice(1).map((_, i, tail) => tail.slice(i).join(" ")));
    expect(rest.filter(startsWithItem)).toEqual([]);
  });

  it.each([["light ball (fast)", true], ["King's Rock", true], ["LifeOrb", true], ["Light", false], ["sh (Pikachu)", false], ["", false]])("reads %j as %s", (text, expected) => {
    expect(startsWithItem(text)).toBe(expected);
  });
});
