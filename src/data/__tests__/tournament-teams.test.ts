import { describe, expect, it } from "vitest";
import { TOURNAMENT_TEAMS, tournamentPaste } from "@/data/tournament-teams";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";
import { detectRegulation } from "@/lib/analysis/detect-regulation";
import { itemIconPosition } from "@/lib/data/item-icons";
import { isMoveSpelling } from "@/lib/data/move-ids";
import { getSpecies } from "@/lib/data/dex-subset";
import { validateChampionsTeam } from "@/lib/validation/champions-legality";

const TEAMS = TOURNAMENT_TEAMS.map((team) => [`${team.player}, ${team.event.name}`, team] as const);

describe("tournament teams", () => {
  it.each(TEAMS)("%s is a legal team of the current regulation, and is detected as one", (_name, team) => {
    const parsed = parseShowdownPaste(tournamentPaste(team));
    expect(parsed.pokemon.map((mon) => mon.species)).toEqual(team.sets.map((set) => set.species));
    expect(validateChampionsTeam(parsed.pokemon).issues.filter((issue) => issue.severity === "error")).toEqual([]);
    expect(detectRegulation(analyzeTeam(parsed).pokemon)).toBe("Reg M-D");
  });

  it.each(TEAMS)("%s has six full sets that the site can draw", (_name, team) => {
    expect(team.sets).toHaveLength(6);
    for (const set of team.sets) {
      expect(getSpecies(set.species)?.types, set.species).toEqual(set.types);
      expect(itemIconPosition(set.item), set.item).not.toBeNull();
      expect(set.moves).toHaveLength(4);
      for (const move of set.moves) expect(isMoveSpelling(move), move).toBe(true);
    }
  });

  it("credits every team with a recorded place and its own source", () => {
    expect(new Set(TOURNAMENT_TEAMS.map((team) => team.teamUrl)).size).toBe(TOURNAMENT_TEAMS.length);
    for (const team of TOURNAMENT_TEAMS) {
      expect(team.player.trim()).not.toBe("");
      expect(team.placement).toBeGreaterThan(0);
      for (const url of [team.teamUrl, team.event.resultsUrl]) expect(url).toMatch(/^https:\/\//);
    }
  });

  it("never invents a stat spread", () => {
    for (const team of TOURNAMENT_TEAMS) expect(tournamentPaste(team)).not.toMatch(/EVs|SP:|IVs/);
  });
});
