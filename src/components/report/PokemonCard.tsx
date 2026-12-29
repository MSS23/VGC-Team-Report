"use client";
import { SpreadTotal, useReportSpread } from "./ReportUnits";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import type { AnalyzedPokemon } from "@/lib/types/analysis";
import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/utils/cn";
import { PokemonSprite } from "./PokemonSprite";
import { StatBars, STATS } from "./StatBars";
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

const ICON_BUTTON = "inline-flex min-h-11 min-w-11 flex-shrink-0 cursor-pointer items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface-alt hover:text-text-primary";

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

  const spriteSizeLg = creatorMode ? 120 : 104;
  const visibleStats = useMemo(() => STATS.filter((stat) => relevantStats.has(stat)), [relevantStats]);

  return (
    <Card className={cn("pokemon-card flex h-full flex-col gap-4 print:gap-3 print:p-4", isMvp && "border-amber-400 ring-1 ring-amber-400")}>
      {isMvp && (
        <p className="flex items-center gap-1 -mb-2 text-xs font-semibold text-warning">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
          </svg>
          {t.teamMvp}
        </p>
      )}

      {/* Sprite and full name first. The name wraps between words and is never cut. */}
      <div className="flex items-start gap-3 sm:gap-4">
        <div className="flex-shrink-0">
          <PokemonSprite
            species={spriteSpecies}
            size={64}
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
          <h3 data-species-name className="text-lg sm:text-xl font-semibold text-text-primary tracking-tight text-balance">
            {displaySpecies}
            {parsed.gender && (
              <span className={`ml-1 text-sm ${parsed.gender === "M" ? "text-blue-700 dark:text-blue-300" : "text-pink-700 dark:text-pink-300"}`}>
                {parsed.gender === "M" ? "\u2642" : "\u2640"}
              </span>
            )}
          </h3>

          {/* Types */}
          <div className="flex items-center gap-1 mt-2 flex-wrap">
            {displayTypes.map((type) => (
              <TypeBadge key={type} type={type} />
            ))}
            {parsed.teraType && !isChampions && (
              <span className="flex items-center gap-1 ml-1">
                <span className="text-xs text-text-tertiary font-semibold">{t.tera}:</span>
                <TypeBadge type={parsed.teraType} />
              </span>
            )}
          </div>

          {/* Item + Ability */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-base print:text-sm text-text-secondary">
            {parsed.item && (
              <span className="font-semibold text-text-primary">@ {parsed.item}</span>
            )}
            {displayAbility && <span>{displayAbility}</span>}
          </div>

          {form && !isPrint && (
            <div className="mt-2"><FormSelector form={form} name={parsed.species} /></div>
          )}

          {/* Non-default IVs */}
          {nonDefaultIvs.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mt-2">
              {nonDefaultIvs.map((stat) => (
                <span
                  key={stat}
                  className="text-xs font-[family-name:var(--font-mono)] font-semibold text-text-tertiary bg-surface-alt px-2 py-1 rounded-lg"
                >
                  {parsed.ivs[stat]} {ivLabels[stat]}
                </span>
              ))}
            </div>
          )}

          {isReadOnly && role && (
            <span className="mt-2 inline-block rounded-lg bg-accent-surface px-2 py-1 text-sm font-semibold text-accent">{role}</span>
          )}
        </div>
      </div>

      {!isReadOnly && (onRoleChange || canReplace || onToggleMvp) && (
        <div className="flex items-center gap-1">
          {onRoleChange && (
            <input
              type="text"
              value={role ?? ""}
              onChange={(e) => onRoleChange(e.target.value)}
              placeholder={t.rolePlaceholder}
              aria-label="Pokemon role or archetype"
              maxLength={40}
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
            />
          )}
          {canReplace && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className={ICON_BUTTON}
              title="Replace this Pokemon"
              aria-label={`Replace ${displaySpecies}`}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
              </svg>
            </button>
          )}
          {onToggleMvp && (
            <button
              type="button"
              onClick={onToggleMvp}
              className={cn(ICON_BUTTON, isMvp && "text-warning bg-amber-500/10")}
              title={isMvp ? t.removeMvp : t.setAsMvp}
              aria-label={isMvp ? t.removeMvp : t.setAsMvp}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill={isMvp ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
                <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
              </svg>
            </button>
          )}
        </div>
      )}

      <div>
        <h4 className="mb-2 text-base print:text-sm font-semibold text-text-primary">
          {t.moves}
        </h4>
        <div className="grid grid-cols-2 gap-2 stagger-moves">
          {parsed.moves.map((move) => {
            const typeStyle = getMoveTypeStyle(move);
            return (
              <span
                key={move}
                className={cn(
                  "flex items-center justify-center rounded-lg border px-2 py-2 text-center text-base print:text-sm font-semibold",
                  !typeStyle && "border-border bg-surface-alt text-text-primary",
                )}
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
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h4 className="text-base print:text-sm font-semibold text-text-primary">
              {t.stats} {!parsed.natureOmitted && <span className="font-normal text-text-secondary">({parsed.nature})</span>}
            </h4>
            <SpreadTotal spread={spread} className="ml-auto" />
            {/* Damage calculator deep-link: always visible, hidden in print */}
            {!isPrint && (
              <a
                href="https://nerd-of-now.github.io/NCP-VGC-Damage-Calculator/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => posthog?.capture("calc_opened", { pokemon_name: displaySpecies })}
                className={cn(ICON_BUTTON, "-my-3 -mr-3")}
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
          </div>

          {/* Critical warnings only: over budget or auto-converted */}
          {isChampions && spread.unit === "SP" && totalEvs > 0 && (overSp || (hasWastedEvs && !overSp)) && (
            <div className="flex flex-wrap gap-2 mb-2">
              {overSp && (
                <span className="text-xs font-bold text-danger bg-danger/10 px-2 py-1 rounded-lg">
                  Over budget by {totalSp - CHAMPIONS_TOTAL_SP} SP
                </span>
              )}
              {hasWastedEvs && !overSp && (
                <span className="text-xs font-bold text-warning bg-amber-500/10 px-2 py-1 rounded-lg">
                  Auto-converted from EVs
                </span>
              )}
            </div>
          )}

          <StatBars
            label={`${displaySpecies} stats`}
            bars={visibleStats.map((stat) => {
              const itemBoosted = itemBoost?.stat === stat;
              return {
                stat,
                label: ivLabels[stat],
                // From displayStats, so Champions SP and Mega forms give the item the right base.
                value: itemBoosted && itemBoost ? Math.floor(displayStats[stat] * itemBoost.multiplier) : displayStats[stat],
                invested: spread.values[stat],
                unit: spread.unit === "SP" ? "SP" : "",
                natureUp: natureData?.plus === stat,
                natureDown: natureData?.minus === stat,
                itemBoosted,
                overLimit: isChampions && spread.unit === "SP" && spSpread[stat] > CHAMPIONS_MAX_SP_PER_STAT,
              };
            })}
          />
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
