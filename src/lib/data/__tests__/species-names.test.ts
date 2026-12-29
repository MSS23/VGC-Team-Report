import { describe, expect, it } from "vitest";
import { allSpecies } from "@/lib/data/dex-subset";
import { MEGA_POKEMON_LIST } from "@/lib/data/mega-pokemon";
import { POKEMON_DATA } from "@/lib/data/pokemon";
import { isSpeciesName } from "@/lib/data/species-names";

describe("isSpeciesName", () => {
  // A species missing here reads as a note, so its nicknamed header can be hidden.
  it("knows every species in the dex tables, forms and Megas included", () => {
    const names = [
      ...allSpecies().map((species) => species.name),
      ...Object.keys(POKEMON_DATA),
      ...MEGA_POKEMON_LIST.map((mega) => mega.dataKey),
    ];
    expect(names.length).toBeGreaterThan(1500);
    expect(names.filter((name) => !isSpeciesName(name))).toEqual([]);
  });

  it.each(["pikachu", "IRON HANDS", " Mr. Mime ", "Flabébé", "Type: Null", "Farfetch’d", "raichu-alola", "Vivillon-Pokeball", "Gastrodon-East"])("knows %s", (name) => {
    expect(isSpeciesName(name)).toBe(true);
  });

  it.each(["max", "Max", "optional", "foul play", "outspeeds base 100", "mew tier", "Miraidon-matchup", "miraidon-", "pikachu-252", "", "-"])("does not know the note %s", (note) => {
    expect(isSpeciesName(note)).toBe(false);
  });
});
