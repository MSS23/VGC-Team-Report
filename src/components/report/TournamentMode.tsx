"use client";

import { useState } from "react";
import type { AnalyzedPokemon } from "@/lib/types/analysis";
import type { TeamAnalysis } from "@/lib/types/analysis";
import type { SpriteConfig } from "@/lib/types/sprites";
import { PokemonSprite } from "./PokemonSprite";
import { getMoveTypeColor, getMoveTypeStyle } from "@/lib/utils/move-type-style";
import { NATURES } from "@/lib/data/natures";
import { isChampionsFormat } from "@/lib/data/tags";
import { displayStats } from "@/lib/analysis/spread-builder";
import { useTranslation } from "@/lib/i18n";
import { translateMove } from "@/lib/utils/translate-move";
import { TypeBadge } from "./TypeBadge";
import { spreadInUnit, STAT_VIEW_LABELS, useSpreadView, type StatView } from "./ReportUnits";

interface TournamentModeProps {
  analysis: TeamAnalysis;
  speciesKeys: string[];
  getSpriteConfig?: (key: string) => SpriteConfig;
  /** Current regulation — Reg M-A (Champions) has no Tera mechanic. */
  regulation?: string;
}

/** Stat label with value and nature highlight */
function StatCell({ label, value, boosted, reduced, isStats }: { label: string; value: number; boosted: boolean; reduced: boolean; isStats?: boolean }) {
  return (
    <div className="flex flex-col items-center">
      <span className={`text-xs font-semibold leading-none ${
        boosted ? "text-danger bg-red-500/15 px-1 rounded-lg" :
        reduced ? "text-blue-700 dark:text-blue-300 bg-blue-500/15 px-1 rounded-lg" :
        "text-text-tertiary"
      }`}>
        {label}{boosted ? "\u2191" : reduced ? "\u2193" : ""}
      </span>
      <span className={`text-sm font-extrabold tabular-nums leading-tight mt-1 ${
        isStats ? "text-text-primary" : value > 0 ? "text-text-primary" : "text-text-tertiary"
      }`}>
        {value}
      </span>
    </div>
  );
}

