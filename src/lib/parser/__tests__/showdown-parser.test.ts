import { describe, it, expect } from "vitest";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { extractSpecies } from "@/lib/utils/extract-species";
import { replacePokemonSpecies } from "@/lib/utils/paste-edit";

const GARCHOMP_BLOCK = `Garchomp @ Life Orb
Ability: Rough Skin
Level: 50
Tera Type: Fire
Shiny: Yes
EVs: 4 HP / 252 Atk / 252 Spe
Jolly Nature
- Earthquake
- Dragon Claw
- Protect
- Swords Dance`;

const FULL_TEAM_PASTE = [
  `Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 252 Atk / 252 Spe / 4 HP\nJolly Nature\n- Earthquake\n- Dragon Claw\n- Protect\n- Swords Dance`,
  `Flutter Mane @ Choice Specs\nAbility: Protosynthesis\nEVs: 252 SpA / 252 Spe / 4 HP\nTimid Nature\n- Moonblast\n- Shadow Ball\n- Dazzling Gleam\n- Mystical Fire`,
  `Incineroar @ Safety Goggles\nAbility: Intimidate\nEVs: 252 HP / 4 Atk / 252 SpD\nCareful Nature\n- Fake Out\n- Flare Blitz\n- Knock Off\n- Parting Shot`,
  `Rillaboom @ Assault Vest\nAbility: Grassy Surge\nEVs: 252 HP / 252 Atk / 4 SpD\nAdamant Nature\n- Grassy Glide\n- Wood Hammer\n- Fake Out\n- U-turn`,
  `Urshifu-Rapid-Strike @ Focus Sash\nAbility: Unseen Fist\nEVs: 252 Atk / 4 SpD / 252 Spe\nJolly Nature\n- Surging Strikes\n- Close Combat\n- Aqua Jet\n- Detect`,
  `Tornadus @ Covert Cloak\nAbility: Prankster\nEVs: 4 HP / 252 SpA / 252 Spe\nTimid Nature\n- Bleakwind Storm\n- Tailwind\n- Rain Dance\n- Protect`,
].join("\n\n");

