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
    // An ordinary held item is not a regulation signal: this team is M-B
    // because Raichu-Mega-X is, and the Assault Vest says nothing either way.
    expect(detectRegulation(team(["Raichu", "Raichunite X"], ["Incineroar", "Assault Vest"]))).toBe("Reg M-B");
  });

  it("distinguishes two restricted Pokémon from a ranked Mythical team", () => {
    // Regression: 9779a2b mapped two restricted to "Reg I". The repo's own
    // docs put the two-restricted allowance on Regulation G
    // (public/llms-full.txt, docs/campaigns/VGC-74-legality-validator.md), so
    // that inverted it. Restricted count never picks between G and I.
    expect(detectRegulation(team(["Miraidon"], ["Calyrex-Ice"]))).toBe("Reg G");
    expect(detectRegulation(team(["Mew"], ["Miraidon"]))).toBe("Reg J");
  });

  it("tags any restricted count as Reg G, not just one", () => {
    expect(detectRegulation(team(["Calyrex-Shadow"], ["Rillaboom"]))).toBe("Reg G");
    expect(detectRegulation(team(["Kyogre"], ["Groudon"], ["Incineroar"]))).toBe("Reg G");
    expect(detectRegulation(team(["Kyogre"], ["Groudon"], ["Rayquaza"]))).toBe("Reg G");
  });

  it("does not let a common held item shift a Champions team to Reg M-D", () => {
    // Regression: MD_ITEMS made `teamFitsDex` refuse M-A/M-B/M-C for any team
    // holding Choice Band, Choice Specs, Assault Vest, Flame Orb, Toxic Orb or
    // Weakness Policy, so a genuine M-A team was relabelled Reg M-D.
    for (const item of ["Choice Band", "Choice Specs", "Assault Vest", "Flame Orb", "Toxic Orb", "Weakness Policy"]) {
      expect(
        detectRegulation(team(["Kangaskhan", "Kangaskhanite"], ["Incineroar", item])),
        `${item} must not push an M-A team to M-D`,
      ).toBe("Reg M-A");
    }
  });
});
