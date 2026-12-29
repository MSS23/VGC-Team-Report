/**
 * Regression (critic pass 2): the parser fills in "Serious" when a paste has no
 * nature, so a report whose author hid the nature was headed "STATS (Serious)".
 */
import { expect, it } from "vitest";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";
import { redactPasteFields } from "@/lib/sharing/redact-paste";
import { MatchupPlanSlide } from "../MatchupPlanSlide";
import { PokemonCard } from "../PokemonCard";
import { PokemonDetailSlide } from "../PokemonDetailSlide";

const PASTE = "Pikachu @ Light Ball\nAbility: Static\nEVs: 252 Spe\nSerious Nature\n- Protect";
const noop = () => {};

function views(paste: string) {
  const { pokemon } = analyzeTeam(parseShowdownPaste(paste));
  const regulation = "Reg M-D";
  const slide = { pokemon: pokemon[0], speciesKey: "Pikachu", note: "", calcs: [], creatorMode: false, isReadOnly: true, regulation };
  return {
    card: <PokemonCard pokemon={pokemon[0]} creatorMode={false} isReadOnly regulation={regulation} />,
    slide: <PokemonDetailSlide {...(slide as unknown as ComponentProps<typeof PokemonDetailSlide>)} />,
    matchup: (
      <MatchupPlanSlide
        plan={{ id: "1", opponentLabel: "Rain", opponentPaste: paste, gamePlans: [] }}
        yourPokemon={pokemon} isReadOnly regulation={regulation}
        onGamePlanNotesChange={noop} onGamePlanBringChange={noop} onReorderGamePlanBring={noop}
        onGamePlanResultChange={noop} onAddGamePlan={noop} onRemoveGamePlan={noop} onRemove={noop}
      />
    ),
  };
}

it.each(["card", "slide", "matchup"] as const)("the %s names a nature the author shows, and none when it is hidden", (view) => {
  expect(renderToStaticMarkup(views(PASTE)[view])).toContain("(Serious)");
  const hidden = renderToStaticMarkup(views(redactPasteFields(PASTE, ["nature"]))[view]);
  expect(hidden).toContain("Pikachu");
  expect(hidden).not.toContain("Serious");
});
