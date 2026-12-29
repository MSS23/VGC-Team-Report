/**
 * Regression: a team pasted in Stat Points (e.g. `EVs: 32 HP / 2 Def / 20 SpA`)
 * showed the "Auto-converted from EVs" badge, because SP values were judged by
 * the EV ladder (4, 12, 20, …). The badge is only for spreads that really were
 * EVs and got converted.
 */

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";
import { FormPreview } from "../FormPreview";
import { ReportUnits, ReportUnitsBar } from "../ReportUnits";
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
    ["Reg J", "Effort Values: 508 of 508", "EV"],
  ])("shows the native budget in %s, with one toggle for the whole report", (regulation, budget, unit) => {
    const [pokemon] = analyzeTeam(parseShowdownPaste("Heatran\nEVs: 252 HP / 4 Def / 252 SpA\n- Protect")).pokemon;
    const html = renderToStaticMarkup(
      <ReportUnits>
        <ReportUnitsBar champions={unit === "SP"} />
        <PokemonCard pokemon={pokemon} creatorMode={false} isReadOnly regulation={regulation} />
        <PokemonCard pokemon={pokemon} creatorMode={false} isReadOnly regulation={regulation} />
      </ReportUnits>,
    );
    expect(html).toContain(budget);
    expect(html).toContain(`aria-pressed="true" aria-label="${unit} —`);
    expect(html.match(/Show Effort Values/g)).toHaveLength(1);
    expect(html.match(/Show Stat Points/g)).toHaveLength(1);
    expect(pokemon.parsed.evs.hp).toBe(252);
  });
});

describe("Report form previews", () => {
  function render(species: string, item: string, selection?: string, regulation = "Reg M-D") {
    const [pokemon] = analyzeTeam(parseShowdownPaste(`${species} @ ${item}\nEVs: 252 Atk / 252 Spe / 4 Def\n- Protect`)).pokemon;
    const choices = new Map(selection ? [[pokemon, selection] as const] : []);
    const html = renderToStaticMarkup(
      <FormPreview.Provider value={{ choices, select: () => {} }}>
        <PokemonCard pokemon={pokemon} creatorMode={false} isReadOnly regulation={regulation}
          isMega={selection !== "base"} onToggleMega={() => {}} />
      </FormPreview.Provider>,
    );
    expect(pokemon.parsed.species).toBe(species);
    return html;
  }

  it("offers only the equipped Mega and respects base selection in shared reports", () => {
    const mega = render("Charizard", "Charizardite X");
    expect(mega).toContain("Mega Charizard X");
    expect(mega).toContain("Tough Claws");
    expect(mega).not.toContain("Mega Y");
    expect(render("Charizard", "Charizardite X", "base")).not.toContain("Tough Claws");
    expect(render("Charizard", "Leftovers")).not.toContain("Charizard form");
    expect(render("Charizard-Mega-X", "Leftovers")).toContain("Mega Charizard X");
    expect(render("Charizard", "Charizardite X", undefined, "Reg I")).not.toContain("Tough Claws");
  });

  it.each([
    ["Palafin", "Palafin-Hero"], ["Aegislash", "Aegislash-Blade"],
    ["Castform", "Castform-Rainy"], ["Terapagos", "Terapagos-Stellar"],
  ])("previews %s without editing the paste", (species, form) => {
    expect(render(species, "Leftovers", form)).toContain(`${form} stats`);
  });
});
