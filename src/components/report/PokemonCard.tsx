"use client";
import { SpreadUnits, useReportSpread } from "./ReportUnits";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import type { AnalyzedPokemon } from "@/lib/types/analysis";
import { Card } from "@/components/ui/Card";
import { PokemonSprite } from "./PokemonSprite";
import { StatColorNote } from "./StatColorNote";
import { STAT_COLORS } from "./pokemon-detail/StatsPanel";
import { useIsPrintMode } from "@/components/ui/print-context";
import { usePostHog } from "@/components/providers/PostHogProvider";

// Lazy-load the editor — most card renders never need it (read-only views,
// presentation mode, embeds), so we keep the modal + dex-search bundle out
// of the initial paint.
const InlinePokemonEditor = dynamic(
  () => import("./InlinePokemonEditor").then((m) => ({ default: m.InlinePokemonEditor })),
  { ssr: false },
);
import { TypeBadge } from "./TypeBadge";
import { getMoveTypeStyle } from "@/lib/utils/move-type-style";
import { FormSelector } from "./FormPreview";
import { usePokemonDetailModel } from "./pokemon-detail/usePokemonDetailModel";
import { isChampionsFormat } from "@/lib/data/tags";
import { useTranslation } from "@/lib/i18n";
import { translateMove } from "@/lib/utils/translate-move";
import { CHAMPIONS_TOTAL_SP, CHAMPIONS_MAX_SP_PER_STAT, convertToChampionsSp, isSpFormSpread } from "@/lib/analysis/stat-calculator";

interface PokemonCardProps {
  pokemon: AnalyzedPokemon;
  creatorMode: boolean;
  role?: string;
  onRoleChange?: (text: string) => void;
  isReadOnly?: boolean;
  isMvp?: boolean;
  onToggleMvp?: () => void;
  shiny?: boolean;
  animated?: boolean;
  isMega?: boolean;
  onToggleMega?: () => void;
  regulation?: string;
  /** Inline replace — when provided, a small pencil button on the card
   *  opens a search picker to swap the species without re-pasting the team. */
  onReplaceSpecies?: (newSpecies: string) => void;
  /** When true, hints the browser to load this card's sprite with high fetch priority (LCP optimization). */
  priority?: boolean;
}

