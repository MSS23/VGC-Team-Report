"use client";

import type { TeamAnalysis } from "@/lib/types/analysis";
import type { MatchupPlan } from "@/hooks/useMatchupPlans";
import type { CalcEntry } from "@/hooks/useDamageCalcs";
import type { SpriteConfig } from "@/lib/types/sprites";
import type { ReportTags } from "@/lib/data/tags";
// Re-export the lightweight context so existing imports from this file continue to work.
export { PrintContext, useIsPrintMode } from "@/components/ui/print-context";
import { PrintContext } from "@/components/ui/print-context";
import { TeamOverview } from "@/components/report/TeamOverview";
import { PokemonDetailSlide } from "@/components/report/PokemonDetailSlide";
import { SpeedTierChart } from "@/components/report/SpeedTierChart";
import { MatchupPlanSlide } from "@/components/report/MatchupPlanSlide";
import { MatchupSheet } from "@/components/report/MatchupSheet";
import { PrintableTournamentMode } from "@/components/report/TournamentMode";
import type { StatView } from "@/components/report/ReportUnits";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { detectMegaFromItem, getMegaEntryFromSpecies } from "@/lib/utils/mega-detect";
import { getProgressiveSpriteUrls } from "@/lib/utils/sprite-url";
import { preloadPrintImage } from "@/lib/utils/print-images";
import { ITEM_ICON_SHEET } from "@/lib/data/item-icons";

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */

export type ExportMode = "all-slides" | `tournament-${StatView}`;

export interface PdfExportProps {
  analysis: TeamAnalysis;
  notes: Record<string, string>;
  calcs: Record<string, CalcEntry[]>;
  roles: Record<string, string>;
  speciesKeys: string[];
  teamSummary: string;
  tournamentName?: string;
  placement?: string;
  record?: string;
  rentalCode?: string;
  creatorName?: string;
  mvpIndex?: number | null;
  tags?: ReportTags;
  plans: MatchupPlan[];
  getSpriteConfig?: (key: string) => SpriteConfig;
  exportMode?: ExportMode;
}

/** Load every picture of the all-slides report, so the browser's own print has them. */
export function preloadPrintImages(
  analysis: TeamAnalysis,
  plans: MatchupPlan[],
  genTheme: string,
  isShiny: (index: number) => boolean,
): Promise<unknown> {
  const pictures: Promise<void>[] = [];
  const sprite = (species: string, shiny = false) => pictures.push(preloadPrintImage(getProgressiveSpriteUrls(species, genTheme, shiny).preview));
  analysis.pokemon.forEach(({ parsed: { species, item } }, i) => {
    const mega = getMegaEntryFromSpecies(species) ?? detectMegaFromItem(item, species);
    for (const name of new Set([species, ...(mega ? [mega.baseName, mega.dataKey] : [])])) {
      sprite(name);
      if (isShiny(i)) sprite(name, true);
    }
  });
  const opponents = plans.flatMap((plan) => parseShowdownPaste(plan.opponentPaste).pokemon);
  for (const { species } of opponents) sprite(species);
  if (opponents.length > 0 || analysis.pokemon.some((mon) => mon.parsed.item)) pictures.push(preloadPrintImage([ITEM_ICON_SHEET]));
  return Promise.all(pictures);
}

/* ------------------------------------------------------------------ */
/*  PrintableReport – renders every slide in sequence                  */
/* ------------------------------------------------------------------ */

export function PrintableReport({
  analysis,
  notes,
  calcs,
  roles,
  speciesKeys,
  teamSummary,
  tournamentName,
  placement,
  record,
  rentalCode,
  creatorName,
  mvpIndex,
  tags,
  plans,
  getSpriteConfig,
  exportMode = "all-slides",
}: PdfExportProps) {
  const noop = () => {};

  // Tournament mode export
  if (exportMode !== "all-slides") {
    const statView = exportMode.slice("tournament-".length) as StatView;
    return (
      <PrintContext.Provider value={true}>
        <div className="print-slide">
          <PrintableTournamentMode
            analysis={analysis}
            speciesKeys={speciesKeys}
            getSpriteConfig={getSpriteConfig}
            statView={statView}
            regulation={tags?.regulation}
          />
        </div>
      </PrintContext.Provider>
    );
  }

  return (
    <PrintContext.Provider value={true}>
      {/* Slide 1: Team Overview */}
      <div className="print-slide">
        <TeamOverview
          pokemon={analysis.pokemon}
          creatorMode={false}
          speciesKeys={speciesKeys}
          roles={roles}
          onRoleChange={noop}
          summary={teamSummary}
          onSummaryChange={noop}
          tournamentName={tournamentName}
          placement={placement}
          record={record}
          rentalCode={rentalCode}
          creatorName={creatorName}
          mvpIndex={mvpIndex ?? null}
          tags={tags}
          isReadOnly={true}
          getSpriteConfig={getSpriteConfig}
        />
      </div>

      {/* Slides 2..N: Pokemon details */}
      {analysis.pokemon.map((pokemon, i) => {
        const key = speciesKeys[i];
        return (
          <div className="print-slide" key={`pokemon-${key}`}>
            <PokemonDetailSlide
              pokemon={pokemon}
              note={notes[key] ?? ""}
              onNoteChange={noop}
              calcs={calcs[key] ?? []}
              onAddCalc={noop}
              onRemoveCalc={noop}
              isReadOnly={true}
              isPresentationMode={true}
              shiny={getSpriteConfig?.(key)?.shiny}
              animated={getSpriteConfig?.(key)?.animated}
              speciesKey={key}
              pokemonIndex={i}
              regulation={tags?.regulation}
            />
          </div>
        );
      })}

      {/* Speed Tier Chart */}
      <div className="print-slide print-keep-together">
        <SpeedTierChart
          pokemon={analysis.pokemon}
          speciesKeys={speciesKeys}
          getSpriteConfig={getSpriteConfig}
          isPresentationMode={true}
          regulation={tags?.regulation}
        />
      </div>

      {/* Matchup Plan Slides */}
      {plans.map((plan) => (
        <div className="print-slide" key={`plan-${plan.id}`}>
          <MatchupPlanSlide
            plan={plan}
            yourPokemon={analysis.pokemon}
            isReadOnly={true}
            onGamePlanNotesChange={noop}
            onGamePlanBringChange={noop}
            onReorderGamePlanBring={noop}
            onGamePlanResultChange={noop}
            onAddGamePlan={noop}
            onRemoveGamePlan={noop}
            onRemove={noop}
            regulation={tags?.regulation}
          />
        </div>
      ))}

      {/* Matchup Sheet */}
      {plans.length > 0 && (
        <div className="print-slide print-keep-together">
          <MatchupSheet
            plans={plans}
            yourPokemon={analysis.pokemon}
            isReadOnly={true}
            onReorderPlans={noop}
            onRemovePlan={noop}
            onAddPlan={noop}
          />
        </div>
      )}
    </PrintContext.Provider>
  );
}

