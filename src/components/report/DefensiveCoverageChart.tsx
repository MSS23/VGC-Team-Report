"use client";

import { useMemo, useState } from "react";
import type { AnalyzedPokemon } from "@/lib/types/analysis";
import type { PokemonType } from "@/lib/types/pokemon";
import { getDefensiveProfile } from "@/lib/data/type-chart";
import { resolveEffectiveTyping } from "@/lib/utils/effective-typing";
import { TYPE_COLORS } from "@/lib/utils/type-colors";
import { hapticLight } from "@/lib/utils/haptics";
import { useTranslation } from "@/lib/i18n";

const ALL_TYPES: PokemonType[] = [
  "Normal", "Fire", "Water", "Electric", "Grass", "Ice",
  "Fighting", "Poison", "Ground", "Flying", "Psychic", "Bug",
  "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy",
];

interface DefensiveCoverageChartProps {
  pokemon: AnalyzedPokemon[];
  speciesKeys?: string[];
  megaStates?: Record<number, boolean>;
}

function effectivenessLabel(mult: number): string {
  if (mult === 0) return "0";
  if (mult === 0.25) return "\u00BCx";
  if (mult === 0.5) return "\u00BDx";
  if (mult === 1) return "\u2022";
  if (mult === 2) return "2\u00D7";
  if (mult === 4) return "4\u00D7";
  return `${mult}x`;
}

function effectivenessCell(mult: number): { bg: string; text: string; ring?: string; style?: React.CSSProperties } {
  if (mult === 0) return { bg: "", text: "", style: { backgroundColor: "var(--cell-immune)", color: "var(--cell-immune-text)" } };
  if (mult <= 0.25) return { bg: "", text: "", style: { backgroundColor: "var(--cell-dse)", color: "var(--cell-dse-text)" } };
  if (mult <= 0.5) return { bg: "", text: "", style: { backgroundColor: "var(--cell-se)", color: "var(--cell-se-text)" } };
  if (mult === 1) return { bg: "", text: "text-text-tertiary", style: { opacity: 0.45 } };
  if (mult === 2) return { bg: "", text: "", style: { backgroundColor: "var(--cell-nve)", color: "var(--cell-nve-text)" } };
  if (mult >= 4) return { bg: "", text: "", ring: "ring-2 ring-red-500/80", style: { backgroundColor: "var(--def-4x)", color: "var(--def-4x-text)" } };
  return { bg: "", text: "" };
}

export interface DefensiveCoverageRow {
  species: string;
  types: PokemonType[];
  profile: Record<PokemonType, number>;
}

export interface DefensiveTeamSummaryEntry {
  type: PokemonType;
  weakCount: number;
  resistCount: number;
  immuneCount: number;
}

export interface DefensiveCoverageData {
  rows: DefensiveCoverageRow[];
  teamSummary: DefensiveTeamSummaryEntry[];
}

/**
 * Derive the entire defensive heatmap from the team alone.
 *
 * Pure and module-level on purpose: one call costs a form resolution per
 * Pokemon (each a `lookupPokemon` pair) plus 18 type-chart lookups each, so
 * the chart memoises a single call keyed on the team. The highlight state is
 * a purely presentational overlay and deliberately never reaches this
 * function — tapping a type header must not rebuild the heatmap.
 */
export function buildDefensiveCoverage(
  pokemon: AnalyzedPokemon[],
  speciesKeys?: string[],
  megaStates?: Record<number, boolean>,
): DefensiveCoverageData {
  const rows = pokemon.map((mon, i) => {
    // Mega Evolution can change both typing and ability, so resolve the form
    // that is actually on screen before building the profile.
    const { types, ability } = resolveEffectiveTyping(
      mon,
      speciesKeys?.[i] ?? mon.parsed.species,
      megaStates?.[i] === true,
    );
    return {
      species: mon.parsed.species,
      types,
      profile: getDefensiveProfile(types, ability),
    };
  });

  // Compute team-wide weakness/resistance summary
  const teamSummary = ALL_TYPES.map((attackType) => {
    let weakCount = 0;
    let resistCount = 0;
    let immuneCount = 0;
    for (const p of rows) {
      const mult = p.profile[attackType];
      if (mult === 0) immuneCount++;
      else if (mult >= 2) weakCount++;
      else if (mult < 1) resistCount++;
    }
    return { type: attackType, weakCount, resistCount, immuneCount };
  });

  return { rows, teamSummary };
}

