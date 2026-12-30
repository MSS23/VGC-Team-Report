import { describe, expect, it } from "vitest";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";
import { teamCardMembers } from "../team-card";

const PASTE = [
  "Raichu @ Raichunite Y\n- Protect",
  "Palafin @ Mystic Water\n- Jet Punch",
  "Tauros-Paldea-Blaze @ Life Orb\n- Raging Bull",
  "Urshifu-Rapid-Strike\n- Aqua Jet",
].join("\n\n");
const { pokemon } = analyzeTeam(parseShowdownPaste(PASTE));

describe("teamCardMembers", () => {
  it("shows the Mega with its own name, types and sprite, and long names in full", () => {
    const [raichu, , tauros, urshifu] = teamCardMembers({ pokemon, regulation: "Reg M-D" });
    expect(raichu).toEqual({ species: "raichu-mega-y", name: "Mega Raichu Y", types: ["Electric"], item: "Raichunite Y" });
    expect(tauros).toMatchObject({ name: "Tauros Paldea Blaze", types: ["Fighting", "Fire"], item: "Life Orb" });
    expect(urshifu).toMatchObject({ species: "Urshifu-Rapid-Strike", item: null });
  });

  it("follows the form that the report shows", () => {
    const [raichu, palafin] = teamCardMembers({
      pokemon, regulation: "Reg M-D", megaStates: { 0: false }, formChoices: new Map([[pokemon[1], "Palafin-Hero"]]),
    });
    expect(raichu).toMatchObject({ species: "Raichu", name: "Raichu" });
    expect(palafin).toMatchObject({ species: "Palafin-Hero", name: "Palafin Hero" });
  });

  it("shows no Mega outside Champions, as on the report card", () => {
    expect(teamCardMembers({ pokemon, regulation: "Reg I" })[0].name).toBe("Raichu");
  });

  it("keeps a pasted Mega without its stone, whatever the switch says", () => {
    const pasted = analyzeTeam(parseShowdownPaste("Charizard-Mega-Y @ Leftovers\n- Protect")).pokemon;
    expect(teamCardMembers({ pokemon: pasted, regulation: "Reg M-D", megaStates: { 0: false } })[0].name).toBe("Mega Charizard Y");
  });

  it("gives away neither the item nor the Mega that needs it when the author hides items", () => {
    const members = teamCardMembers({ pokemon, regulation: "Reg M-D", megaStates: { 0: true }, hideItems: true });
    expect(members.map((mon) => mon.item)).toEqual([null, null, null, null]);
    expect(members[0].name).toBe("Raichu");
    expect(JSON.stringify(members)).not.toMatch(/raichunite|mega/i);
  });
});
