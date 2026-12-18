/**
 * Regression: a team pasted in Stat Points (e.g. `EVs: 32 HP / 2 Def / 20 SpA`)
 * showed the "Auto-converted from EVs" badge, because SP values were judged by
 * the EV ladder (4, 12, 20, …). The badge is only for spreads that really were
 * EVs and got converted.
 */

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";
import { ReportUnits } from "../ReportUnits";
import { PokemonCard } from "../PokemonCard";

const BADGE = "Auto-converted from EVs";

function renderCard(evLine: string, regulation = "Reg M-C") {
  const paste = `Incineroar @ Sitrus Berry\nAbility: Intimidate\nEVs: ${evLine}\nCareful Nature\n- Fake Out`;
  const [pokemon] = analyzeTeam(parseShowdownPaste(paste)).pokemon;
  return renderToStaticMarkup(
    <PokemonCard pokemon={pokemon} creatorMode={false} isReadOnly regulation={regulation} />,
  );
}

describe("PokemonCard Champions spread warnings", () => {
  it("shows no conversion badge on a team pasted in Stat Points", () => {
    const html = renderCard("32 HP / 2 Def / 20 SpD");
    expect(html).toContain("Stat Points: 54 of 66");
    expect(html).not.toContain(BADGE);
  });

  it("still shows the badge when an off-ladder EV spread was converted", () => {
    const html = renderCard("252 HP / 10 Def / 100 SpD");
    expect(html).toContain(BADGE);
    expect(html).not.toContain("Over budget");
  });

  it("still warns about an over-budget Stat Point spread, without the badge", () => {
    const html = renderCard("32 HP / 32 Atk / 3 Spe");
    expect(html).toContain("Over budget by 1 SP");
    expect(html).not.toContain(BADGE);
  });

  it("never shows the badge outside Champions regulations", () => {
    expect(renderCard("252 HP / 10 Def / 100 SpD", "Reg I")).not.toContain(BADGE);
  });
});

describe("Report EV/SP controls", () => {
  it.each([
    ["Reg M-D", "Stat Points: 65 of 66", "SP"],
    ["Reg J", "Effort Values: 508 of 510", "EV"],
  ])("shows the native investment budget by default in %s", (regulation, budget, unit) => {
    const [pokemon] = analyzeTeam(parseShowdownPaste("Heatran\nEVs: 252 HP / 4 Def / 252 SpA\n- Protect")).pokemon;
    const html = renderToStaticMarkup(
      <ReportUnits>
        <PokemonCard pokemon={pokemon} creatorMode={false} isReadOnly regulation={regulation} />
      </ReportUnits>,
    );
    expect(html).toContain(budget);
    expect(html).toContain(`aria-pressed="true" aria-label="${unit} —`);
    expect(html).toContain("Show Effort Values");
    expect(html).toContain("Show Stat Points");
    expect(pokemon.parsed.evs.hp).toBe(252);
  });
});
