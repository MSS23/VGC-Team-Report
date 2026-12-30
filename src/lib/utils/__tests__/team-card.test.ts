import { describe, expect, it } from "vitest";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";
import { Dex } from "@pkmn/dex";
import { lookupPokemon } from "@/lib/data/pokemon";
import { teamCardHeader, teamCardMembers } from "../team-card";

const PASTE = [
  "Raichu @ Raichunite Y\nAbility: Lightning Rod\n- Protect",
  "Palafin @ Mystic Water\nAbility: Zero to Hero\n- Jet Punch",
  "Tauros-Paldea-Blaze @ Life Orb\nAbility: Intimidate\n- Raging Bull",
  "Urshifu-Rapid-Strike\n- Aqua Jet",
].join("\n\n");
const { pokemon } = analyzeTeam(parseShowdownPaste(PASTE));

describe("teamCardMembers", () => {
  it("shows the Mega with its own name, types and sprite, and long names in full", () => {
    const [raichu, , tauros, urshifu] = teamCardMembers({ pokemon, regulation: "Reg M-D" });
    expect(raichu).toEqual({ species: "raichu-mega-y", name: "Mega Raichu Y", types: ["Electric"], ability: "No Guard", item: "Raichunite Y" });
    expect(tauros).toMatchObject({ name: "Tauros Paldea Blaze", types: ["Fighting", "Fire"], ability: "Intimidate", item: "Life Orb" });
    expect(urshifu).toMatchObject({ species: "Urshifu-Rapid-Strike", ability: null, item: null });
  });

  it("follows the form that the report shows", () => {
    const [raichu, palafin] = teamCardMembers({
      pokemon, regulation: "Reg M-D", megaStates: { 0: false }, formChoices: new Map([[pokemon[1], "Palafin-Hero"]]),
    });
    expect(raichu).toMatchObject({ species: "Raichu", name: "Raichu", ability: "Lightning Rod" });
    expect(palafin).toMatchObject({ species: "Palafin-Hero", name: "Palafin Hero", ability: "Zero to Hero" });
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
    expect(members[0]).toMatchObject({ name: "Raichu", ability: "Lightning Rod" });
    expect(JSON.stringify(members)).not.toMatch(/raichunite|mega|no guard/i);
  });

  it("leaves out a pasted ability that only the Mega has when the author hides items", () => {
    // Some tools write the Mega's ability on the base form. It names the stone as clearly as the item line.
    const mons = analyzeTeam(parseShowdownPaste("Raichu @ Raichunite Y\nAbility: No Guard\n- Protect\n\nGroudon @ Red Orb\nAbility: Desolate Land\n- Protect\n\nPelipper @ Damp Rock\nAbility: rain dish\n- Protect")).pokemon;
    expect(teamCardMembers({ pokemon: mons, hideItems: true }).map((mon) => mon.ability)).toEqual([null, null, "rain dish"]);
  });

  it("never shows the ability of the Mega on the base form (review 1: base Raichu with No Guard)", () => {
    const mons = analyzeTeam(parseShowdownPaste("Raichu @ Raichunite Y\nAbility: No Guard\n- Protect\n\nCharizard @ Charizardite Y\nAbility: Drought\n- Protect\n\nCharizard @ Charizardite Y\nAbility: solar power\n- Protect\n\nPikachu @ Light Ball\nAbility: Drought\n- Protect")).pokemon;
    const abilities = (source: object) => teamCardMembers({ pokemon: mons, regulation: "Reg M-D", ...source }).map((mon) => mon.ability);
    expect(abilities({})).toEqual(["No Guard", "Drought", "Drought", "Drought"]);
    // Only a stone explains a foreign ability: without one, the paste is shown as it is.
    expect(abilities({ megaStates: { 0: false, 1: false, 2: false } })).toEqual([null, null, "solar power", "Drought"]);
    expect(abilities({ regulation: "Reg I" })).toEqual([null, null, "solar power", "Drought"]);
    expect(abilities({ hideItems: true })).toEqual([null, null, "solar power", null]);
  });

  it("knows every ability of a base form, so hidden items never hide an honest ability", () => {
    const missing = Dex.species.all().filter((s) => s.num > 0 && s.exists && !s.isMega).flatMap((s) => {
      const ours = lookupPokemon(s.name)?.abilities;
      return ours && !/-Mega/.test(s.name) ? Object.values(s.abilities).filter((a) => a && !ours.includes(a)).map((a) => `${s.name}: ${a}`) : [];
    });
    expect(missing).toEqual([]);
  });

  it("gives the base form of a pasted Mega its own ability", () => {
    const mons = analyzeTeam(parseShowdownPaste("Charizard-Mega-Y @ Charizardite Y\nAbility: Drought\n- Protect")).pokemon;
    expect(teamCardMembers({ pokemon: mons, regulation: "Reg M-D" })[0].ability).toBe("Drought");
    expect(teamCardMembers({ pokemon: mons, regulation: "Reg M-D", megaStates: { 0: false } })[0]).toMatchObject({ name: "Charizard", ability: "Blaze" });
  });
});

describe("teamCardHeader", () => {
  it("lets the event, then the player, stand in for a missing title, and names nothing twice", () => {
    expect(teamCardHeader({ teamName: "Sun", playerName: "Ash", tournamentName: "Cup" })).toEqual({ title: "Sun", credits: "by Ash  \u00b7  Cup" });
    expect(teamCardHeader({ playerName: "Ash", tournamentName: "Cup" })).toEqual({ title: "Cup", credits: "by Ash" });
    expect(teamCardHeader({ playerName: "Ash" })).toEqual({ title: "Ash", credits: "" });
    expect(teamCardHeader({})).toEqual({ title: "VGC team", credits: "" });
  });
});
