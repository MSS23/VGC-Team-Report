import { expect, it } from "vitest";
import { CURRENT_CHAMPIONS_REG } from "@/lib/data/tags";
import { validateChampionsTeam } from "@/lib/validation/champions-legality";
import { CALC_BENCHMARKS } from "../calc-benchmarks";
import { attackingMoves, calculateReportDamage } from "../damage-calculator";

it("offers only opponents that are legal in the current Champions regulation", () => {
  expect(validateChampionsTeam(CALC_BENCHMARKS, CURRENT_CHAMPIONS_REG).issues.filter((issue) => issue.severity === "error")).toEqual([]);
});

it.each(CALC_BENCHMARKS.map((mon) => [mon.species, mon] as const))("%s deals damage with every move it lists", (_, mon) => {
  expect(attackingMoves(mon.moves, CURRENT_CHAMPIONS_REG)).toEqual(mon.moves);
  for (const move of mon.moves) expect(() => calculateReportDamage(mon, CALC_BENCHMARKS[0], move, { regulation: CURRENT_CHAMPIONS_REG })).not.toThrow();
});
