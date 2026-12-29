import { Dex } from "@pkmn/dex";
import { describe, expect, it } from "vitest";
import { isMoveName, isMoveSpelling } from "@/lib/data/move-ids";

describe("isMoveName", () => {
  // A move missing here, with a species in its note, reads as a new Pokemon.
  it("knows every move in the dex", () => {
    const names = Object.values(Dex.data.Moves)
      .filter((move) => move.name && !move.isZ && !move.isMax && move.isNonstandard !== "CAP")
      .map((move) => move.name!);
    expect(names.length).toBeGreaterThan(800);
    expect(names.filter((name) => !isMoveName(name))).toEqual([]);
    expect(names.filter((name) => !isMoveSpelling(name) || !isMoveSpelling(name.toUpperCase()))).toEqual([]);
  });

  it.each(["U-turn", "V-create", "Will-O-Wisp", "Double-Edge", "King's Shield", "King\u2019s Shield", "Fake  Out", "fake out"])("reads %j as the spelling of a move", (text) => {
    expect(isMoveSpelling(text)).toBe(true);
  });

  it.each(["F.L.Y", "F---ly", "F'ly", "F ly", "Fly.", "U.turn", "Uturn", "U turn", "Fake-Out", "FakeOut", "Kings Shield", "King.s Shield", "Will O Wisp", "Fly, Fly", ""])("does not read %j as the spelling of a move", (text) => {
    expect(isMoveSpelling(text)).toBe(false);
  });

  it.each([["- Protect ", true], ["u-turn", true], ["10,000,000 Volt Thunderbolt", false], ["Ace", false], ["", false]])("reads %j as %s", (text, expected) => {
    expect(isMoveName(text)).toBe(expected);
  });
});
