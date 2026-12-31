import { describe, expect, it } from "vitest";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { TOURNAMENT_TEAMS, tournamentPaste } from "@/data/tournament-teams";
import { attackingMoves, calculateReportDamage, createCalcPokemon, withMegaForm } from "../damage-calculator";
import { calculateAllChampionsStats, convertToChampionsSp } from "../stat-calculator";
import { lookupPokemon } from "@/lib/data/pokemon";

const attacker = parseShowdownPaste("Incineroar @ Safety Goggles\nAbility: Intimidate\nEVs: 252 HP / 252 Atk / 4 SpD\nAdamant Nature\n- Flare Blitz").pokemon[0];
const defender = parseShowdownPaste("Rillaboom @ Assault Vest\nAbility: Grassy Surge\nEVs: 252 HP / 252 Atk / 4 SpD\nAdamant Nature\nTera Type: Fire\n- Wood Hammer").pokemon[0];

describe("report damage calculator", () => {
  it("uses the pasted spread at level 50 and does not mutate the report", () => {
    const before = JSON.stringify([attacker, defender]);
    const result = calculateReportDamage(attacker, defender, "Flare Blitz");
    expect(result.hp).toBe(207);
    expect(result.min).toBeGreaterThan(0);
    expect(result.max).toBeGreaterThanOrEqual(result.min);
    expect(result.description).toContain("Flare Blitz");
    expect(JSON.stringify([attacker, defender])).toBe(before);
  });
  it("uses the defender's activated Tera type", () => {
    const normal = calculateReportDamage(attacker, defender, "Flare Blitz");
    const tera = calculateReportDamage(attacker, defender, "Flare Blitz", { defenderTera: true });
    expect(tera.max).toBeLessThan(normal.min);
  });
  it("preserves Champions SP stats in the calculator's native Champions engine", () => {
    const parsed = { ...attacker, item: null, evs: { hp: 32, atk: 32, def: 0, spa: 0, spd: 2, spe: 0 } };
    const calc = createCalcPokemon(parsed, "Reg M-B", true);
    expect(calc.rawStats).toEqual(calculateAllChampionsStats(lookupPokemon(parsed.species)!.baseStats, convertToChampionsSp(parsed.evs), parsed.nature));
    expect(calc.teraType).toBeUndefined();
    expect(calc.level).toBe(50);
  });
  it("reports ability immunities as zero damage", () => {
    const ghost = parseShowdownPaste("Gengar\nAbility: Cursed Body\n- Shadow Ball").pokemon[0];
    expect(calculateReportDamage(attacker, ghost, "Fake Out").max).toBe(0);
  });
  it("rejects unsupported species and status moves instead of displaying invented damage", () => {
    expect(() => calculateReportDamage({ ...attacker, species: "MissingNo" }, defender, "Flare Blitz")).toThrow("not supported");
    expect(() => calculateReportDamage(attacker, defender, "Protect")).toThrow("does not deal direct damage");
  });
});

const REG = "Reg M-D";
/** A set with its spread in SP, as the Mega that its stone makes. */
const set = (paste: string) => withMegaForm(parseShowdownPaste(paste).pokemon[0], REG);
const TEAM = {
  salamence: set("Salamence @ Salamencite\nAbility: Intimidate\nSP: 7 HP / 17 SpA / 10 SpD / 32 Spe\nTimid Nature\n- Draco Meteor\n- Hyper Voice\n- Tailwind\n- Protect"),
  heatran: set("Heatran @ Shuca Berry\nAbility: Flash Fire\nSP: 31 HP / 20 Def / 9 SpD / 6 Spe\nModest Nature\n- Magma Storm\n- Earth Power\n- Substitute\n- Protect"),
  rillaboom: set("Rillaboom @ Assault Vest\nAbility: Grassy Surge\nSP: 32 HP / 15 Atk / 6 SpD / 13 Spe\nAdamant Nature\n- Fake Out\n- Grassy Glide\n- Wood Hammer\n- High Horsepower"),
  sneasler: set("Sneasler @ White Herb\nAbility: Unburden\nSP: 28 HP / 10 Atk / 11 SpD / 17 Spe\nAdamant Nature\n- Dire Claw\n- Close Combat\n- Fake Out\n- Protect"),
  basculegion: set("Basculegion @ Choice Scarf\nAbility: Adaptability\nSP: 20 Atk / 14 Def / 32 Spe\nJolly Nature\n- Wave Crash\n- Aqua Jet\n- Last Respects\n- Flip Turn"),
  kingambit: set("Kingambit @ Life Orb\nAbility: Defiant\nSP: 32 HP / 32 Atk / 1 Def / 1 Spe\nAdamant Nature\n- Kowtow Cleave\n- Sucker Punch\n- Swords Dance\n- Protect"),
};
const OPPONENTS = {
  latios: set("Latios @ Choice Specs\nAbility: Levitate\nSP: 2 HP / 32 SpA / 32 Spe\nTimid Nature\n- Thunderbolt\n- Ice Beam"),
  dondozo: set("Dondozo @ Leftovers\nAbility: Unaware\nSP: 32 HP / 32 Atk / 2 Def\nAdamant Nature\n- Wave Crash"),
  regieleki: set("Regieleki @ Life Orb\nAbility: Transistor\nSP: 2 HP / 32 SpA / 32 Spe\nTimid Nature\n- Thunderbolt"),
  tatsugiri: set("Tatsugiri @ Life Orb\nAbility: Commander\nSP: 2 HP / 32 SpA / 32 Spe\nModest Nature\n- Draco Meteor"),
  megaHeatran: set("Heatran @ Heatranite\nAbility: Flash Fire\nSP: 20 HP / 14 Def / 32 SpA\nModest Nature\n- Earth Power"),
  garchomp: set("Garchomp @ Choice Band\nAbility: Rough Skin\nSP: 2 HP / 32 Atk / 32 Spe\nJolly Nature\n- Earthquake"),
};

