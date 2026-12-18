import { describe, it, expect } from "vitest";
import { analyzeTeam, parseShowdownPaste } from "../analyze-team";
import { detectRegulation } from "../detect-regulation";
import type { AnalyzedPokemon } from "@/lib/types/analysis";

// detectRegulation only reads parsed.species / parsed.item.
const team = (...mons: [string, string?][]) =>
  mons.map(([species, item]) => ({ parsed: { species, item: item ?? null } })) as unknown as AnalyzedPokemon[];

describe("detectRegulation — Champions regs", () => {
  it("tags an M-A-only Mega team as Reg M-A", () => {
    expect(detectRegulation(team(["Kangaskhan", "Kangaskhanite"], ["Incineroar"]))).toBe("Reg M-A");
  });

  it("tags an M-B-only Mega as Reg M-B", () => {
    expect(detectRegulation(team(["Metagross", "Metagrossite"], ["Incineroar"]))).toBe("Reg M-B");
  });

  it("tags a Z Mega (stone or form) as Reg M-C", () => {
    expect(detectRegulation(team(["Garchomp", "Garchompite Z"]))).toBe("Reg M-C");
    expect(detectRegulation(team(["Lucario-Mega-Z"]))).toBe("Reg M-C");
    expect(detectRegulation(team(["Salamence", "Salamencite"]))).toBe("Reg M-C");
  });

  it("tags an M-A Mega with a new M-C species as Reg M-C, not an illegal M-A team", () => {
    expect(detectRegulation(team(["Kangaskhan", "Kangaskhanite"], ["Rillaboom"], ["Indeedee-F"]))).toBe("Reg M-C");
  });

  it("tags an M-D Mega (stone or form) as Reg M-D", () => {
    expect(detectRegulation(team(["Latias", "Latiasite"], ["Incineroar"]))).toBe("Reg M-D");
    expect(detectRegulation(team(["Heatran-Mega"]))).toBe("Reg M-D");
    expect(detectRegulation(team(["Tatsugiri-Droopy", "Tatsugirinite"]))).toBe("Reg M-D");
    expect(detectRegulation(team(["Tatsugiri", "Tatsugirinite"]))).toBe("Reg M-D");
  });

  it("tags an earlier Mega with a new M-D species as Reg M-D, and M-C teams stay Reg M-C", () => {
    expect(detectRegulation(team(["Kangaskhan", "Kangaskhanite"], ["Dondozo"], ["Tatsugiri-Stretchy"]))).toBe("Reg M-D");
    expect(detectRegulation(team(["Garchomp", "Garchompite Z"], ["Regieleki"]))).toBe("Reg M-D");
    expect(detectRegulation(team(["Garchomp", "Garchompite Z"], ["Rillaboom"]))).toBe("Reg M-C");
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

  it("does not collapse a later Mega into its earlier base form", () => {
    expect(detectRegulation(team(["Raichu-Mega-X"]))).toBe("Reg M-B");
    expect(detectRegulation(team(["Raichu", "Raichunite X"], ["Incineroar", "Assault Vest"]))).toBe("Reg M-D");
  });

  it("distinguishes two restricted Pokémon from a ranked Mythical team", () => {
    expect(detectRegulation(team(["Miraidon"], ["Calyrex-Ice"]))).toBe("Reg I");
    expect(detectRegulation(team(["Mew"], ["Miraidon"]))).toBe("Reg J");
  });
});