describe("parseShowdownPaste", () => {
  describe("basic single Pokemon parse", () => {
    it("parses species, item, ability, nature, moves, EVs", () => {
      const result = parseShowdownPaste(GARCHOMP_BLOCK);
      expect(result.pokemon).toHaveLength(1);
      const mon = result.pokemon[0];
      expect(mon.species).toBe("Garchomp");
      expect(mon.item).toBe("Life Orb");
      expect(mon.ability).toBe("Rough Skin");
      expect(mon.nature).toBe("Jolly");
      expect(mon.moves).toEqual(["Earthquake", "Dragon Claw", "Protect", "Swords Dance"]);
      expect(mon.evs.atk).toBe(252);
      expect(mon.evs.spe).toBe(252);
      expect(mon.evs.hp).toBe(4);
      expect(mon.evs.def).toBe(0);
    });

    it("parses level, shiny, and tera type", () => {
      const result = parseShowdownPaste(GARCHOMP_BLOCK);
      const mon = result.pokemon[0];
      expect(mon.level).toBe(50);
      expect(mon.shiny).toBe(true);
      expect(mon.teraType).toBe("Fire");
    });

    it("defaults IVs to 31 when not specified", () => {
      const result = parseShowdownPaste(GARCHOMP_BLOCK);
      const mon = result.pokemon[0];
      expect(mon.ivs).toEqual({ hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 });
    });
  });

  describe("full 6-Pokemon team", () => {
    it("parses all 6 Pokemon", () => {
      const result = parseShowdownPaste(FULL_TEAM_PASTE);
      expect(result.pokemon).toHaveLength(6);
      expect(result.pokemon[0].species).toBe("Garchomp");
      expect(result.pokemon[1].species).toBe("Flutter Mane");
      expect(result.pokemon[5].species).toBe("Tornadus");
    });
  });

  describe("nickname + species", () => {
    it("parses nickname and species from 'Nickname (Species) @ Item'", () => {
      const paste = `Big Boy (Garchomp) @ Life Orb\nAbility: Rough Skin\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].species).toBe("Garchomp");
      expect(result.pokemon[0].nickname).toBe("Big Boy");
      expect(result.pokemon[0].item).toBe("Life Orb");
    });
  });

  describe("gender detection", () => {
    it("detects gender from 'Species (F) @ Item'", () => {
      const paste = `Garchomp (F) @ Life Orb\nAbility: Rough Skin\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].species).toBe("Garchomp");
      expect(result.pokemon[0].gender).toBe("F");
      expect(result.pokemon[0].nickname).toBeNull();
    });

    it("detects male gender", () => {
      const paste = `Garchomp (M) @ Life Orb\nAbility: Rough Skin\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].gender).toBe("M");
    });
  });

  describe("team name from header", () => {
    it("extracts team name from === header with format tag", () => {
      const paste = `=== [gen9vgc2024regg] My Team ===\n\n${GARCHOMP_BLOCK}`;
      const result = parseShowdownPaste(paste);
      expect(result.teamName).toBe("My Team");
    });

    it("extracts team name from === header without format tag", () => {
      const paste = `=== Cool Team ===\n\n${GARCHOMP_BLOCK}`;
      const result = parseShowdownPaste(paste);
      expect(result.teamName).toBe("Cool Team");
    });

    it("header with no blank line after it does not eat the first Pokemon (regression)", () => {
      const paste = `=== [gen9vgc2025regi] Worlds Team ===\n${GARCHOMP_BLOCK}`;
      const result = parseShowdownPaste(paste);
      expect(result.teamName).toBe("Worlds Team");
      expect(result.pokemon).toHaveLength(1);
      expect(result.pokemon[0].species).toBe("Garchomp");
    });
  });

  describe("empty paste", () => {
    it("returns empty pokemon array with warning for empty string", () => {
      const result = parseShowdownPaste("");
      expect(result.pokemon).toHaveLength(0);
      expect(result.warnings.length).toBeGreaterThan(0);
    });

    it("returns empty pokemon array with warning for whitespace-only paste", () => {
      const result = parseShowdownPaste("   \n\n   ");
      expect(result.pokemon).toHaveLength(0);
      expect(result.warnings.length).toBeGreaterThan(0);
    });
  });

  describe("EV validation", () => {
    it("generates warning when EVs exceed 510", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 252 HP / 252 Atk / 252 Spe\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.warnings.some(w => w.includes("510"))).toBe(true);
    });

    it("no warning when EVs are exactly 510", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 6 HP / 252 Atk / 252 Spe\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.warnings.some(w => w.includes("510"))).toBe(false);
    });
  });

  describe("no moves warning", () => {
    it("generates warning when Pokemon has no moves", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nJolly Nature`;
      const result = parseShowdownPaste(paste);
      expect(result.warnings.some(w => w.includes("No moves"))).toBe(true);
    });
  });

  describe("unicode non-breaking spaces", () => {
    it("parses EVs with non-breaking spaces (\\u00a0)", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 252\u00a0Atk / 252\u00a0Spe / 4\u00a0HP\nJolly Nature\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      const mon = result.pokemon[0];
      expect(mon.evs.atk).toBe(252);
      expect(mon.evs.spe).toBe(252);
      expect(mon.evs.hp).toBe(4);
    });
  });

  describe("\\r\\n line endings", () => {
    it("parses paste with Windows-style line endings", () => {
      const paste = `Garchomp @ Life Orb\r\nAbility: Rough Skin\r\nEVs: 252 Atk / 252 Spe\r\nJolly Nature\r\n- Earthquake\r\n- Dragon Claw`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon).toHaveLength(1);
      expect(result.pokemon[0].species).toBe("Garchomp");
      expect(result.pokemon[0].moves).toEqual(["Earthquake", "Dragon Claw"]);
    });
  });

  describe("more than 6 Pokemon", () => {
    it("truncates to 6 with warning", () => {
      const blocks = Array.from({ length: 7 }, (_, i) =>
        `Mon${i + 1} @ Leftovers\nAbility: Test\n- Tackle`
      );
      const paste = blocks.join("\n\n");
      const result = parseShowdownPaste(paste);
      expect(result.pokemon).toHaveLength(6);
      expect(result.warnings.some(w => w.includes("7") && w.includes("6"))).toBe(true);
    });
  });

  describe("Shiny: Yes detection", () => {
    it("sets shiny to true when Shiny: Yes", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nShiny: Yes\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].shiny).toBe(true);
    });

    it("sets shiny to false when not specified", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].shiny).toBe(false);
    });
  });

  describe("Tera Type parsing", () => {
    it("parses valid Tera Type", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nTera Type: Fairy\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].teraType).toBe("Fairy");
    });

    it("sets teraType to null when not specified", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].teraType).toBeNull();
    });

    // VGC-294: `Tera Type: Stellar` was silently dropped because the guard
    // only accepted the 18 members of PokemonType, so the user's Stellar Tera
    // vanished from the report with no warning.
    it("VGC-294: keeps Tera Type: Stellar instead of dropping it", () => {
      const paste = [
        "Terapagos @ Leftovers",
        "Ability: Tera Shift",
        "Tera Type: Stellar",
        "EVs: 252 HP / 4 SpA / 252 SpD",
        "Calm Nature",
        "- Tera Starstorm",
      ].join("\n");
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].teraType).toBe("Stellar");
      expect(result.warnings).toEqual([]);
    });

    it("VGC-294: parses all 18 standard Tera types", () => {
      const types = [
        "Normal", "Fire", "Water", "Electric", "Grass", "Ice",
        "Fighting", "Poison", "Ground", "Flying", "Psychic", "Bug",
        "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy",
      ];
      for (const type of types) {
        const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nTera Type: ${type}\n- Earthquake`;
        expect(parseShowdownPaste(paste).pokemon[0].teraType).toBe(type);
      }
    });

    it("VGC-294: still rejects an invalid Tera Type", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nTera Type: Banana\n- Earthquake`;
      expect(parseShowdownPaste(paste).pokemon[0].teraType).toBeNull();
    });
  });

  describe("Level parsing", () => {
    it("forces level 50 even when paste specifies level 100", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nLevel: 100\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].level).toBe(50);
    });

    it("defaults to level 50 when not specified", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].level).toBe(50);
    });
  });

  describe("IVs parsing", () => {
    it("parses explicit IVs", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nIVs: 0 Atk / 0 Spe\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].ivs.atk).toBe(0);
      expect(result.pokemon[0].ivs.spe).toBe(0);
      // Unspecified IVs default to 31
      expect(result.pokemon[0].ivs.hp).toBe(31);
      expect(result.pokemon[0].ivs.spa).toBe(31);
    });

    it("defaults all IVs to 31 when not specified", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].ivs).toEqual({ hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 });
    });
  });
});

