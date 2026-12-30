import { describe, it, expect } from "vitest";
import { analyzeTeam, parseShowdownPaste } from "../analyze-team";
import { detectRegulation } from "../detect-regulation";
import type { AnalyzedPokemon } from "@/lib/types/analysis";

// detectRegulation only reads parsed.species / parsed.item.
const team = (...mons: [string, string?][]) =>
  mons.map(([species, item]) => ({ parsed: { species, item: item ?? null } })) as unknown as AnalyzedPokemon[];

describe("detectRegulation — Champions regs", () => {
  it.each<[string, [string, string?][]]>([
    ["an M-A Mega", [["Kangaskhan", "Kangaskhanite"], ["Incineroar"]]],
    ["an M-B Mega", [["Metagross", "Metagrossite"], ["Incineroar"]]],
    ["an M-C Z Mega stone", [["Garchomp", "Garchompite Z"], ["Rillaboom"]]],
    ["a Mega form", [["Lucario-Mega-Z"]]],
    ["an M-D Mega stone", [["Latias", "Latiasite"], ["Incineroar"]]],
    ["an M-D form", [["Tatsugiri-Droopy", "Tatsugirinite"]]],
    ["a Pokémon outside the roster", [["Kangaskhan", "Kangaskhanite"], ["Tapu Koko"]]],
  ])("tags a new team with %s as the current Reg M-D, not the earliest fitting reg", (_name, mons) => {
    expect(detectRegulation(team(...mons))).toBe("Reg M-D");
  });

  it("still tags non-Champions teams by their own signals", () => {
    expect(detectRegulation(team(["Calyrex-Shadow"], ["Rillaboom"]))).toBe("Reg G");
  });
});

describe("Regulation signals", () => {
  it("recognizes explicit SP without needing a Mega and respects Battle Bond", () => {
    const parsed = parseShowdownPaste("Greninja\nAbility: Battle Bond\nSPs: 32 SpA / 2 Def / 32 Spe\n- Surf");
    expect(parsed.pokemon[0].evs.spa).toBe(32);
    expect(detectRegulation(analyzeTeam(parsed).pokemon)).toBe("Reg M-D");
  });

  it("distinguishes two restricted Pokémon from a ranked Mythical team", () => {
    expect(detectRegulation(team(["Miraidon"], ["Calyrex-Ice"]))).toBe("Reg I");
    expect(detectRegulation(team(["Mew"], ["Miraidon"]))).toBe("Reg J");
  });
});