export function PokemonCard({ pokemon, creatorMode, role, onRoleChange, isReadOnly, isMvp, onToggleMvp, shiny = false, animated = true, isMega, onToggleMega, regulation, onReplaceSpecies, priority = false }: PokemonCardProps) {
  const { t, language } = useTranslation();
  const { parsed, itemBoost, form, displaySpecies, displayTypes, displayAbility, displayStats,
    spriteSpecies, natureData, relevantStats, nonDefaultIvs, statLabels: ivLabels, isRegMA: isChampions,
  } = usePokemonDetailModel({ pokemon, regulation, isMega, onToggleMega });
  const spread = useReportSpread(parsed.evs, isChampionsFormat(regulation), parsed.explicitSp);
  const isPrint = useIsPrintMode();
  const posthog = usePostHog();

  // Inline-edit modal — opened via the pencil button when the card is editable.
  const [editing, setEditing] = useState(false);
  const canReplace = !isReadOnly && !!onReplaceSpecies;

  const spriteSizeSm = creatorMode ? 64 : 44;
  const spriteSizeLg = creatorMode ? 120 : 104;
  const visibleStats = useMemo(
    () => (["hp", "atk", "def", "spa", "spd", "spe"] as const).filter((stat) => relevantStats.has(stat)),
    [relevantStats]
  );

  return (
    <Card className={`p-2.5 sm:p-6 creator:p-7 flex flex-col gap-2 sm:gap-4 creator:gap-5 transition-all duration-200 ${
      isMvp ? "ring-2 ring-amber-400/60 shadow-lg shadow-amber-400/15 border-amber-400/30" : ""
    }`}>
      {/* MVP Banner */}
      {isMvp && (
        <div className="flex items-center gap-1.5 -mb-1">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" className="text-amber-500">
            <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
          </svg>
          <span className="text-xs font-extrabold text-amber-500 uppercase tracking-widest">{t.teamMvp}</span>
        </div>
      )}

      {/* Header: Sprite + Name + Types */}
      <div className="flex items-start gap-1.5 sm:gap-3 creator:gap-4">
        <div className="flex-shrink-0">
          <PokemonSprite
            species={spriteSpecies}
            size={spriteSizeSm}
            className="sm:hidden"
            animated={animated}
            shiny={shiny}
            priority={priority}
          />
          <PokemonSprite
            species={spriteSpecies}
            size={spriteSizeLg}
            className="hidden sm:block"
            animated={animated}
            shiny={shiny}
            priority={priority}
          />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
            <h3 className="text-sm sm:text-lg font-extrabold text-text-primary creator:text-xl truncate leading-tight tracking-tight">
              {displaySpecies}
            </h3>
            {parsed.gender && (
              <span className={`text-sm font-bold ${parsed.gender === "M" ? "text-blue-500" : "text-pink-500"}`}>
                {parsed.gender === "M" ? "\u2642" : "\u2640"}
              </span>
            )}
            {/* Damage calculator deep-link — always visible, hidden in print */}
            {!isPrint && (
              <a
                href="https://nerd-of-now.github.io/NCP-VGC-Damage-Calculator/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => posthog?.capture("calc_opened", { pokemon_name: displaySpecies })}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-text-tertiary/50 hover:text-accent hover:bg-accent-surface/40 transition-all duration-200"
                title="Open damage calculator"
                aria-label={`Open damage calculator for ${displaySpecies}`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
                  <line x1="8" y1="6" x2="16" y2="6" />
                  <line x1="8" y1="10" x2="8" y2="10" strokeWidth="3" strokeLinecap="round" />
                  <line x1="12" y1="10" x2="12" y2="10" strokeWidth="3" strokeLinecap="round" />
                  <line x1="16" y1="10" x2="16" y2="10" strokeWidth="3" strokeLinecap="round" />
                  <line x1="8" y1="14" x2="8" y2="14" strokeWidth="3" strokeLinecap="round" />
                  <line x1="12" y1="14" x2="12" y2="14" strokeWidth="3" strokeLinecap="round" />
                  <line x1="16" y1="14" x2="16" y2="14" strokeWidth="3" strokeLinecap="round" />
                  <line x1="8" y1="18" x2="8" y2="18" strokeWidth="3" strokeLinecap="round" />
                  <line x1="12" y1="18" x2="12" y2="18" strokeWidth="3" strokeLinecap="round" />
                  <line x1="16" y1="18" x2="16" y2="18" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </a>
            )}
            {/* Inline replace — pencil button opens a search picker.
                Same surface as MVP star but to the LEFT of it so it does
                not push the star off the row on narrow cards. */}
            {canReplace && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="ml-auto min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-text-tertiary/50 hover:text-accent hover:bg-accent-surface/40 transition-all duration-200 cursor-pointer"
                title="Replace this Pokemon"
                aria-label={`Replace ${displaySpecies}`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                </svg>
              </button>
            )}
            {/* MVP star */}
            {!isReadOnly && onToggleMvp && (
              <button
                type="button"
                onClick={onToggleMvp}
                className={`${canReplace ? "" : "ml-auto"} min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg transition-all duration-200 ${
                  isMvp
                    ? "text-amber-500 bg-amber-500/10"
                    : "text-text-tertiary/40 hover:text-amber-400 hover:bg-amber-400/5"
                }`}
                title={isMvp ? t.removeMvp : t.setAsMvp}
                aria-label={isMvp ? t.removeMvp : t.setAsMvp}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill={isMvp ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
                  <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
                </svg>
              </button>
            )}
          </div>

          {/* Types */}
          <div className="flex items-center gap-0.5 sm:gap-1 mt-0.5 sm:mt-1.5 flex-wrap">
            {displayTypes.map((type) => (
              <TypeBadge key={type} type={type} />
            ))}
            {parsed.teraType && !isChampions && (
              <span className="flex items-center gap-0.5 ml-0.5 sm:ml-1">
                <span className="text-[10px] sm:text-xs text-text-tertiary font-semibold">{t.tera}:</span>
                <TypeBadge type={parsed.teraType} />
              </span>
            )}
          </div>

          {/* Item + Ability */}
          <div className="flex flex-wrap items-center gap-x-1.5 sm:gap-x-3 gap-y-0.5 mt-0.5 sm:mt-2 text-[10px] sm:text-sm text-text-secondary">
            {parsed.item && (
              <span className="font-bold text-text-primary">@ {parsed.item}</span>
            )}
            {displayAbility && <span className="font-medium">{displayAbility}</span>}
          </div>

          {form && !isPrint && (
            <div className="mt-2"><FormSelector form={form} name={parsed.species} /></div>
          )}

          {/* Non-default IVs */}
          {nonDefaultIvs.length > 0 && (
            <div className="hidden sm:flex flex-wrap items-center gap-1.5 mt-1.5">
              {nonDefaultIvs.map((stat) => (
                <span
                  key={stat}
                  className="text-xs font-[family-name:var(--font-mono)] font-semibold text-text-tertiary bg-surface-alt px-1.5 py-0.5 rounded"
                >
                  {parsed.ivs[stat]} {ivLabels[stat]}
                </span>
              ))}
            </div>
          )}

          {/* Role */}
          {onRoleChange && !isReadOnly ? (
            <input
              type="text"
              value={role ?? ""}
              onChange={(e) => onRoleChange(e.target.value)}
              placeholder={t.rolePlaceholder}
              aria-label="Pokemon role or archetype"
              maxLength={40}
              className="mt-1.5 sm:mt-2.5 max-sm:min-h-11 w-full text-[11px] sm:text-xs font-semibold px-2 sm:px-3 py-1 sm:py-1.5 bg-surface-alt/60 border-2 border-border-subtle rounded-lg text-text-primary placeholder:text-text-tertiary/60 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent/50 transition-all"
            />
          ) : role ? (
            <span className="mt-1 sm:mt-2.5 inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs font-extrabold tracking-widest uppercase text-accent bg-accent-surface/80 border border-accent/20 px-2 py-1 sm:px-3 sm:py-1.5 rounded-md">
              <span className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-accent/60 flex-shrink-0" />
              {role}
            </span>
          ) : null}
        </div>
      </div>

      {/* Moves */}
      <div>
        <h4 className="text-[10px] sm:text-xs font-extrabold uppercase tracking-widest text-text-tertiary mb-0.5 sm:mb-2 creator:mb-2.5">
          {t.moves}
        </h4>
        <div className="grid grid-cols-2 gap-0.5 sm:gap-2 stagger-moves">
          {parsed.moves.map((move) => {
            const typeStyle = getMoveTypeStyle(move);
            return (
              <span
                key={move}
                className={`text-[10px] sm:text-sm creator:text-base leading-tight px-1.5 sm:px-3 py-1.5 sm:py-2 rounded-md sm:rounded-lg border font-semibold text-center transition-colors break-words hyphens-auto ${
                  typeStyle ? "shadow-sm" : "text-text-primary bg-surface-alt/60 border-transparent"
                }`}
                style={typeStyle ?? undefined}
              >
                {translateMove(move, language)}
              </span>
            );
          })}
        </div>
      </div>

      {/* Stats — render whenever the user has entered EVs/IVs, even if the
          species isn't in our dex (e.g. a newly-released Mega that hasn't
          shipped to mega-pokemon.ts yet). Without this fallback the entire
          spread + EV column disappeared for any unknown species. */}
      {(() => {
        const isChampions = isChampionsFormat(regulation);
        const totalEvs = Object.values(parsed.evs).reduce((a, b) => a + b, 0);
        const spSpread = convertToChampionsSp(parsed.evs, parsed.explicitSp);
        const totalSp = (["hp", "atk", "def", "spa", "spd", "spe"] as const).reduce((sum, s) => sum + spSpread[s], 0);
        const isValidChampionsEv = (ev: number) => ev === 0 || (ev >= 4 && (ev - 4) % 8 === 0);
        // A spread already in Stat Points was not converted, so the EV ladder does not apply.
        const hasWastedEvs = isChampions && !parsed.explicitSp && !isSpFormSpread(parsed.evs) && (["hp", "atk", "def", "spa", "spd", "spe"] as const).some((s) => !isValidChampionsEv(parsed.evs[s]) && parsed.evs[s] > 0);
        const overSp = isChampions && totalSp > CHAMPIONS_TOTAL_SP;

        return (
        <div>
          <div className="flex items-center gap-1.5 sm:gap-2 mb-1 sm:mb-2 creator:mb-2.5 flex-wrap">
            <h4 className="text-[10px] sm:text-xs font-extrabold uppercase tracking-widest text-text-tertiary">
              {t.stats} {!parsed.natureOmitted && <span className="normal-case tracking-normal font-medium text-text-tertiary/70 hidden sm:inline">({parsed.nature})</span>}
            </h4>

            <SpreadUnits spread={spread} />
          </div>

          {/* Critical warnings only: over budget or auto-converted */}
          {isChampions && spread.unit === "SP" && totalEvs > 0 && (overSp || (hasWastedEvs && !overSp)) && (
            <div className="flex flex-wrap gap-1.5 mb-1.5 sm:mb-2">
              {overSp && (
                <span className="text-[10px] font-bold text-danger bg-danger/10 px-1.5 py-0.5 rounded">
                  Over budget by {totalSp - CHAMPIONS_TOTAL_SP} SP
                </span>
              )}
              {hasWastedEvs && !overSp && (
                <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded">
                  Auto-converted from EVs
                </span>
              )}
            </div>
          )}

          <div className="space-y-1 sm:space-y-1.5 stagger-stats" role="list" aria-label={`${displaySpecies} stats`}>
            {visibleStats.map((stat) => {
              const value = displayStats[stat];

              const sp = spSpread[stat];
              const isBoosted = itemBoost?.stat === stat;
              // Recompute from displayStats so Champions SP recalcs and
              // Mega form swaps feed the multiplier the correct base.
              const displayValue = isBoosted && itemBoost
                ? Math.floor(value * itemBoost.multiplier)
                : value;
              const maxStat = stat === "hp" ? 300 : 250;
              const percentage = Math.min((displayValue / maxStat) * 100, 100);
              const labels = { hp: t.statHp, atk: t.statAtk, def: t.statDef, spa: t.statSpa, spd: t.statSpd, spe: t.statSpe };
              const isOverMax = isChampions && sp > CHAMPIONS_MAX_SP_PER_STAT;
              const showSp = spread.unit === "SP";
              const investLabel = spread.values[stat];
              const investUnit = showSp ? "SP" : "";

              const natureUp = natureData?.plus === stat;
              const natureDown = natureData?.minus === stat;
              // Any modifier that moves this stat off its baseline value.
              const hasBuff = natureUp || isBoosted;
              const hasNerf = natureDown;

              return (
                <div key={stat} className="flex items-center gap-1 sm:gap-2" role="listitem" aria-label={`${labels[stat]}: ${displayValue}${natureUp ? ", boosted by nature" : ""}${natureDown ? ", reduced by nature" : ""}${isBoosted ? ", boosted by item" : ""}${investLabel > 0 ? `, ${investLabel} ${showSp ? "SP" : "EVs"}` : ""}`}>
                  <span className="text-[10px] sm:text-xs font-bold w-9 sm:w-11 text-right uppercase text-text-tertiary flex items-center justify-end gap-0.5 flex-shrink-0">
                    {natureUp && <span className="text-[10px] sm:text-[12px] text-emerald-500 dark:text-emerald-400 leading-none" aria-label="boosted by nature">{"\u25B2"}</span>}
                    {natureDown && <span className="text-[10px] sm:text-[12px] text-rose-500 dark:text-rose-400 leading-none" aria-label="reduced by nature">{"\u25BC"}</span>}
                    {labels[stat]}
                  </span>
                  <div className="flex-1 h-2 sm:h-2.5 bg-surface-alt rounded-full overflow-hidden creator:h-3" role="progressbar" aria-valuenow={displayValue} aria-valuemin={0} aria-valuemax={maxStat} aria-label={`${labels[stat]} stat bar${isBoosted ? " (item boosted)" : ""}`}>
                    <div
                      className={`h-full rounded-full animate-bar-fill ${isBoosted ? "bar-boosted" : ""}`}
                      style={{
                        width: `${percentage}%`,
                        backgroundColor: isBoosted ? "#f59e0b" : STAT_COLORS[stat],
                      }}
                    />
                  </div>
                  {/* Number value — color coded for nature/item modifiers.
                      The up/down arrows live exclusively on the left next
                      to the stat label so each affected stat shows exactly
                      one arrow (not two). */}
                  <span className={`text-[11px] sm:text-sm font-[family-name:var(--font-mono)] font-bold w-7 sm:w-8 text-right tabular-nums ${
                    isBoosted ? "text-amber-500" : hasBuff ? "text-emerald-600 dark:text-emerald-400" : hasNerf ? "text-rose-600 dark:text-rose-400" : "text-text-secondary"
                  }`}>
                    {displayValue}
                  </span>
                  {investLabel > 0 ? (
                    <span className={`text-[10px] sm:text-xs font-bold w-9 sm:w-12 text-right tabular-nums flex-shrink-0 ${isOverMax && showSp ? "text-amber-500" : "text-accent"}`}>
                      +{investLabel}{investUnit && <span className="text-[8px] sm:text-[10px] ml-px">{investUnit}</span>}
                    </span>
                  ) : (
                    <span className="w-9 sm:w-12 flex-shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
          {/* Clarify that bar colors are a fixed per-stat palette (which stat),
              not a percentile/quality ranking — a common point of confusion.
              Dismissible; hides everywhere once the user gets it. */}
          <StatColorNote />
        </div>
        );
      })()}
      {editing && onReplaceSpecies && (
        <InlinePokemonEditor
          currentSpecies={displaySpecies}
          onReplace={(next) => { onReplaceSpecies(next); setEditing(false); }}
          onClose={() => setEditing(false)}
        />
      )}
    </Card>
  );
}
