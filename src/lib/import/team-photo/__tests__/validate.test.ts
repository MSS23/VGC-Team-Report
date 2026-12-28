import { Dex } from "@pkmn/dex";
import { describe, expect, it } from "vitest";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { HELD_ITEMS } from "../items";
import type { PhotoMon } from "../types";
import { photoTeamToPaste } from "../validate";

const sure = { species: 1, item: 1, ability: 1, moves: [1, 1, 1, 1], nature: 1, sp: 1 };
const incineroar: PhotoMon = {
  species: "Incineroar",
  item: "Sitrus Berry",
  ability: "Intimidate",
  moves: ["Fake Out", "Knock Off", "Parting Shot", "Flare Blitz"],
  nature: "Careful",
  sp: { hp: 32, atk: 2, def: 12, spa: 0, spd: 20, spe: 0 },
  confidence: sure,
};
const read = (...changes: Partial<PhotoMon>[]) =>
  photoTeamToPaste(changes.map((change) => ({ ...incineroar, ...change })));

describe("photoTeamToPaste", () => {
  it("writes a clean read as a paste the app parses back as Stat Points, with no warnings", () => {
    const { paste, warnings, pokemonCount } = read({});
    expect(warnings).toEqual([]);
    expect(pokemonCount).toBe(1);
    expect(paste).toBe(`Incineroar @ Sitrus Berry
Ability: Intimidate
Level: 50
EVs: 32 HP / 2 Atk / 12 Def / 20 SpD
Careful Nature
- Fake Out
- Knock Off
- Parting Shot
- Flare Blitz`);
    const [mon] = parseShowdownPaste(paste).pokemon;
    expect(mon).toMatchObject({ species: "Incineroar", item: "Sitrus Berry", nature: "Careful", statForm: "sp", evs: incineroar.sp });
  });

  it("ignores case, spaces and hyphens without a warning", () => {
    const { paste, warnings } = read({ species: "ninetales alola", item: "LIGHT CLAY", ability: "snow-warning", moves: ["auroraveil", "Freeze Dry", "U turn", "protect"] });
    expect(warnings).toEqual([]);
    expect(paste).toContain("Ninetales-Alola @ Light Clay\nAbility: Snow Warning");
    expect(paste).toContain("- Aurora Veil\n- Freeze-Dry\n- U-turn\n- Protect");
  });

  it("knows Mega Stones and special ability names", () => {
    const { paste, warnings } = read(
      { species: "Charizard", item: "Charizardite Y", ability: "Blaze" },
      { species: "Calyrex-Ice", ability: "As One (Glastrier)" },
    );
    expect(warnings).toEqual([]);
    expect(paste).toContain("Charizard @ Charizardite Y");
    expect(paste).toContain("Ability: As One (Glastrier)");
  });

  it("fixes a small misread of each kind of name and says what it changed", () => {
    const { paste, warnings } = read({ species: "Incinaroar", item: "Sitrus Bery", ability: "Intimidale", moves: ["Fake 0ut", "Knock Off", "Parting Shot", "Flare Blitz"], nature: "Carefull" });
    expect(paste).toContain("Incineroar @ Sitrus Berry\nAbility: Intimidate");
    expect(paste).toContain("Careful Nature\n- Fake Out");
    expect(warnings.map((w) => [w.field, w.kind])).toEqual([
      ["species", "corrected"], ["item", "corrected"], ["ability", "corrected"], ["move", "corrected"], ["nature", "corrected"],
    ]);
    expect(warnings[3].message).toBe('Move was read as "Fake 0ut" and changed to "Fake Out". Check it.');
  });

  it("keeps an unknown species and move for the user to fix, with a warning each", () => {
    const { paste, warnings } = read({ species: "Blorptangle", moves: ["Zorbing Flonk", "Knock Off", "Parting Shot", "Flare Blitz"] });
    expect(paste).toContain("Blorptangle @ Sitrus Berry");
    expect(paste).toContain("- Zorbing Flonk");
    expect(warnings).toMatchObject([
      { pokemon: "Blorptangle", field: "species", kind: "unknown" },
      { pokemon: "Blorptangle", field: "move", kind: "unknown" },
    ]);
  });

  // VGC-433: the species dictionary was pinned to CHAMPIONS_MC_DEX, so all 27 Reg
  // M-D additions were missing from it and only the full dex disambiguated them —
  // worst on the newest Pokémon, which are the ones on a fresh M-D team sheet.
  it("disambiguates a Reg M-D species through the Champions dictionary", () => {
    // One edit from Virizion (Reg M-D) and from Vivillon (not in Champions at all).
    const { paste, warnings } = read({ species: "Virilion", ability: "Justified" });
    expect(paste).toContain("Virizion @ Sitrus Berry");
    expect(paste).not.toContain("Vivillon");
    expect(warnings).toMatchObject([{ pokemon: "Virizion", field: "species", kind: "corrected" }]);

    // Latias has no Champions neighbour, so the pinned dex gave up on it entirely.
    expect(read({ species: "Latras", ability: "Levitate" }).paste).toContain("Latias @ Sitrus Berry");
  });

  it("does not guess when two names are equally close", () => {
    // One edit from both Haban Berry and Wacan Berry.
    const { paste, warnings } = read({ item: "Hacan Berry" });
    expect(paste).toContain("@ Hacan Berry");
    expect(warnings).toMatchObject([{ field: "item", kind: "unknown" }]);
  });

  it("flags an ability the species cannot have", () => {
    expect(read({ ability: "Levitate" }).warnings).toMatchObject([{ field: "ability", kind: "unknown" }]);
  });

  it("caps Stat Points at 32 per stat and 66 in total, and reports what was read", () => {
    const { paste, warnings } = read({ sp: { hp: 40, atk: 32, def: 0, spa: 0, spd: 4, spe: 0 } });
    expect(paste).toContain("EVs: 32 HP / 32 Atk / 2 SpD\n");
    expect(warnings).toMatchObject([{ field: "sp", kind: "corrected" }]);
    expect(warnings[0].message).toContain("40 HP / 32 Atk / 4 SpD");
    expect(parseShowdownPaste(paste).pokemon[0].statForm).toBe("sp");
  });

  it("marks low-confidence fields, including the exact move", () => {
    const { warnings } = read({ confidence: { ...sure, item: 0.3, moves: [1, 0.2, 1, 1], sp: 0.5 } });
    expect(warnings.map((w) => [w.field, w.kind])).toEqual([["item", "low-confidence"], ["move", "low-confidence"], ["sp", "low-confidence"]]);
    expect(warnings[1].message).toContain("Knock Off");
  });

  it("leaves out an unknown nature and warns", () => {
    const { paste, warnings } = read({ nature: "Sparkly" });
    expect(paste).not.toContain("Nature");
    expect(warnings).toMatchObject([{ field: "nature", kind: "unknown" }]);
  });

  it("reports stats missing from a whole team sheet once, and from one Pokémon by name", () => {
    const sheet = read({ nature: null, sp: null }, { species: "Rillaboom", ability: "Grassy Surge", nature: null, sp: null });
    expect(sheet.warnings).toMatchObject([
      { pokemon: null, field: "nature", kind: "missing" },
      { pokemon: null, field: "sp", kind: "missing" },
    ]);
    expect(sheet.paste).not.toContain("EVs:");
    const mixed = read({}, { species: "Rillaboom", ability: "Grassy Surge", nature: null });
    expect(mixed.warnings).toMatchObject([{ pokemon: "Rillaboom", field: "nature" }]);
  });

  it("keeps every Pokémon in the parsed team even when a name is unreadable or hostile", () => {
    const { paste } = read({ species: null }, { species: "Foo\n\nBar @ Baz (Qux)", item: null, moves: ["A\n\nB"] }, {});
    const team = parseShowdownPaste(paste);
    expect(team.pokemon.map((p) => p.species)).toEqual(["Unknown Pokemon", "Foo Bar Baz Qux", "Incineroar"]);
    expect(team.pokemon[1].item).toBeNull();
  });
});

it("every held item is spelled as Showdown spells it", () => {
  expect(HELD_ITEMS.filter((item) => Dex.items.get(item).name !== item || !Dex.items.get(item).exists)).toEqual([]);
});