// Critic pass 2: a blank line inside a set made a Pokemon called "- Protect".
describe("stray blank lines inside a set", () => {
  const lines = GARCHOMP_BLOCK.split("\n");
  const whole = parseShowdownPaste(GARCHOMP_BLOCK).pokemon;

  it.each(lines.slice(1).map((line, i) => [line, i + 1] as const))("reads the same set with a blank line above %s", (_line, at) => {
    const paste = [...lines.slice(0, at), "", ...lines.slice(at)].join("\n");
    expect(parseShowdownPaste(paste)).toMatchObject({ pokemon: whole, warnings: [] });
    expect(extractSpecies(paste)).toEqual(["Garchomp"]);
  });

  it("reads the same set when every line is followed by blank lines", () => {
    expect(parseShowdownPaste(lines.join("\n\n")).pokemon).toEqual(whole);
    expect(parseShowdownPaste(lines.join("\r\n \r\n\t\r\n")).pokemon).toEqual(whole);
  });

  it("keeps a full team of six when one set is split", () => {
    const names = ["Garchomp", "Raichu", "Incineroar", "Amoonguss", "Rillaboom", "Pelipper"];
    const sets = names.map((name) => `${name} @ Sitrus Berry\nAbility: Test\n- Fake Out\n- Protect`);
    const normal = parseShowdownPaste(sets.join("\n\n"));
    expect(normal.pokemon.map((p) => p.species)).toEqual(names);
    sets[1] = sets[1].replace("\n- Protect", "\n\n- Protect");
    expect(parseShowdownPaste(sets.join("\n\n"))).toEqual(normal);
    expect(extractSpecies(sets.join("\n\n"))).toEqual(names);
  });

  it("still starts a new Pokemon for a name, a nickname or a bare species", () => {
    const paste = "Raichu\n\nPikachu\n\n- Ace (Garchomp)\n- Protect\n\nEVs: lol (Dugtrio)\n- Dig\n\nAbility: As One (Glastrier)";
    expect(parseShowdownPaste(paste).pokemon.map((p) => [p.species, p.ability, p.moves])).toEqual([
      ["Raichu", null, []], ["Pikachu", null, []], ["Garchomp", null, ["Protect"]], ["Dugtrio", null, ["Dig"]], ["Glastrier", null, []],
    ]);
  });

  it.each(["", " @ Light Ball"])("does not give the fields of a lower-case nickname header to the Pokemon above%s", (item) => {
    const paste = `Raichu\n- Fake Out\n\nSP: 1 HP (pikachu)${item}\nAbility: Static\n- Protect`;
    expect(parseShowdownPaste(paste).pokemon.map((p) => [p.species, p.nickname, p.ability, p.moves])).toEqual([
      ["Raichu", null, null, ["Fake Out"]], ["pikachu", "SP: 1 HP", "Static", ["Protect"]],
    ]);
    expect(extractSpecies(paste)).toEqual(["Raichu", "pikachu"]);
  });

  it.each(["- Protect (optional)", "- Protect (Optional)", "- Protect (or Fake Out)"])("does not read the note in %s as a Pokemon", (move) => {
    const paste = `Pikachu\n\n${move}`;
    expect(parseShowdownPaste(paste).pokemon.map((p) => [p.species, p.moves])).toEqual([["Pikachu", [move.slice(2)]]]);
    expect(extractSpecies(paste)).toEqual(["Pikachu"]);
  });

  it.each([
    ["moves before any Pokemon", "- Protect\n\n"],
    ["moves below a title", "=== Team ===\n\n- Protect\n\n"],
    ["a move with no space", "-Protect\n\n"],
    ["a set without its name", "Raichu\nAbility: Static\n- Fake Out\n\nAbility: Drought\n- Eruption\n\n"],
    ["a fifth move", "Raichu\n- A\n- B\n- C\n- D\n\n- E\n\n"],
  ])("makes no Pokemon from %s, and says so", (_name, before) => {
    const paste = before + GARCHOMP_BLOCK;
    const { pokemon, warnings } = parseShowdownPaste(paste);
    expect(pokemon.map((p) => p.species)).toEqual(before.includes("Raichu") ? ["Raichu", "Garchomp"] : ["Garchomp"]);
    expect(extractSpecies(paste)).toEqual(pokemon.map((p) => p.species));
    expect(pokemon.at(-1)).toEqual(whole[0]);
    expect(warnings.join()).toContain("Skipped part of the paste");
  });
});