export function DefensiveCoverageChart({ pokemon, speciesKeys, megaStates }: DefensiveCoverageChartProps) {
  const { t } = useTranslation();
  const [highlightedType, setHighlightedType] = useState<PokemonType | null>(null);

  // Keyed on the team data only — `highlightedType` is absent by design, so a
  // highlight tap re-renders the cells without recomputing any coverage.
  const { rows: profiles, teamSummary } = useMemo(
    () => buildDefensiveCoverage(pokemon, speciesKeys, megaStates),
    [pokemon, speciesKeys, megaStates],
  );

  const blindspots = teamSummary.filter((s) => s.weakCount >= 3 && s.immuneCount === 0);
  const strengths = teamSummary.filter((s) => s.resistCount + s.immuneCount >= 4);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h3 className="text-sm font-semibold uppercase tracking-widest text-text-tertiary mb-1">
          {t.defensiveProfile}
        </h3>
        <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
          {t.defensiveCoverageDesc}
          <span className="inline-flex items-center mx-1 px-1.5 py-0.5 rounded-md text-[10px] font-black ring-2 ring-red-500/80" style={{ backgroundColor: "var(--def-4x)", color: "var(--def-4x-text)" }}>4&times;</span>
          {t.defensiveDescDoubleWeak}
        </p>
      </div>

      {/* Callout badges */}
      {(blindspots.length > 0 || strengths.length > 0) && (
        <div className="flex flex-wrap gap-2">
          {blindspots.map(({ type, weakCount }) => {
            const tc = TYPE_COLORS[type];
            return (
              <span
                key={`blind-${type}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-500/10 border border-red-500/25 text-xs font-bold text-red-700 dark:text-red-400"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
                  <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: tc.bg }} />
                {type}
                <span className="text-red-700 dark:text-red-400/70">&mdash; {t.weakCountBadge.replace("{count}", String(weakCount))}</span>
              </span>
            );
          })}
          {strengths.map(({ type, resistCount, immuneCount }) => {
            const tc = TYPE_COLORS[type];
            return (
              <span
                key={`strong-${type}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs font-bold text-emerald-700 dark:text-emerald-400"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: tc.bg }} />
                {type}
                <span className="text-emerald-700 dark:text-emerald-400/70">&mdash; {t.resistCountBadge.replace("{count}", String(resistCount + immuneCount))}</span>
              </span>
            );
          })}
        </div>
      )}

      {/* Heatmap grid */}
      <div className="overflow-x-auto -mx-2 px-2 scrollbar-none" style={{ touchAction: "pan-x" }}>
        <table className="w-full table-fixed sm:table-auto border-collapse text-center min-w-[57.5rem] sm:min-w-[40rem]">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-background px-1.5 sm:px-2 py-2 text-left text-[10px] sm:text-xs font-bold text-text-tertiary uppercase tracking-wider w-14 sm:w-32">
                {t.pokemonColumnHeader}
              </th>
              {ALL_TYPES.map((type) => {
                const tc = TYPE_COLORS[type];
                return (
                  <th key={type} scope="col" className="px-0.5 py-2">
                    {/* The highlight filter lives on a real <button> inside the
                        header cell (never on the <th> itself) so it is
                        keyboard-operable and exposes its on/off state. */}
                    <button
                      type="button"
                      aria-pressed={highlightedType === type}
                      aria-label={t.highlightTypeColumn.replace("{type}", type)}
                      onClick={() => {
                        hapticLight();
                        setHighlightedType((prev) => (prev === type ? null : type));
                      }}
                      className="flex w-full items-center rounded-md cursor-pointer select-none max-sm:min-h-11"
                    >
                      <span
                        className={`inline-block w-full px-0.5 sm:px-1 py-1 text-[10px] sm:text-[11px] font-bold uppercase rounded-md leading-tight transition-opacity ${highlightedType && highlightedType !== type ? "opacity-50" : ""}`}
                        style={{ backgroundColor: tc.bg, color: tc.text }}
                        title={type}
                      >
                        {type.slice(0, 3)}
                      </span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {profiles.map((p) => (
              <tr key={p.species} className="border-t border-border/30 hover:bg-surface-alt/40 transition-colors">
                <td className="sticky left-0 z-10 bg-background px-1.5 sm:px-2 py-2 text-left text-[10px] sm:text-sm font-bold text-text-primary truncate max-w-[3.5rem] sm:max-w-[8rem]">
                  {p.species}
                </td>
                {ALL_TYPES.map((attackType) => {
                  const mult = p.profile[attackType];
                  const label = effectivenessLabel(mult);
                  const cell = effectivenessCell(mult);
                  const isHighlighted = highlightedType === attackType;
                  const isDimmed = highlightedType !== null && !isHighlighted;
                  return (
                    <td key={attackType} className={`px-0.5 py-1 transition-opacity ${isDimmed ? "opacity-50" : ""}`}>
                      <span
                        className={`inline-flex items-center justify-center w-full h-8 rounded-lg text-[10px] sm:text-xs tabular-nums ${cell.bg} ${cell.text} ${cell.ring ?? ""} ${
                          mult >= 4 ? "font-black text-[11px] sm:text-sm" : mult >= 2 ? "font-extrabold" : "font-bold"
                        } ${isHighlighted ? "ring-2 ring-accent/40" : ""}`}
                        style={cell.style}
                        title={`${attackType} → ${p.species}: ${mult}x`}
                      >
                        {label}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
            {/* Team summary row */}
            <tr className="border-t-2 border-border/60">
              <td className="sticky left-0 z-10 bg-background px-1.5 sm:px-2 py-2 text-left text-[10px] sm:text-xs font-extrabold text-text-tertiary uppercase tracking-tight sm:tracking-wider">
                {t.teamWeakRow}
              </td>
              {teamSummary.map(({ type, weakCount }) => {
                const isHighlighted = highlightedType === type;
                const isDimmed = highlightedType !== null && !isHighlighted;
                return (
                  <td key={type} className={`px-0.5 py-1 transition-opacity ${isDimmed ? "opacity-50" : ""}`}>
                    <span className={`inline-flex items-center justify-center w-full h-8 rounded-md text-[10px] sm:text-xs font-extrabold tabular-nums ${
                      weakCount >= 3
                        ? "bg-red-500/30 text-red-800 dark:text-red-300 ring-1 ring-red-500/40"
                        : weakCount === 2
                          ? "bg-amber-500/20 text-amber-800 dark:text-amber-400"
                          : "text-text-tertiary"
                    } ${isHighlighted ? "ring-2 ring-accent/40" : ""}`}>
                      {weakCount > 0 ? weakCount : "\u2013"}
                    </span>
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-text-secondary">
        <span className="flex items-center gap-1.5">
          <span className="w-7 h-6 rounded-lg ring-2 ring-red-500/80 inline-flex items-center justify-center text-[11px] font-black" style={{ backgroundColor: "var(--def-4x)", color: "var(--def-4x-text)" }}>4&times;</span>
          {t.legendDoubleWeak}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-7 h-6 rounded-lg inline-flex items-center justify-center text-[11px] font-extrabold" style={{ backgroundColor: "var(--cell-nve)", color: "var(--cell-nve-text)" }}>2&times;</span>
          {t.legendWeak}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-7 h-6 rounded-lg inline-flex items-center justify-center text-[11px] font-bold" style={{ backgroundColor: "var(--cell-se)", color: "var(--cell-se-text)" }}>&frac12;</span>
          {t.legendResist}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-7 h-6 rounded-lg inline-flex items-center justify-center text-[11px] font-bold" style={{ backgroundColor: "var(--cell-dse)", color: "var(--cell-dse-text)" }}>&frac14;</span>
          {t.legendDoubleResist}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-7 h-6 rounded-lg inline-flex items-center justify-center text-[11px] font-bold" style={{ backgroundColor: "var(--cell-immune)", color: "var(--cell-immune-text)" }}>0</span>
          {t.legendImmune}
        </span>
      </div>
    </div>
  );
}