describe("Reg M-D", () => {
  // From a second, independent damage engine, not from the one under test. Transistor is worked out by hand from the
  // damage formula: that engine still uses the 1.5 of Generation VIII, and the boost is 5325/4096 since Generation IX.
  it.each([
    ["Choice Specs", OPPONENTS.latios, "Thunderbolt", TEAM.kingambit, 88, 104, 207],
    ["Assault Vest", OPPONENTS.latios, "Ice Beam", TEAM.rillaboom, 130, 154, 207],
    ["a set of the team", TEAM.heatran, "Magma Storm", TEAM.rillaboom, 132, 156, 207],
    ["Choice Band into Shuca Berry", OPPONENTS.garchomp, "Earthquake", TEAM.heatran, 158, 188, 197],
    ["Transistor and Life Orb", OPPONENTS.regieleki, "Thunderbolt", OPPONENTS.dondozo, 307, 367, 257],
    ["Mega Heatran", OPPONENTS.megaHeatran, "Earth Power", TEAM.kingambit, 160, 190, 207],
    ["into Mega Salamence", OPPONENTS.tatsugiri, "Draco Meteor", TEAM.salamence, 304, 359, 177],
  ])("matches the reference damage: %s", (_, from, move, to, min, max, hp) => {
    expect(calculateReportDamage(from, to, move, { regulation: REG })).toMatchObject({ min, max, hp });
  });

  it("calculates every attack between the team and common opponents, both ways", () => {
    const others = Object.values(OPPONENTS);
    for (const [from, to] of Object.values(TEAM).flatMap((mon) => others.flatMap((other) => [[mon, other], [other, mon]]))) {
      const moves = attackingMoves(from.moves, REG);
      expect(moves.length).toBeGreaterThan(0);
      for (const move of moves) {
        const result = calculateReportDamage(from, to, move, { regulation: REG });
        expect(Number.isFinite(result.max) && result.max >= result.min, `${from.species} ${move} ${to.species}`).toBe(true);
      }
    }
  });

  it("supports every set of the recorded tournament teams", () => {
    for (const mon of TOURNAMENT_TEAMS.flatMap((team) => parseShowdownPaste(tournamentPaste(team)).pokemon).map((mon) => withMegaForm(mon, REG))) {
      // Super Fang takes half of the HP that is left. The engine does not model it, and says so (below).
      for (const move of attackingMoves(mon.moves, REG).filter((name) => name !== "Super Fang")) expect(() => calculateReportDamage(mon, TEAM.kingambit, move, { regulation: REG }), `${mon.species}: ${move}`).not.toThrow();
    }
  });

  it.each([
    ["Choice Band", 1.5, "garchomp", "Earthquake"],
    ["Choice Specs", 1.5, "latios", "Thunderbolt"],
    ["Life Orb", 1.3, "latios", "Thunderbolt"],
  ] as const)("applies %s to the damage", (item, factor, attacker, move) => {
    const max = (held: string | null) => calculateReportDamage({ ...OPPONENTS[attacker], item: held }, TEAM.kingambit, move, { regulation: REG }).max;
    expect(max(item) / max(null)).toBeCloseTo(factor, 1);
  });

  it("applies Assault Vest to special damage only", () => {
    const max = (item: string | null, from: typeof TEAM.heatran, move: string) => calculateReportDamage(from, { ...TEAM.rillaboom, item }, move, { regulation: REG }).max;
    expect(max("Assault Vest", OPPONENTS.latios, "Ice Beam") / max(null, OPPONENTS.latios, "Ice Beam")).toBeCloseTo(1 / 1.5, 1);
    expect(max("Assault Vest", OPPONENTS.garchomp, "Earthquake")).toBe(max(null, OPPONENTS.garchomp, "Earthquake"));
  });

  it.each(["Weakness Policy", "Flame Orb"])("knows %s, which changes nothing before the first hit", (item) => {
    const max = (held: string | null) => calculateReportDamage({ ...TEAM.kingambit, item: held }, { ...TEAM.sneasler, item: held }, "Kowtow Cleave", { regulation: REG }).max;
    expect(max(item)).toBe(max(null));
  });

  it("names the unit of a Champions spread, and only there", () => {
    expect(calculateReportDamage(OPPONENTS.latios, TEAM.kingambit, "Thunderbolt", { regulation: REG }).description).toMatch(/^32 SP SpA Choice Specs Latios Thunderbolt vs\. 32 SP HP \/ 0 SP SpD Kingambit: 88-104/);
    expect(calculateReportDamage(attacker, defender, "Flare Blitz").description).not.toContain(" SP ");
  });

  it("offers no status move, and turns only a Champions stone holder into its Mega", () => {
    expect(attackingMoves(TEAM.kingambit.moves, REG)).toEqual(["Kowtow Cleave", "Sucker Punch"]);
    expect(TEAM.salamence).toMatchObject({ species: "salamence-mega", ability: "Aerilate" });
    expect(TEAM.heatran.species).toBe("Heatran");
    expect(withMegaForm({ ...TEAM.heatran, item: "Heatranite" }, "Reg I").species).toBe("Heatran");
  });

  it("reads names in any case as the engine's own names", () => {
    const latios = set("Latios @ choice specs\nAbility: levitate\nSP: 2 HP / 32 SpA / 32 Spe\nTimid Nature\n- thunderbolt");
    expect(calculateReportDamage(latios, TEAM.kingambit, "thunderbolt", { regulation: REG })).toMatchObject({ min: 88, max: 104 });
    expect(calculateReportDamage(TEAM.heatran, latios, "Earth Power", { regulation: REG }).max).toBe(0);
    const vest = { ...TEAM.rillaboom, item: "ASSAULT VEST" };
    expect(calculateReportDamage(OPPONENTS.latios, vest, "Ice Beam", { regulation: REG })).toMatchObject({ min: 130, max: 154 });
  });

  // By hand from the damage formula. Atk 212, halved to 106; SpA 132. Kingambit: 141 Def, 105 SpD.
  it.each(["Ability: Slow Start\n", "Ability: slow start\n", ""])("halves the Attack of Regigigas, not its Sp. Atk (%j)", (ability) => {
    const regigigas = set(`Regigigas\n${ability}SP: 2 HP / 32 Atk / 32 SpA\nHardy Nature\n- Body Slam\n- Thunderbolt`);
    const damage = (move: string, regulation: string) => {
      const { min, max } = calculateReportDamage(regigigas, TEAM.kingambit, move, { regulation });
      return [min, max];
    };
    expect(damage("Body Slam", REG)).toEqual([18, 22]);
    expect(damage("Thunderbolt", REG)).toEqual([43, 51]);
  });

  it.each(["Fissure", "Sheer Cold", "Counter", "Mirror Coat", "Metal Burst", "Super Fang", "Metal Claw"])("shows no result for %s, which the engine does not model", (move) => {
    expect(() => calculateReportDamage(OPPONENTS.dondozo, TEAM.kingambit, move, { regulation: REG })).toThrow(/cannot work out|not supported/);
  });

  it("keeps fixed damage and real immunities", () => {
    expect(calculateReportDamage(OPPONENTS.latios, TEAM.kingambit, "Night Shade", { regulation: REG })).toMatchObject({ min: 50, max: 50 });
    for (const [from, to, move] of [[OPPONENTS.garchomp, OPPONENTS.latios, "Earthquake"], [OPPONENTS.latios, TEAM.kingambit, "Psychic"], [TEAM.kingambit, TEAM.basculegion, "Seismic Toss"]] as const) {
      expect(calculateReportDamage(from, to, move, { regulation: REG }).description).toContain("immune");
    }
  });

  it("offers no status move that the engine lists without a category", () => {
    expect(attackingMoves(["Tailwind", "Trick Room", "Nasty Plot", ...TEAM.salamence.moves], REG)).toEqual(["Draco Meteor", "Hyper Voice"]);
  });
});
