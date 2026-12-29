"use client";
import { SpreadTotal, useReportSpread } from "../ReportUnits";
import { useTranslation } from "@/lib/i18n";
import { isChampionsFormat } from "@/lib/data/tags";
import { CHAMPIONS_MAX_SP_PER_STAT } from "@/lib/analysis/stat-calculator";
import { StatBars, STATS } from "../StatBars";
import type { PokemonDetailModel } from "./usePokemonDetailModel";

export function StatsPanel({ model, regulation }: { model: PokemonDetailModel; regulation?: string }) {
const { t } = useTranslation();
const { parsed, displayData, relevantStats, displayStats, itemBoost, natureData, statLabels, showMega, baseStatsForComparison } = model;

  const spread = useReportSpread(parsed.evs, isChampionsFormat(regulation), parsed.explicitSp);
    if (!displayData) return null;
    const isChampions = isChampionsFormat(regulation);
    return (
    <div>
      <div className="flex items-center gap-2 sm:gap-3 mb-3 flex-wrap">
        <h3 className="text-base font-semibold text-text-primary">
          {t.stats} {!parsed.natureOmitted && <span className="font-normal text-text-secondary">({parsed.nature})</span>}
        </h3>

        <SpreadTotal spread={spread} className="ml-auto" />
      </div>

      <StatBars
        label={`${model.displaySpecies} stats`}
        bars={STATS.filter((stat) => relevantStats.has(stat)).map((stat) => {
          const itemBoosted = itemBoost?.stat === stat;
          return {
            stat,
            label: statLabels[stat],
            // From displayStats: itemBoost.boostedValue uses the EV formula and goes stale for Champions and Mega forms.
            value: itemBoosted && itemBoost ? Math.floor(displayStats[stat] * itemBoost.multiplier) : displayStats[stat],
            invested: spread.values[stat],
            unit: spread.unit === "SP" ? "SP" : "",
            natureUp: natureData?.plus === stat,
            natureDown: natureData?.minus === stat,
            itemBoosted,
            overLimit: spread.unit === "SP" && spread.values[stat] > CHAMPIONS_MAX_SP_PER_STAT,
            iv: !isChampions && parsed.ivs[stat] !== 31 ? parsed.ivs[stat] : undefined,
          };
        })}
      />

      {/* Compare a form preview against the original form.
          Compare at the same level and investment as the stat bars. */}
      {baseStatsForComparison && (() => {
        const changed = STATS.filter(
          (stat) => displayStats[stat] !== baseStatsForComparison[stat]
        );
        if (changed.length === 0) return null;
        return (
          <div className="mt-3 pt-3 border-t border-border-subtle" aria-label="Form stat changes">
            <p className="text-sm font-semibold text-text-secondary mb-2">
              {showMega ? "Mega stat changes" : `Changes from ${parsed.species}`}
            </p>
            <div className="flex flex-wrap gap-2">
              {changed.map((stat) => {
                const delta = displayStats[stat] - baseStatsForComparison[stat];
                const positive = delta > 0;
                return (
                  <span
                    key={stat}
                    className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-lg presenting:text-sm ${
                      positive
                        ? "bg-emerald-500/10 text-success"
                        : "bg-rose-500/10 text-danger"
                    }`}
                    aria-label={`${statLabels[stat as keyof typeof statLabels]}: ${baseStatsForComparison[stat]} to ${displayStats[stat]}, ${positive ? "+" : ""}${delta}`}
                  >
                    <span className="text-text-tertiary font-semibold text-xs">
                      {statLabels[stat as keyof typeof statLabels]}
                    </span>
                    <span className="font-[family-name:var(--font-mono)] tabular-nums">
                      {baseStatsForComparison[stat]}
                    </span>
                    <span className="text-text-tertiary">{"→"}</span>
                    <span className="font-[family-name:var(--font-mono)] tabular-nums">
                      {displayStats[stat]}
                    </span>
                    <span>({positive ? "+" : ""}{delta})</span>
                  </span>
                );
              })}
            </div>
          </div>
        );
      })()}
    </div>
    );

}
