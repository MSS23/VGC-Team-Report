import { describe, it, expect } from "vitest";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";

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

// Unparsed input used to vanish: a block that resolved to no species was
// dropped together with its warnings, and any line, Tera type or spread chunk
// the parser did not recognise was discarded with no message at all. A player
// then shared a report that was quietly missing a Pokemon, a move or half a
// spread. Parsing stays lenient — these only add warnings.
describe("parseShowdownPaste surfaces unparsed input", () => {
  describe("deliberate ignores never warn", () => {
    it("does not warn about a Level line (VGC is always level 50)", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nLevel: 100\nJolly Nature\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].level).toBe(50);
      expect(result.warnings).toEqual([]);
    });

    it("does not warn about Showdown metadata lines it has no use for", () => {
      const paste = [
        "Garchomp @ Life Orb",
        "Ability: Rough Skin",
        "Level: 50",
        "Happiness: 160",
        "Friendship: 160",
        "Pokeball: Cherish Ball",
        "Gender: F",
        "Gigantamax: No",
        "Dynamax Level: 10",
        "Shiny: Yes",
        "Jolly Nature",
        "- Earthquake",
      ].join("\n");
      expect(parseShowdownPaste(paste).warnings).toEqual([]);
    });

    it("does not warn when there is no EVs line at all (all-zero spread is normal)", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nJolly Nature\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].evs).toEqual({ hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 });
      expect(result.warnings).toEqual([]);
    });

    it("does not warn about a clean 6-Pokemon team", () => {
      expect(parseShowdownPaste(FULL_TEAM_PASTE).warnings).toEqual([]);
    });
  });

  describe("unreadable spread chunks", () => {
    it("warns about an open-team-sheet copy with no space between number and stat", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 252Atk / 252Spe\nJolly Nature\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.warnings.some(w => w.includes("252Atk") && w.includes("EVs"))).toBe(true);
      expect(result.warnings.some(w => w.includes("252Spe"))).toBe(true);
      // Still lenient: the Pokemon is kept.
      expect(result.pokemon).toHaveLength(1);
      expect(result.pokemon[0].species).toBe("Garchomp");
    });

    it("warns about a spelled-out stat name that was dropped from the spread", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 4 HP / 252 Atk / 252 Speed\nJolly Nature\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].evs.spe).toBe(0);
      expect(result.warnings.some(w => w.includes("252 Speed"))).toBe(true);
    });

    it("warns about an unreadable IVs chunk", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nIVs: 0 Atk / zero Spe\nJolly Nature\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].ivs.atk).toBe(0);
      expect(result.warnings.some(w => w.includes("zero Spe") && w.includes("IVs"))).toBe(true);
    });

    it("does not warn about a trailing slash on a spread line", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 4 HP / 252 Atk / 252 Spe /\nJolly Nature\n- Earthquake`;
      expect(parseShowdownPaste(paste).warnings).toEqual([]);
    });
  });

  describe("unreadable lines", () => {
    it("warns about a line it cannot read, naming the line", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nNature: Adamant\nEVs: 4 HP / 252 Atk / 252 Spe\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.warnings.some(w => w.includes("Nature: Adamant"))).toBe(true);
      // The nature really was not read, which is why the warning matters.
      expect(result.pokemon[0].nature).toBe("Serious");
    });

    it("names the Pokemon the unreadable line belongs to", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nsomething else entirely\nJolly Nature\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.warnings.some(w => w.startsWith("Garchomp:"))).toBe(true);
    });

    it("summarizes instead of listing every unreadable line in one block", () => {
      const junk = Array.from({ length: 9 }, (_, i) => `junk line ${i}`).join("\n");
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\n${junk}\nJolly Nature\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      const lineWarnings = result.warnings.filter(w => w.includes("could not read the line"));
      expect(lineWarnings).toHaveLength(3);
      expect(result.warnings.some(w => w.includes("6 more line(s)"))).toBe(true);
    });

    it("truncates a very long line instead of quoting the whole thing back", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\n${"x".repeat(400)}\nJolly Nature\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      const warning = result.warnings.find(w => w.includes("could not read the line"));
      expect(warning).toBeDefined();
      expect(warning!.length).toBeLessThan(160);
    });
  });

  describe("unreadable Tera type", () => {
    it("warns when the Tera type is not a real type instead of silently dropping it", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nTera Type: Banana\nJolly Nature\n- Earthquake`;
      const result = parseShowdownPaste(paste);
      expect(result.pokemon[0].teraType).toBeNull();
      expect(result.warnings.some(w => w.includes("Banana") && w.includes("Tera type"))).toBe(true);
    });

    it("does not warn about an empty Tera Type line", () => {
      const paste = `Garchomp @ Life Orb\nAbility: Rough Skin\nTera Type:\nJolly Nature\n- Earthquake`;
      expect(parseShowdownPaste(paste).warnings).toEqual([]);
    });
  });

  describe("dropped blocks", () => {
    it("reports a block it could not read a species from instead of dropping it silently", () => {
      const paste = `${GARCHOMP_BLOCK}\n\nUnknown @ Leftovers\nAbility: Levitate\n- Protect`;
      const result = parseShowdownPaste(paste);
      // Behaviour is unchanged: the unreadable block is still left out...
      expect(result.pokemon).toHaveLength(1);
      expect(result.pokemon[0].species).toBe("Garchomp");
      // ...but it no longer disappears without a word.
      expect(result.warnings.some(w => w.includes("Could not read a Pokemon"))).toBe(true);
      expect(result.warnings.some(w => w.includes("left out of the report"))).toBe(true);
    });

    it("keeps the dropped block's own warnings instead of discarding them with it", () => {
      const paste = `${GARCHOMP_BLOCK}\n\nUnknown @ Leftovers\n- Protect`;
      const result = parseShowdownPaste(paste);
      expect(result.warnings.some(w => w.includes("No ability specified"))).toBe(true);
    });
  });

  describe("a mostly-good paste still produces a full report", () => {
    it("parses every other Pokemon and field around an unreadable line", () => {
      const broken = `Flutter Mane @ Choice Specs\nAbility: Protosynthesis\nnonsense here\nEVs: 4 HP / 252 SpA / 252 Spe\nTimid Nature\n- Moonblast\n- Shadow Ball`;
      const result = parseShowdownPaste(`${GARCHOMP_BLOCK}\n\n${broken}`);
      expect(result.pokemon).toHaveLength(2);
      expect(result.pokemon[1].species).toBe("Flutter Mane");
      expect(result.pokemon[1].item).toBe("Choice Specs");
      expect(result.pokemon[1].nature).toBe("Timid");
      expect(result.pokemon[1].moves).toEqual(["Moonblast", "Shadow Ball"]);
      expect(result.pokemon[1].evs).toEqual({ hp: 4, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 });
      expect(result.warnings.some(w => w.includes("nonsense here"))).toBe(true);
    });
  });
});