function CompactCard({
  pokemon,
  speciesKey,
  getSpriteConfig,
  statView,
  hideTera,
  regulation,
}: {
  pokemon: AnalyzedPokemon;
  speciesKey: string;
  getSpriteConfig?: (key: string) => SpriteConfig;
  statView: StatView;
  hideTera?: boolean;
  regulation?: string;
}) {
  const { language } = useTranslation();
  const { parsed, data, calculatedStats } = pokemon;
  const types = data?.types ?? [];
  const sc = getSpriteConfig?.(speciesKey);
  const natureData = NATURES[parsed.nature];
  // The values come from `statView`, like the label above them, so the two cannot
  // disagree. Champions stats have to use the SP formula (VGC-292).
  const values = statView === "stats"
    ? (data ? displayStats(parsed, data.baseStats, regulation) : calculatedStats)
    : spreadInUnit(parsed.evs, isChampionsFormat(regulation), parsed.explicitSp ?? false, statView === "sp" ? "SP" : "EV");
  const showTera = !hideTera && parsed.teraType;

  const statKeys = ["hp", "atk", "def", "spa", "spd", "spe"] as const;
  const statLabels = { hp: "HP", atk: "Atk", def: "Def", spa: "SpA", spd: "SpD", spe: "Spe" };

  const stats = statKeys.map((key) => ({
    label: statLabels[key],
    value: values[key] ?? 0,
    key,
  }));

  return (
    <div className="bg-surface border border-border rounded-xl overflow-hidden">
      {/* ── Mobile: sprite top, info below ── */}
      <div className="sm:hidden">
        {/* Sprite row */}
        <div className="relative flex items-center gap-3 p-2 pb-0">
          <PokemonSprite
            species={parsed.species}
            size={48}
            animated={sc?.animated ?? true}
            shiny={sc?.shiny}
          />
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-extrabold text-text-primary tracking-tight leading-tight">
              {parsed.species}
            </h3>
            <div className="flex flex-wrap items-center gap-1 mt-1">
              {types.map((type) => (
                <TypeBadge key={type} type={type} />
              ))}
              {showTera && parsed.teraType && (
                <>
                  <span className="ml-1 text-xs font-semibold text-text-secondary">Tera</span>
                  <TypeBadge type={parsed.teraType} />
                </>
              )}
            </div>
            {parsed.ability && (
              <p className="text-sm text-text-secondary leading-tight mt-1">{parsed.ability}</p>
            )}
            {parsed.item && <p className="text-sm font-semibold text-text-primary leading-tight mt-1">@ {parsed.item}</p>}
          </div>
        </div>
        {/* Moves — 2x2 grid */}
        <div className="grid grid-cols-2 gap-x-1 gap-y-1 px-2 py-2">
          {parsed.moves.map((move, i) => {
            const style = getMoveTypeStyle(move);
            const translatedMove = translateMove(move, language);
            return (
              <div key={i} className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: getMoveTypeColor(move) ?? "var(--color-text-tertiary)", opacity: 0.8 }} />
                <span className="text-sm font-semibold" style={{ color: style?.color ?? "var(--color-text-secondary)" }}>{translatedMove}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Desktop: info left, sprite right (>= 640px) ── */}
      <div className="hidden sm:flex">
        <div className="flex-1 min-w-0 p-3 flex flex-col gap-1">
          <h3 className="text-base font-extrabold text-text-primary tracking-tight leading-tight">
            {parsed.species}
          </h3>
          <div className="flex flex-wrap items-center gap-1">
            {types.map((type) => (
              <TypeBadge key={type} type={type} />
            ))}
            {showTera && parsed.teraType && (
              <>
                  <span className="ml-1 text-xs font-semibold text-text-secondary">Tera</span>
                  <TypeBadge type={parsed.teraType} />
                </>
            )}
          </div>
          {parsed.ability && (
            <p className="text-sm text-text-secondary leading-tight">{parsed.ability}</p>
          )}
          {parsed.item && <p className="text-sm font-semibold text-text-primary leading-tight">@ {parsed.item}</p>}
          <div className="flex flex-col gap-1 mt-1">
            {parsed.moves.map((move, i) => {
              const style = getMoveTypeStyle(move);
              const translatedMove = translateMove(move, language);
              const bgColor = getMoveTypeColor(move) ?? "var(--color-text-tertiary)";
              return (
                <div key={i} className="flex items-center gap-2 text-sm font-semibold leading-tight">
                  <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: typeof bgColor === "string" ? bgColor : undefined, opacity: 0.8 }} />
                  <span style={{ color: style?.color ?? "var(--color-text-secondary)" }}>{translatedMove}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="relative flex items-center justify-center w-28 flex-shrink-0 bg-surface-alt/30">
          <PokemonSprite species={parsed.species} size={80} animated={sc?.animated ?? true} shiny={sc?.shiny} />
        </div>
      </div>

      {/* Bottom: stat bar */}
      <div className="flex items-center justify-between px-2 sm:px-3 py-1 border-t border-border bg-surface-alt/20">
        {stats.map((s) => (
          <StatCell
            key={s.key}
            label={s.label}
            value={s.value}
            boosted={natureData?.plus === s.key}
            reduced={natureData?.minus === s.key}
            isStats={statView === "stats"}
          />
        ))}
      </div>
    </div>
  );
}

export function TournamentMode({ analysis, speciesKeys, getSpriteConfig, regulation }: TournamentModeProps) {
  const [showStats, setShowStats] = useState(false);
  const pokemon = analysis.pokemon;
  const hideTera = isChampionsFormat(regulation);
  const spreadView = useSpreadView(isChampionsFormat(regulation));
  const statView = showStats ? "stats" : spreadView;

  // Sort by speed for the speed tier section
  const speedTiers = [...pokemon]
    .map((mon, i) => ({ mon, key: speciesKeys[i], speed: mon.data ? displayStats(mon.parsed, mon.data.baseStats, regulation).spe : mon.calculatedStats.spe }))
    .sort((a, b) => b.speed - a.speed);

  return (
    <div className="flex flex-col gap-3 animate-fade-in">
      {/* Tournament mode header */}
      <div className="flex items-center gap-2 px-3 py-2 bg-amber-500/10 border border-amber-500/30 rounded-xl">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-warning flex-shrink-0">
          <path d="M6 9H4.5a2.5 2.5 0 010-5H6" />
          <path d="M18 9h1.5a2.5 2.5 0 000-5H18" />
          <path d="M4 22h16" />
          <path d="M10 22V2h4v20" />
        </svg>
        <span className="text-sm font-semibold text-warning">
          Tournament mode
        </span>

        {/* Spread / Stats toggle */}
        <div className="ml-auto flex items-center bg-surface border border-border rounded-lg overflow-hidden">
          <button
            onClick={() => setShowStats(false)}
            className={`min-h-11 px-3 text-sm font-semibold transition-colors sm:min-h-9 ${
              !showStats
                ? "bg-amber-500/20 text-warning"
                : "text-text-tertiary hover:text-text-secondary"
            }`}
          >
            {STAT_VIEW_LABELS[spreadView]}
          </button>
          <button
            onClick={() => setShowStats(true)}
            className={`min-h-11 px-3 text-sm font-semibold transition-colors sm:min-h-9 ${
              showStats
                ? "bg-amber-500/20 text-warning"
                : "text-text-tertiary hover:text-text-secondary"
            }`}
          >
            Stats
          </button>
        </div>
      </div>

      {/* Pokemon cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {pokemon.map((mon, i) => (
          <CompactCard
            key={`${mon.parsed.species}-${i}`}
            pokemon={mon}
            speciesKey={speciesKeys[i]}
            getSpriteConfig={getSpriteConfig}
            statView={statView}
            hideTera={hideTera}
            regulation={regulation}
          />
        ))}
      </div>

      {/* Speed tier quick reference */}
      <div className="bg-surface border border-border rounded-xl px-3 py-3">
        <h3 className="text-base font-semibold text-text-primary mb-2">
          Speed tiers
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1">
          {speedTiers.map(({ mon, key, speed }, i) => {
            const sc = getSpriteConfig?.(key);
            const natureData = NATURES[mon.parsed.nature];
            const isBoosted = natureData?.plus === "spe";
            const isReduced = natureData?.minus === "spe";
            return (
              <div
                key={key + i}
                className="flex items-center gap-2 py-1"
              >
                <PokemonSprite
                  species={mon.parsed.species}
                  size={20}
                  animated={sc?.animated ?? true}
                  shiny={sc?.shiny}
                />
                <span className="text-xs font-bold min-w-0 text-text-primary flex-1 leading-tight">
                  {mon.parsed.species}
                </span>
                <span className={`text-xs font-extrabold tabular-nums ${
                  isBoosted ? "text-danger" : isReduced ? "text-blue-700 dark:text-blue-300" : "text-text-primary"
                }`}>
                  {speed}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Printable version for PDF export                                   */
/* ------------------------------------------------------------------ */

export function PrintableTournamentMode({
  analysis,
  speciesKeys,
  getSpriteConfig,
  regulation,
  statView,
}: TournamentModeProps & { statView: StatView }) {
  const pokemon = analysis.pokemon;
  const hideTera = isChampionsFormat(regulation);

  const speedTiers = [...pokemon]
    .map((mon, i) => ({ mon, key: speciesKeys[i], speed: mon.data ? displayStats(mon.parsed, mon.data.baseStats, regulation).spe : mon.calculatedStats.spe }))
    .sort((a, b) => b.speed - a.speed);

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 bg-amber-500/10 border border-amber-500/30 rounded-xl">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-warning flex-shrink-0">
          <path d="M6 9H4.5a2.5 2.5 0 010-5H6" />
          <path d="M18 9h1.5a2.5 2.5 0 000-5H18" />
          <path d="M4 22h16" />
          <path d="M10 22V2h4v20" />
        </svg>
        <span className="text-xs font-semibold text-warning">
          Tournament mode
        </span>
        <span className="ml-auto text-xs font-semibold text-warning">
          {STAT_VIEW_LABELS[statView]}
        </span>
      </div>

      {/* Pokemon cards — 2-column grid */}
      <div className="grid grid-cols-2 gap-2">
        {pokemon.map((mon, i) => (
          <CompactCard
            key={`${mon.parsed.species}-${i}`}
            pokemon={mon}
            speciesKey={speciesKeys[i]}
            getSpriteConfig={getSpriteConfig}
            statView={statView}
            hideTera={hideTera}
            regulation={regulation}
          />
        ))}
      </div>

      {/* Speed tiers */}
      <div className="bg-surface border border-border rounded-xl px-3 py-3">
        <h3 className="text-base font-semibold text-text-primary mb-2">
          Speed tiers
        </h3>
        <div className="grid grid-cols-3 gap-x-4 gap-y-1">
          {speedTiers.map(({ mon, key, speed }, i) => {
            const sc = getSpriteConfig?.(key);
            const natureData = NATURES[mon.parsed.nature];
            const isBoosted = natureData?.plus === "spe";
            const isReduced = natureData?.minus === "spe";
            return (
              <div key={key + i} className="flex items-center gap-2 py-1">
                <PokemonSprite
                  species={mon.parsed.species}
                  size={20}
                  animated={sc?.animated ?? true}
                  shiny={sc?.shiny}
                />
                <span className="text-xs font-bold min-w-0 text-text-primary flex-1 leading-tight">
                  {mon.parsed.species}
                </span>
                <span className={`text-xs font-extrabold tabular-nums ${
                  isBoosted ? "text-danger" : isReduced ? "text-blue-700 dark:text-blue-300" : "text-text-primary"
                }`}>
                  {speed}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
