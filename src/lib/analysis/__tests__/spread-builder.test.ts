import { describe, expect, it } from "vitest";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { displayStats, evaluateSpread, initialSpread, suggestSpread, wastedInvestment } from "../spread-builder";
import { replacePokemonSpread } from "@/lib/utils/paste-edit";
const mon = (s: string) => parseShowdownPaste(s).pokemon[0];
const own = mon("Incineroar\nAbility: Blaze\nCareful Nature\n- Flare Blitz");
const opponent = mon("Arcanine\nAbility: Intimidate\n- Extreme Speed");
describe("spread benchmarks", () => {
  it("finds a spread meeting survival and speed targets", () => {
    const benchmark = { opponent, move: "Extreme Speed", survive: true, outspeed: true, speedBoost: 1 };
    const spread = suggestSpread(own, own.evs, benchmark)!;
    expect(spread).not.toBeNull();
    const result = evaluateSpread(own, spread, benchmark);
    expect(result.survives).toBe(true);
    expect(result.outspeeds).toBe(true);
  });
  it("returns no suggestion when the speed benchmark is impossible", () => {
    expect(suggestSpread(own, own.evs, { opponent: mon("Regieleki\nEVs: 252 Spe\nTimid Nature"), move: "", survive: false, outspeed: true, speedBoost: 0 })).toBeNull();
  });
  it("detects EVs that do not improve level 50 stats", () => {
    expect(wastedInvestment(own, { ...own.evs, hp: 8 }).hp).toBe(4);
  });
  it("uses Champions SP directly", () => {
    expect(initialSpread({ ...own, evs: { ...own.evs, hp: 32, atk: 32, spe: 2 } }, "Reg M-B").hp).toBe(32);
  });
  // VGC-292: TeamStats, TournamentMode and MatchupPlanSlide ran the EV formula
  // on Champions teams, so the same report showed a Dragapult at 182 Speed in
  // those three places and 213 on the card and the speed-tier chart.
  it("VGC-292: reads Champions Dragapult Speed as 213, not the EV-formula 182", () => {
    const pult = mon("Dragapult\nAbility: Clear Body\nEVs: 32 SpA / 32 Spe\nTimid Nature\n- Dragon Darts");
    const base = { hp: 88, atk: 120, def: 75, spa: 100, spd: 75, spe: 142 };
    expect(displayStats(pult, base, "Reg M-C").spe).toBe(213);
    expect(displayStats(pult, base, "Reg M-C").spe).not.toBe(182);
    // The same paste read as EVs — the number the three components used to show.
    expect(displayStats(pult, base, "Reg I").spe).toBe(182);
  });
  it("converts an EV-shaped Champions paste to SP before calculating", () => {
    const pult = mon("Dragapult\nAbility: Clear Body\nEVs: 252 SpA / 252 Spe / 4 HP\nTimid Nature\n- Dragon Darts");
    const base = { hp: 88, atk: 120, def: 75, spa: 100, spd: 75, spe: 142 };
    // 252 Spe -> 32 SP, so the Champions reading lands on the same 213.
    expect(displayStats(pult, base, "Reg M-A").spe).toBe(213);
  });
  it("saves one spread without losing the header, notes, nickname or other slots", () => {
    const paste = "=== Team ===\n\nCat (Incineroar) @ Sitrus Berry\nEVs: 252 HP\nCareful Nature\n- Flare Blitz\n\nArcanine\n- Protect";
    const updated = replacePokemonSpread(paste, 0, { ...own.evs, hp: 4 });
    expect(updated).toContain("=== Team ===");
    expect(updated).toContain("Cat (Incineroar) @ Sitrus Berry\nEVs: 4 HP");
    expect(updated).toContain("Arcanine\n- Protect");
  });
  it("edits the Pokemon the parser counts when a part without a name comes first", () => {
    const paste = "- Protect\n\nIncineroar\n\nEVs: 252 HP\n- Flare Blitz\n\nArcanine\n- Protect";
    const updated = parseShowdownPaste(replacePokemonSpread(paste, 1, { ...own.evs, hp: 4 })).pokemon;
    expect(updated.map((p) => [p.species, p.evs.hp])).toEqual([["Incineroar", 252], ["Arcanine", 4]]);
  });
  it("does not overwrite a nickname that looks like a spread", () => {
    const updated = replacePokemonSpread("SP: 1 HP (Pikachu) @ Light Ball\n- Protect", 0, { ...own.evs, hp: 4 });
    expect(updated).toContain("SP: 1 HP (Pikachu) @ Light Ball\n");
    expect(mon(updated)).toMatchObject({ species: "Pikachu", evs: { hp: 4 } });
  });
});
