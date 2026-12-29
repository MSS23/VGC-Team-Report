"use client";

import { Card } from "@/components/ui/Card";
import { useMemo, useState, useRef, useEffect } from "react";
import type { MatchupPlan, GamePlan, GameResult } from "@/hooks/useMatchupPlans";
import type { AnalyzedPokemon } from "@/lib/types/analysis";
import type { StatSpread } from "@/lib/types/pokemon";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { lookupPokemon } from "@/lib/data/pokemon";
import { displayStats } from "@/lib/analysis/spread-builder";
import { PokemonSprite } from "./PokemonSprite";
import { StatBars, STATS } from "./StatBars";
import { TypeBadge } from "./TypeBadge";
import { ItemIcon } from "./ItemIcon";
import { PokemonDropdown } from "./PokemonDropdown";
import { Button } from "@/components/ui/Button";
import { FieldDiffHighlight } from "./TeamReport";
import { useIsPrintMode } from "@/components/ui/print-context";
import { GAME_COLORS } from "@/lib/utils/game-plan-helpers";
import { useTranslation } from "@/lib/i18n";
import { hapticLight } from "@/lib/utils/haptics";

interface OpponentPokemonInfo {
  parsed: ReturnType<typeof parseShowdownPaste>["pokemon"][number];
  data: ReturnType<typeof lookupPokemon>;
  calculatedStats: StatSpread | null;
  hasEvs: boolean;
}

interface MatchupPlanSlideProps {
  plan: MatchupPlan;
  yourPokemon: AnalyzedPokemon[];
  isReadOnly: boolean;
  onGamePlanNotesChange: (matchupId: string, gamePlanId: string, notes: string) => void;
  onGamePlanBringChange: (
    matchupId: string,
    gamePlanId: string,
    bringIndex: 0 | 1 | 2 | 3,
    pokemonIndex: number | null
  ) => void;
  onReorderGamePlanBring: (
    matchupId: string,
    gamePlanId: string,
    fromIndex: 0 | 1 | 2 | 3,
    toIndex: 0 | 1 | 2 | 3
  ) => void;
  onGamePlanResultChange: (matchupId: string, gamePlanId: string, result: GameResult) => void;
  onAddGamePlan: (matchupId: string) => void;
  onRemoveGamePlan: (matchupId: string, gamePlanId: string) => void;
  onRemove: (id: string) => void;
  /** Current regulation — Champions (Reg M-A/M-B/M-C/M-D) spends SP, not EVs. */
  regulation?: string;
}

function totalEvs(evs: StatSpread): number {
  return evs.hp + evs.atk + evs.def + evs.spa + evs.spd + evs.spe;
}

/** Side-by-side speed tiers: your team vs opponent */
function SpeedComparison({
  yourPokemon,
  opponentPokemon,
  regulation,
}: {
  yourPokemon: AnalyzedPokemon[];
  opponentPokemon: OpponentPokemonInfo[];
  regulation?: string;
}) {
  // Build combined speed entries
  const entries: Array<{ species: string; speed: number; isYours: boolean }> = [];

  yourPokemon.forEach((p) => {
    // `calculatedStats` is always EV-formula (analyzeTeam takes no regulation),
    // so Champions speeds have to be recomputed from SP here — VGC-292.
    const speed = p.data ? displayStats(p.parsed, p.data.baseStats, regulation).spe : p.calculatedStats.spe;
    entries.push({ species: p.parsed.species, speed, isYours: true });
  });

  opponentPokemon.forEach((p) => {
    const speed = p.calculatedStats?.spe ?? (p.data?.baseStats.spe ?? 0);
    if (speed > 0) entries.push({ species: p.parsed.species, speed, isYours: false });
  });

  // Sort fastest to slowest
  entries.sort((a, b) => b.speed - a.speed);
  const maxSpeed = entries[0]?.speed ?? 1;

  if (entries.length === 0) return null;

  return (
    <div>
      <h3 className="text-base font-semibold text-text-primary mb-3">
        Speed tiers
      </h3>
      <Card compact className="print-keep-together">
        <div className="space-y-2 print:space-y-0">
          {entries.map((entry, i) => {
            const pct = Math.max((entry.speed / maxSpeed) * 100, 8);
            return (
              <div key={`${entry.species}-${entry.isYours}-${i}`} className="flex items-center gap-2">
                <div className="w-5 flex-shrink-0">
                  <PokemonSprite species={entry.species} size={20} />
                </div>
                <span className={`text-sm font-semibold w-28 sm:w-40 ${
                  entry.isYours ? "text-accent" : "text-text-secondary"
                }`}>
                  {entry.species}
                </span>
                <div className="flex-1 h-4 bg-surface-alt rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: entry.isYours ? "var(--accent)" : "#64748b",
                    }}
                  />
                </div>
                <span className={`text-sm font-mono font-semibold w-8 text-right tabular-nums ${
                  entry.isYours ? "text-accent" : "text-text-secondary"
                }`}>
                  {entry.speed}
                </span>
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-4 mt-3 pt-2 border-t border-border-subtle">
          <span className="flex items-center gap-2 text-xs font-semibold text-text-tertiary">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: "var(--accent)" }} />
            Your team
          </span>
          <span className="flex items-center gap-2 text-xs font-semibold text-text-tertiary">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
            Opponent
          </span>
        </div>
      </Card>
    </div>
  );
}

