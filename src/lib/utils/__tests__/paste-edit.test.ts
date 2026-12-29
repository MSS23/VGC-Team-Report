import { describe, expect, it } from "vitest";
import { replacePokemonSpecies } from "@/lib/utils/paste-edit";

describe("replacePokemonSpecies", () => {
  it.each([
    ["Raichu @ Life Orb", "Ditto @ Life Orb"],
    ["Ace (Raichu) (F) @ Life Orb", "Ace (Ditto) (F) @ Life Orb"],
    ["Raichu@Life Orb", "Ditto @ Life Orb"],
    ["@Ace (Raichu)@Life Orb", "@Ace (Ditto) @ Life Orb"],
    ["Mew @ home (Raichu) (F) @ Life Orb", "Mew @ home (Ditto) (F) @ Life Orb"],
    ["A (Mew)@B (Raichu) (F) @ Life Orb", "A (Mew)@B (Ditto) (F) @ Life Orb"],
    ["A (Mew)@B (Raichu)", "A (Mew)@B (Ditto)"],
  ])("changes the species of %j and keeps its nickname, gender and item", (header, edited) => {
    expect(replacePokemonSpecies(`Pikachu\n- Fake Out\n\n${header}\n- Protect`, 1, "Ditto")).toBe(`Pikachu\n- Fake Out\n\n${edited}\n- Protect`);
  });
});