describe("parseShowdownPaste statForm (VGC-291)", () => {
  // EV-shaped spread: 252 > 32 per-stat, so shape inference reads it as EVs.
  const EV_SHAPED = `Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 4 HP / 252 Atk / 252 Spe\nJolly Nature\n- Earthquake`;
  // SP-shaped spread: every stat <= 32, so shape inference reads it as SP.
  const SP_SHAPED = `Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 2 HP / 32 Atk / 32 Spe\nJolly Nature\n- Earthquake`;

  describe("regulation supplied", () => {
    it("marks every Pokemon as 'sp' for a Champions regulation", () => {
      for (const reg of ["Reg M-A", "Reg M-B", "Reg M-C"]) {
        const result = parseShowdownPaste(FULL_TEAM_PASTE, { regulation: reg });
        expect(result.pokemon).toHaveLength(6);
        for (const mon of result.pokemon) {
          expect(mon.statForm).toBe("sp");
        }
      }
    });

    it("marks an EV-shaped Champions paste as 'sp' anyway — the regulation wins over the shape", () => {
      const result = parseShowdownPaste(EV_SHAPED, { regulation: "Reg M-C" });
      expect(result.pokemon[0].statForm).toBe("sp");
    });

    it("marks every Pokemon as 'ev' for a non-Champions regulation", () => {
      const result = parseShowdownPaste(FULL_TEAM_PASTE, { regulation: "Reg G" });
      expect(result.pokemon).toHaveLength(6);
      for (const mon of result.pokemon) {
        expect(mon.statForm).toBe("ev");
      }
    });

    it("marks an SP-shaped non-Champions paste as 'ev' anyway — the regulation wins over the shape", () => {
      const result = parseShowdownPaste(SP_SHAPED, { regulation: "Reg H" });
      expect(result.pokemon[0].statForm).toBe("ev");
    });
  });

  describe("no regulation supplied", () => {
    it("infers 'ev' from an EV-shaped spread", () => {
      expect(parseShowdownPaste(EV_SHAPED).pokemon[0].statForm).toBe("ev");
    });

    it("infers 'sp' from an SP-shaped spread", () => {
      expect(parseShowdownPaste(SP_SHAPED).pokemon[0].statForm).toBe("sp");
    });

    it("infers 'ev' for an all-zero spread (no EVs line)", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nJolly Nature\n- Earthquake`;
      expect(parseShowdownPaste(paste).pokemon[0].statForm).toBe("ev");
    });

    it("infers per Pokemon, so a mixed-shape paste is not forced team-wide", () => {
      const result = parseShowdownPaste(`${EV_SHAPED}\n\n${SP_SHAPED}`);
      expect(result.pokemon.map((p) => p.statForm)).toEqual(["ev", "sp"]);
    });

    it("treats an empty regulation string as 'not supplied' and still infers", () => {
      expect(parseShowdownPaste(SP_SHAPED, { regulation: "" }).pokemon[0].statForm).toBe("sp");
      expect(parseShowdownPaste(SP_SHAPED, {}).pokemon[0].statForm).toBe("sp");
    });
  });

  describe("notes on a line", () => {
    it.each(["Timid Nature (fast)", "Timid Nature # fast", "Timid\u2028Nature\u2028(fast)"])("reads the nature in %j", (line) => {
      expect(parseShowdownPaste(`Pikachu\n${line}\n- Protect`).pokemon).toEqual([expect.objectContaining({ species: "Pikachu", nature: "Timid", moves: ["Protect"] })]);
    });

    it("keeps a move whose note names a species in the set above it", () => {
      for (const gap of ["\n", "\n\n"]) {
        const { pokemon } = parseShowdownPaste(`Pikachu\n- Fake Out${gap}- Protect (Miraidon)\n- Thunderbolt`);
        expect(pokemon).toEqual([expect.objectContaining({ species: "Pikachu", moves: ["Fake Out", "Protect (Miraidon)", "Thunderbolt"] })]);
      }
    });

    it("still reads a nickname that starts with a dash as a Pokemon", () => {
      const { pokemon } = parseShowdownPaste("Pikachu\n- Fake Out\n\n- Ace (Miraidon)\nAbility: Hadron Engine\n- Thunderbolt");
      expect(pokemon.map((p) => p.species)).toEqual(["Pikachu", "Miraidon"]);
    });
  });

  describe("one-argument call is unchanged", () => {
    it("parses identically with and without an empty options object", () => {
      expect(parseShowdownPaste(FULL_TEAM_PASTE)).toEqual(
        parseShowdownPaste(FULL_TEAM_PASTE, {})
      );
    });

    it("still returns the same parsed fields as before the option existed", () => {
      const result = parseShowdownPaste(GARCHOMP_BLOCK);
      expect(result.pokemon).toHaveLength(1);
      const mon = result.pokemon[0];
      expect(mon.species).toBe("Garchomp");
      expect(mon.item).toBe("Life Orb");
      expect(mon.ability).toBe("Rough Skin");
      expect(mon.nature).toBe("Jolly");
      expect(mon.evs).toEqual({ hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 });
      expect(mon.moves).toHaveLength(4);
      expect(result.warnings).toEqual([]);
    });
  });
});

describe("an item apart from its @, or with a species in its note", () => {
  it.each([
    ["Pikachu @\nLight Ball (Pikachu)", { species: "Pikachu", nickname: null, item: "Light Ball (Pikachu)" }],
    ["Pikachu (M)@Light Ball (Pikachu)", { species: "Pikachu", nickname: null, gender: "M", item: "Light Ball (Pikachu)" }],
    ["Pikachu @\n- Light Ball", { species: "Pikachu", item: "Light Ball", moves: ["Protect"] }],
    ["Pikachu@\n1. Never-Melt Ice (Raichu)", { species: "Pikachu", nickname: null, item: "1. Never-Melt Ice (Raichu)" }],
    ["Pikachu @\n- Metronome", { species: "Pikachu", item: null, moves: ["Metronome", "Protect"] }],
    ["S@sh (Pikachu)", { species: "Pikachu", nickname: "S@sh", item: null }],
    ["Mew@Two (Mewtwo)", { species: "Mewtwo", nickname: "Mew@Two", item: null }],
  ])("reads %j", (header, expected) => {
    expect(parseShowdownPaste(`${header}\n- Protect`).pokemon).toEqual([expect.objectContaining(expected)]);
  });
});

describe("a new Pokemon below a field with no value (review 7)", () => {
  const HEADERS = [
    ["Raichu (F)", { species: "Raichu", gender: "F" }],
    ["Raichu (F) @ Sitrus Berry", { species: "Raichu", gender: "F", item: "Sitrus Berry" }],
    ["Ace (Raichu) (F)", { species: "Raichu", nickname: "Ace", gender: "F" }],
    ["Leftovers (Snorlax) @ Sitrus Berry", { species: "Snorlax", nickname: "Leftovers", item: "Sitrus Berry" }],
    ["Leftovers (Snorlax)", { species: "Snorlax", nickname: "Leftovers" }],
    ["Ace\v(Raichu)", { species: "Raichu", nickname: "Ace" }],
  ] as const;
  const OPEN = ["Item:", "Item: Focus", "@", "EVs:", "Nature:", "Ability:"];
  it.each(OPEN.flatMap((open) => HEADERS.map(([header, expected]) => [open, header, expected] as const)))("%j, blank line, %j", (open, header, expected) => {
    const { pokemon } = parseShowdownPaste(`Pikachu\n- Fake Out\n${open}\n\n${header}\nAbility: Static\n- Protect\n\nDitto\n\nMew\n\nAbra\n\nGengar`);
    expect(pokemon).toHaveLength(6);
    expect(pokemon[0].species).toBe("Pikachu");
    expect(pokemon[0].moves.join()).toMatch(/^Fake Out/);
    expect(pokemon[0].moves).not.toContain("Protect");
    expect(pokemon[1]).toMatchObject({ ...expected, moves: ["Protect"] });
  });

  it("keeps a Pokemon that the species list does not know", () => {
    const { pokemon } = parseShowdownPaste("Pikachu\nItem:\n\nRachu (F)\n- Protect");
    expect(pokemon.map((mon) => [mon.species, mon.moves])).toEqual([["Pikachu", []], ["Rachu", ["Protect"]]]);
  });
});

describe("Nickname (Species) headers", () => {
  it.each([
    ["Raichu", null, "Raichu", null],
    ["Ace (Raichu)", "Ace", "Raichu", null],
    ["Ace (Raichu) (F)", "Ace", "Raichu", "F"],
    ["Raichu (M)", null, "Raichu", "M"],
    ["Mr. X  (Urshifu-Rapid-Strike)  ", "Mr. X", "Urshifu-Rapid-Strike", null],
    ["A (B) C (Raichu)", "A (B) C", "Raichu", null],
    ["Ace\t( Raichu )", "Ace", "Raichu", null],
    // Not a nickname: no space before the bracket, no text in it, or nothing before it.
    ["Ace(Raichu)", null, "Ace(Raichu)", null],
    ["Ace ()", null, "Ace ()", null],
    ["(Raichu)", null, "(Raichu)", null],
    // The species runs from the first open bracket after the last closed one.
    ["A (B (Raichu)", "A", "B (Raichu", null],
  ])("reads %j", (name, nickname, species, gender) => {
    const [mon] = parseShowdownPaste(`${name} @ Life Orb\n- Protect`).pokemon;
    expect(mon).toMatchObject({ nickname, species, gender, item: "Life Orb" });
  });
});

describe("team titles", () => {
  it.each([
    ["=== Rain ===", "Rain"],
    ["=== [gen9vgc2026] Rain ===", "Rain"],
    ["=== [gen9vgc2026] Folder/Rain ===  ", "Folder/Rain"],
    ["===Rain===", "Rain"],
    ["=== ===", undefined],
  ])("reads %j", (title, name) => {
    expect(parseShowdownPaste(`${title}\n\nRaichu\n- Protect`).teamName).toBe(name);
  });
});

/**
 * Regression (critic pass 3): the header regex took 20 to 59 seconds on these at
 * 250K. The share API accepted bodies up to 512,000 bytes.
 */
describe("time on hostile headers up to the body cap", () => {
  const SHAPES: Record<string, (size: number) => string> = {
    "open brackets": (n) => "x" + "( ".repeat(n / 2),
    "a long gap": (n) => "a" + " ".repeat(n) + "b",
    "a long gap in a title": (n) => "===" + " ".repeat(n) + "x",
    "a long gap before a gender": (n) => "Ace" + " ".repeat(n) + "(F) x",
  };
  it.each(Object.keys(SHAPES))("stays fast at 64K, 250K and 512K: %s", (name) => {
    for (const size of [64_000, 250_000, 512_000]) {
      const paste = SHAPES[name](size);
      const start = performance.now();
      parseShowdownPaste(paste);
      extractSpecies(paste);
      replacePokemonSpecies(paste, 0, "Mew");
      // About 0.5 s at 512K. Quadratic time is over a minute.
      expect(performance.now() - start).toBeLessThan(5_000);
    }
  }, 30_000);
});