export function MatchupPlanSlide({
  plan,
  yourPokemon,
  isReadOnly,
  onGamePlanNotesChange,
  onGamePlanBringChange,
  onReorderGamePlanBring,
  onGamePlanResultChange,
  onAddGamePlan,
  onRemoveGamePlan,
  onRemove,
  regulation,
}: MatchupPlanSlideProps) {
  const { t } = useTranslation();
  const STAT_LABELS = { hp: t.statHp, atk: t.statAtk, def: t.statDef, spa: t.statSpa, spd: t.statSpd, spe: t.statSpe } as const;
  const [collapsedPlans, setCollapsedPlans] = useState<Set<string>>(new Set());
  const [activeGameTab, setActiveGameTab] = useState(0);
  const gamePlansRef = useRef<HTMLDivElement>(null);
  const prevPlanCount = useRef(plan.gamePlans.length);

  useEffect(() => {
    if (plan.gamePlans.length > prevPlanCount.current) {
      // Auto-switch to the new tab on mobile
      // eslint-disable-next-line react-hooks/set-state-in-effect -- jump to a newly added game plan tab (reacts to a count increase)
      setActiveGameTab(plan.gamePlans.length - 1);
      if (gamePlansRef.current) {
        const lastChild = gamePlansRef.current.lastElementChild;
        lastChild?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    prevPlanCount.current = plan.gamePlans.length;
  }, [plan.gamePlans.length]);

  const opponentPokemon = useMemo<OpponentPokemonInfo[]>(() => {
    const parsed = parseShowdownPaste(plan.opponentPaste);
    return parsed.pokemon.map((p) => {
      const data = lookupPokemon(p.species);
      const hasEvs = totalEvs(p.evs) > 0;
      const calculatedStats =
        hasEvs && data
          ? displayStats(p, data.baseStats, regulation)
          : null;
      return { parsed: p, data, calculatedStats, hasEvs };
    });
  }, [plan.opponentPaste, regulation]);

  const anyHasEvs = opponentPokemon.some((p) => p.hasEvs);

  const toggleCollapse = (gamePlanId: string) => {
    setCollapsedPlans((prev) => {
      const next = new Set(prev);
      if (next.has(gamePlanId)) next.delete(gamePlanId);
      else next.add(gamePlanId);
      return next;
    });
  };

  return (
    <FieldDiffHighlight field="matchupPlans" label="Plans changed">
      <div className="flex flex-col gap-6 sm:gap-8 print:gap-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl sm:text-3xl font-bold text-text-primary tracking-tight">
          <span className="text-accent">vs.</span> {plan.opponentLabel}
        </h2>
        {!isReadOnly && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onRemove(plan.id)}
            className="text-danger hover:text-danger hover:bg-red-400/10"
          >
            {t.remove}
          </Button>
        )}
      </div>

      {/* Opponent Team Overview */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-semibold text-text-primary">
            {t.opponentTeam}
          </h3>
          {anyHasEvs && (
            <span className="text-xs text-accent font-medium px-3 py-1 bg-accent-surface rounded-full">
              {t.fullSpreads}
            </span>
          )}
        </div>

        <Card>
          <div
            className="print-keep-together flex overflow-x-auto snap-x snap-mandatory scrollbar-none sm:grid sm:grid-cols-6 gap-3 sm:gap-6 pb-2 sm:pb-0 -mx-1 px-1 sm:mx-0 sm:px-0"
            style={{ touchAction: "pan-x" }}
          >
            {opponentPokemon.map((mon, i) => (
              <div key={i} className="flex-shrink-0 w-[140px] sm:w-auto sm:flex-shrink-[unset] snap-center flex flex-col items-center text-center min-h-0">
                {/* Sprite — fixed height container for alignment */}
                <div className="h-[56px] sm:h-[72px] flex items-end justify-center mb-1">
                  <PokemonSprite species={mon.parsed.species} size={56} className="sm:hidden" />
                  <PokemonSprite species={mon.parsed.species} size={72} className="hidden sm:block" />
                </div>
                {/* Name */}
                <span className="text-base font-semibold text-text-primary w-full" data-species-name>
                  {mon.parsed.species}
                </span>
                {/* Types */}
                <div className="flex items-center gap-1 flex-wrap justify-center mt-2">
                  {(mon.data?.types ?? []).map((type) => (
                    <TypeBadge key={type} type={type} />
                  ))}
                </div>
                {/* Item with icon */}
                {mon.parsed.item && (
                  <div className="flex items-center gap-1 justify-center mt-2 w-full">
                    <ItemIcon item={mon.parsed.item} />
                    <span className="text-base print:text-sm text-text-primary">
                      {mon.parsed.item}
                    </span>
                  </div>
                )}
                {/* Ability */}
                {mon.parsed.ability && (
                  <span className="text-base print:text-sm text-text-secondary mt-1 w-full">
                    {mon.parsed.ability}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Calculated stats when EVs are present */}
          {anyHasEvs && (
            <div className="mt-6 pt-4 border-t border-border-subtle">
              <div className="print-split grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 gap-6 print:gap-4">
                {opponentPokemon.map((mon, i) => (
                  <div key={i} role="group" aria-label={`${mon.parsed.species} stats`}>
                    {mon.hasEvs && mon.calculatedStats ? (
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <PokemonSprite species={mon.parsed.species} size={28} />
                          <span className="text-sm font-bold text-text-primary">{mon.parsed.species}</span>
                          {!mon.parsed.natureOmitted && <span className="text-xs font-medium text-text-secondary">({mon.parsed.nature})</span>}
                        </div>
                        <StatBars
                          label="Stat values"
                          bars={STATS.map((stat) => ({ stat, label: STAT_LABELS[stat], value: mon.calculatedStats![stat], invested: mon.parsed.evs[stat] }))}
                        />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-text-tertiary">
                        <PokemonSprite species={mon.parsed.species} size={28} />
                        <span className="text-sm">{mon.parsed.species}</span>
                        <span className="text-xs">— {t.noSpreadData}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Speed Comparison */}
      {opponentPokemon.length > 0 && (
        <SpeedComparison yourPokemon={yourPokemon} opponentPokemon={opponentPokemon} regulation={regulation} />
      )}

      {/* Game Plans */}
      <div ref={gamePlansRef} className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-text-primary">
            {t.gamePlans} ({plan.gamePlans.length}/3)
          </h3>
          {!isReadOnly && plan.gamePlans.length < 3 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onAddGamePlan(plan.id)}
              className="text-accent"
            >
              + {t.addGamePlan}
            </Button>
          )}
        </div>

        {/* Mobile: tab bar for game plans */}
        {plan.gamePlans.length > 1 && (
          <div className={`flex gap-2 print:hidden ${plan.gamePlans.length === 2 ? "lg:hidden" : "sm:hidden"}`} role="tablist" aria-label="Game plan tabs">
            {plan.gamePlans.map((gp, gpIndex) => {
              const color = GAME_COLORS[gpIndex] ?? GAME_COLORS[0];
              const isActive = activeGameTab === gpIndex;
              return (
                <button
                  key={gp.id}
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`game-plan-panel-${gp.id}`}
                  onClick={() => {
                    setActiveGameTab(gpIndex);
                    hapticLight();
                  }}
                  className={`min-h-11 flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-surface border border-border shadow-sm"
                      : "text-text-tertiary hover:bg-surface-alt/50"
                  }`}
                >
                  <span className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-bold border ${color.badge}`}>
                    {gpIndex + 1}
                  </span>
                  G{gpIndex + 1}
                </button>
              );
            })}
          </div>
        )}

        {/* Mobile: only render active tab; Desktop: side-by-side columns */}
        <div className={`flex flex-col gap-4 ${plan.gamePlans.length === 2 ? "lg:grid lg:grid-cols-2 lg:gap-4" : ""}`}
        >
        {plan.gamePlans.map((gp, gpIndex) => {
          const isCollapsed = collapsedPlans.has(gp.id);
          return (
            <div
              key={gp.id}
              id={`game-plan-panel-${gp.id}`}
              role="tabpanel"
              className={plan.gamePlans.length > 1 && gpIndex !== activeGameTab ? `hidden print:block ${plan.gamePlans.length === 2 ? "lg:block" : "sm:block"}` : ""}
            >
              <GamePlanSection
                gamePlan={gp}
                index={gpIndex}
                matchupId={plan.id}
                yourPokemon={yourPokemon}
                isReadOnly={isReadOnly}
                isCollapsed={isCollapsed}
                canDelete={plan.gamePlans.length > 1}
                onToggle={() => toggleCollapse(gp.id)}
                onNotesChange={(notes) => onGamePlanNotesChange(plan.id, gp.id, notes)}
                onBringChange={(bringIndex, pokemonIndex) =>
                  onGamePlanBringChange(plan.id, gp.id, bringIndex, pokemonIndex)
                }
                onReorderBring={(fromIndex, toIndex) =>
                  onReorderGamePlanBring(plan.id, gp.id, fromIndex, toIndex)
                }
                onResultChange={(result) => onGamePlanResultChange(plan.id, gp.id, result)}
                onDelete={() => onRemoveGamePlan(plan.id, gp.id)}
              />
            </div>
          );
        })}
        </div>
      </div>
      </div>
    </FieldDiffHighlight>
  );
}

// Individual game plan section component
interface GamePlanSectionProps {
  gamePlan: GamePlan;
  index: number;
  matchupId: string;
  yourPokemon: AnalyzedPokemon[];
  isReadOnly: boolean;
  isCollapsed: boolean;
  canDelete: boolean;
  onToggle: () => void;
  onNotesChange: (notes: string) => void;
  onBringChange: (bringIndex: 0 | 1 | 2 | 3, pokemonIndex: number | null) => void;
  onReorderBring: (fromIndex: 0 | 1 | 2 | 3, toIndex: 0 | 1 | 2 | 3) => void;
  onResultChange: (result: GameResult) => void;
  onDelete: () => void;
}

function GamePlanSection({
  gamePlan,
  index,
  yourPokemon,
  isReadOnly,
  isCollapsed: isCollapsedProp,
  canDelete,
  onToggle,
  onNotesChange,
  onBringChange,
  onReorderBring,
  // onResultChange is still declared in GamePlanSectionProps and passed by
  // the parent, but no win/loss/tie control consumes it yet (VGC-370), so it
  // is deliberately left undestructured rather than deleted.
  onDelete,
}: GamePlanSectionProps) {
  const { t } = useTranslation();
  // Force expanded in print mode so all game plans are visible in PDF
  const isPrint = useIsPrintMode();
  const isCollapsed = isPrint ? false : isCollapsedProp;
  const color = GAME_COLORS[index] ?? GAME_COLORS[0];
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const dragType = `application/x-gameplan-${gamePlan.id}`;

  const speciesLabels = useMemo(() => {
    const totals: Record<string, number> = {};
    yourPokemon.forEach(mon => { totals[mon.parsed.species] = (totals[mon.parsed.species] ?? 0) + 1; });
    const counts: Record<string, number> = {};
    return yourPokemon.map(mon => {
      const s = mon.parsed.species;
      if (totals[s] <= 1) return s;
      counts[s] = (counts[s] ?? 0) + 1;
      return `${s} (${counts[s]})`;
    });
  }, [yourPokemon]);

  const handleDragStart = (e: React.DragEvent, bringIdx: number) => {
    e.dataTransfer.setData(dragType, String(bringIdx));
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent, bringIdx: number) => {
    if (!e.dataTransfer.types.includes(dragType)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOverIndex(bringIdx);
  };

  const handleDragLeave = () => {
    setDragOverIndex(null);
  };

  const handleDrop = (e: React.DragEvent, toIdx: number) => {
    if (!e.dataTransfer.types.includes(dragType)) return;
    e.preventDefault();
    setDragOverIndex(null);
    const fromIdx = parseInt(e.dataTransfer.getData(dragType), 10);
    if (!isNaN(fromIdx) && fromIdx !== toIdx) {
      onReorderBring(fromIdx as 0 | 1 | 2 | 3, toIdx as 0 | 1 | 2 | 3);
    }
  };

  return (
    <Card className={`p-0 sm:p-0`}>
      {/* Header — always visible. The collapse toggle and the delete control are
          siblings: the delete used to be a <span onClick> nested INSIDE this
          button, which made deleting a game plan impossible by keyboard and
          invisible to assistive tech (WCAG 2.1.1 / 4.1.2). */}
      <div className="w-full flex items-center justify-between rounded-t-2xl print:break-after-avoid">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!isCollapsed}
          className="flex-1 min-w-0 flex items-center gap-3 px-4 sm:px-6 py-4 text-left hover:bg-surface-alt/30 transition-colors rounded-tl-2xl"
        >
        <div className="flex items-center gap-3">
          <svg
            width="10"
            height="10"
            viewBox="0 0 10 10"
            fill="currentColor"
            className="text-text-tertiary transition-transform flex-shrink-0"
            style={{ transform: isCollapsed ? "rotate(-90deg)" : "rotate(0deg)" }}
          >
            <polygon points="0,0 10,5 0,10" />
          </svg>
          <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-bold border ${color.badge}`}>
            {index + 1}
          </span>
          <span className="text-sm font-semibold text-text-primary">
            {t.gameN} {index + 1}
          </span>
          {/* Show lead/back sprites inline when collapsed */}
          {isCollapsed && (
            <div className="flex items-center gap-2 ml-1">
              {/* Lead indicators */}
              {gamePlan.bring.slice(0, 2).some((idx) => idx !== null) && (
                <div className="flex items-center gap-1">
                  <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">L</span>
                  {([0, 1] as const).map((i) => {
                    const idx = gamePlan.bring[i];
                    return idx !== null && yourPokemon[idx] ? (
                      <PokemonSprite key={i} species={yourPokemon[idx].parsed.species} size={18} />
                    ) : null;
                  })}
                </div>
              )}
              {/* Back indicators */}
              {gamePlan.bring.slice(2, 4).some((idx) => idx !== null) && (
                <div className="flex items-center gap-1">
                  <span className="text-xs font-semibold text-warning">B</span>
                  {([2, 3] as const).map((i) => {
                    const idx = gamePlan.bring[i];
                    return idx !== null && yourPokemon[idx] ? (
                      <PokemonSprite key={i} species={yourPokemon[idx].parsed.species} size={18} />
                    ) : null;
                  })}
                </div>
              )}
            </div>
          )}
        </div>
        </button>
        {!isReadOnly && canDelete && (
          <button
            type="button"
            onClick={onDelete}
            aria-label={`${t.delete} ${t.gameN} ${index + 1}`}
            className="flex-shrink-0 min-h-11 min-w-11 mr-2 sm:mr-3 inline-flex items-center justify-center text-text-tertiary hover:text-danger text-sm px-2 rounded-lg hover:bg-danger/10 transition-colors"
          >
            {t.delete}
          </button>
        )}
      </div>

      {/* Content — collapsible */}
      {!isCollapsed && (
        <div className="px-4 sm:px-6 pb-4 sm:pb-6 pt-1">
          <div className="print-split grid grid-cols-1 gap-4 sm:gap-6 print:gap-3">
            {/* Bring Four — Lead / Back split */}
            <div className="print-keep-together flex flex-col sm:flex-row gap-4">
              {/* Lead */}
              <div className="flex-1 bg-surface-alt/50 rounded-xl p-3 sm:p-4 border border-border-subtle">
                <div className="flex items-center gap-2 mb-3">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-lg bg-blue-500/20 text-blue-700 dark:text-blue-300">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z" /><path d="M2 17l10 5 10-5" /></svg>
                  </span>
                  <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">{t.lead}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {([0, 1] as const).map((bringIdx) => {
                    const hasSelection = gamePlan.bring[bringIdx] !== null;
                    return (
                      <div
                        key={bringIdx}
                        className={`flex flex-col items-center gap-1 transition-all rounded-xl ${
                          dragOverIndex === bringIdx ? "ring-2 ring-blue-400/50 scale-105" : ""
                        }`}
                        onDragOver={(e) => handleDragOver(e, bringIdx)}
                        onDragLeave={handleDragLeave}
                        onDrop={(e) => handleDrop(e, bringIdx)}
                      >
                        <PokemonDropdown
                          yourPokemon={yourPokemon}
                          selectedIndex={gamePlan.bring[bringIdx]}
                          onChange={(idx) => onBringChange(bringIdx, idx)}
                          isReadOnly={isReadOnly}
                          takenIndices={gamePlan.bring.filter((_, i) => i !== bringIdx)}
                          draggable={hasSelection && !isReadOnly}
                          onDragStart={(e) => handleDragStart(e, bringIdx)}
                          speciesLabels={speciesLabels}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Swap lead/back button (touch-friendly alternative to drag) */}
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => {
                    // Swap lead[0]↔back[0] and lead[1]↔back[1]
                    onReorderBring(0 as 0 | 1 | 2 | 3, 2 as 0 | 1 | 2 | 3);
                    onReorderBring(1 as 0 | 1 | 2 | 3, 3 as 0 | 1 | 2 | 3);
                  }}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center self-center p-2 rounded-lg text-text-tertiary hover:text-accent hover:bg-accent-surface/50 transition-all cursor-pointer lg:hidden"
                  title="Swap lead and back"
                  aria-label="Swap lead and back"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="17 1 21 5 17 9" />
                    <path d="M3 11V9a4 4 0 014-4h14" />
                    <polyline points="7 23 3 19 7 15" />
                    <path d="M21 13v2a4 4 0 01-4 4H3" />
                  </svg>
                </button>
              )}

              {/* Back */}
              <div className="flex-1 bg-surface-alt/50 rounded-xl p-3 sm:p-4 border border-border-subtle">
                <div className="flex items-center gap-2 mb-3">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-lg bg-amber-500/20 text-warning">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                  </span>
                  <span className="text-xs font-semibold text-warning">{t.back}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {([2, 3] as const).map((bringIdx) => {
                    const hasSelection = gamePlan.bring[bringIdx] !== null;
                    return (
                      <div
                        key={bringIdx}
                        className={`flex flex-col items-center gap-1 transition-all rounded-xl ${
                          dragOverIndex === bringIdx ? "ring-2 ring-amber-400/50 scale-105" : ""
                        }`}
                        onDragOver={(e) => handleDragOver(e, bringIdx)}
                        onDragLeave={handleDragLeave}
                        onDrop={(e) => handleDrop(e, bringIdx)}
                      >
                        <PokemonDropdown
                          yourPokemon={yourPokemon}
                          selectedIndex={gamePlan.bring[bringIdx]}
                          onChange={(idx) => onBringChange(bringIdx, idx)}
                          isReadOnly={isReadOnly}
                          takenIndices={gamePlan.bring.filter((_, i) => i !== bringIdx)}
                          draggable={hasSelection && !isReadOnly}
                          onDragStart={(e) => handleDragStart(e, bringIdx)}
                          speciesLabels={speciesLabels}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Notes */}
            <div className="print-split flex flex-col gap-4">
              <div>
                <span className="text-base font-semibold text-text-tertiary block mb-3 print:mb-2 presenting:mb-4">
                  {t.notesLabel}
                </span>
                {isReadOnly ? (
                  <div className="w-full min-h-[7rem] sm:min-h-[6rem] print:min-h-0 p-3 sm:p-4 bg-surface-alt border border-border-subtle rounded-xl text-base text-text-primary whitespace-pre-wrap leading-relaxed presenting:text-xl presenting:leading-9 presenting:p-8 presenting:tracking-wide presenting:min-h-[10rem]">
                    {gamePlan.notes || t.noNotes}
                  </div>
                ) : (
                  <textarea
                    value={gamePlan.notes}
                    onChange={(e) => onNotesChange(e.target.value)}
                    aria-label={`${t.notesLabel} for game plan ${index + 1}`}
                    placeholder={t.gamePlanNotesPlaceholder}
                    className="w-full min-h-[7rem] sm:min-h-[6rem] p-3 sm:p-4 bg-surface-alt border border-border-subtle rounded-xl text-base text-text-primary placeholder:text-text-tertiary resize-y focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt focus:border-accent leading-relaxed transition-shadow"
                    spellCheck={false}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
