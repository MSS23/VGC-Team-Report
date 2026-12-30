"use client";

import { useId, useMemo, useState } from "react";
import type { ParsedPokemon, StatName } from "@/lib/types/pokemon";
import type { CalcCategory } from "@/hooks/useDamageCalcs";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { isChampionsFormat } from "@/lib/data/tags";
import { CALC_BENCHMARKS } from "@/lib/analysis/calc-benchmarks";
import { attackingMoves, calculateReportDamage, withMegaForm, type DamageOptions } from "@/lib/analysis/damage-calculator";
import { convertToChampionsSp } from "@/lib/analysis/stat-calculator";
import { getMegaEntryFromSpecies } from "@/lib/utils/mega-detect";

const STAT_NAMES: Record<StatName, string> = { hp: "HP", atk: "Atk", def: "Def", spa: "SpA", spd: "SpD", spe: "Spe" };
const speciesName = ({ species }: ParsedPokemon) => getMegaEntryFromSpecies(species)?.displayName ?? species;

const control = "w-full min-h-11 rounded-lg border border-border bg-surface px-3 py-2 text-base text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

interface Props {
  pokemon: ParsedPokemon;
  team: ParsedPokemon[];
  regulation?: string;
  onAddCalc: (text: string, category: CalcCategory) => void;
}

export default function InlineDamageCalculator({ pokemon, team, regulation, onAddCalc }: Props) {
  const id = useId();
  const [opponentKey, setOpponentKey] = useState("preset:0");
  const [paste, setPaste] = useState("");
  const [direction, setDirection] = useState<"offensive" | "defensive">("offensive");
  const [move, setMove] = useState("");
  const [ownTera, setOwnTera] = useState(false);
  const [opponentTera, setOpponentTera] = useState(false);
  const [weather, setWeather] = useState("");
  const [terrain, setTerrain] = useState("");
  const [screen, setScreen] = useState(false);
  const [savedDescription, setSavedDescription] = useState("");
  const imported = useMemo(() => parseShowdownPaste(paste), [paste]);
  const [source, index] = opponentKey.split(":");
  const chosen: ParsedPokemon | undefined = (source === "paste" ? imported.pokemon : source === "team" ? team : CALC_BENCHMARKS)[Number(index)];
  const opponent = useMemo(() => chosen && withMegaForm(chosen, regulation), [chosen, regulation]);
  const attacker = direction === "offensive" ? pokemon : opponent;
  const defender = direction === "offensive" ? opponent : pokemon;
  const moves = useMemo(() => attackingMoves(attacker?.moves ?? [], regulation), [attacker, regulation]);
  const selectedMove = moves.includes(move) ? move : moves[0] ?? "";
  const champions = isChampionsFormat(regulation);
  const investment = opponent && Object.entries(champions ? convertToChampionsSp(opponent.evs, opponent.explicitSp) : opponent.evs)
    .filter(([, value]) => value > 0)
    .map(([stat, value]) => `${value} ${STAT_NAMES[stat as StatName]}`)
    .join(" / ");
  const outcome = useMemo(() => {
    if (!attacker || !defender) return { error: "Paste one opponent's Showdown set to calculate damage." };
    if (source === "paste" && imported.pokemon.length !== 1) return { error: "Paste exactly one opponent's set." };
    if (!selectedMove) return { error: `${speciesName(attacker)} has no move that deals damage.` };
    try {
      return { result: calculateReportDamage(attacker, defender, selectedMove, {
        regulation,
        attackerTera: direction === "offensive" ? ownTera : opponentTera,
        defenderTera: direction === "offensive" ? opponentTera : ownTera,
        field: {
          weather: (weather || undefined) as NonNullable<DamageOptions["field"]>["weather"],
          terrain: (terrain || undefined) as NonNullable<DamageOptions["field"]>["terrain"],
          defenderSide: { isReflect: screen, isLightScreen: screen },
        },
      }) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Could not calculate this matchup." };
    }
  }, [attacker, defender, selectedMove, regulation, direction, ownTera, opponentTera, weather, terrain, screen, source, imported.pokemon.length]);
  const result = outcome.result;
  const isSaved = result?.description === savedDescription;

  return (
    <section aria-label="Inline damage calculator" className="space-y-4 rounded-xl border border-border bg-surface-alt p-4">
      <h4 className="text-base font-bold">Damage calculator</h4>
      <p className="text-base text-text-secondary">Level 50 doubles. Your current set and displayed form are loaded automatically.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label htmlFor={`${id}-direction`} className="space-y-1 text-sm text-text-secondary">
          <span>Calculation</span>
          <select id={`${id}-direction`} className={control} value={direction} onChange={(e) => { setDirection(e.target.value as typeof direction); setMove(""); }}>
            <option value="offensive">{speciesName(pokemon)} attacks</option>
            <option value="defensive">{speciesName(pokemon)} defends</option>
          </select>
        </label>
        <label htmlFor={`${id}-opponent`} className="space-y-1 text-sm text-text-secondary">
          <span>Opponent set</span>
          <select id={`${id}-opponent`} className={control} value={opponentKey} onChange={(e) => setOpponentKey(e.target.value)}>
            <optgroup label="Example benchmarks">
              {CALC_BENCHMARKS.map((p, i) => <option key={i} value={`preset:${i}`}>{p.species} @ {p.item}</option>)}
            </optgroup>
            <optgroup label="From this report">
              {team.map((p, i) => <option key={i} value={`team:${i}`}>{speciesName(withMegaForm(p, regulation))} (slot {i + 1})</option>)}
            </optgroup>
            <option value="paste:0">Paste an opponent set</option>
          </select>
        </label>
      </div>
      {source === "paste" && <label htmlFor={`${id}-paste`} className="block space-y-1 text-sm text-text-secondary">
        <span>Opponent Showdown set</span>
        <textarea id={`${id}-paste`} className={`${control} min-h-32 font-mono`} value={paste} onChange={(e) => setPaste(e.target.value)} />
      </label>}
      {opponent && <p className="text-base text-text-secondary">Opponent: {speciesName(opponent)}, {opponent.nature}, {opponent.item ?? "no item"}, {opponent.ability ?? "default ability"}. {champions ? "SP" : "EVs"}: {investment || "none"}.</p>}
      <label htmlFor={`${id}-move`} className="block space-y-1 text-sm text-text-secondary">
        <span>Attacking move</span>
        <select id={`${id}-move`} className={control} value={selectedMove} disabled={moves.length === 0} onChange={(e) => setMove(e.target.value)}>
          {moves.map((name) => <option key={name}>{name}</option>)}
        </select>
        {moves.length < (attacker?.moves.length ?? 0) && <span className="block">Status moves deal no damage, so they are not listed.</span>}
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label htmlFor={`${id}-weather`} className="space-y-1 text-sm text-text-secondary">
          <span>Weather</span>
          <select id={`${id}-weather`} className={control} value={weather} onChange={(e) => setWeather(e.target.value)}>
            <option value="">None</option>{["Sun", "Rain", "Sand", "Snow"].map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label htmlFor={`${id}-terrain`} className="space-y-1 text-sm text-text-secondary">
          <span>Terrain</span>
          <select id={`${id}-terrain`} className={control} value={terrain} onChange={(e) => setTerrain(e.target.value)}>
            <option value="">None</option>{["Electric", "Grassy", "Psychic", "Misty"].map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        {!champions && <>
          <label className="flex min-h-11 cursor-pointer items-center gap-2"><input type="checkbox" checked={ownTera} disabled={!pokemon.teraType} onChange={(e) => setOwnTera(e.target.checked)} className="accent-accent focus-visible:ring-2 focus-visible:ring-accent" />Your Tera ({pokemon.teraType ?? "not set"})</label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2"><input type="checkbox" checked={opponentTera} disabled={!opponent?.teraType} onChange={(e) => setOpponentTera(e.target.checked)} className="accent-accent focus-visible:ring-2 focus-visible:ring-accent" />Opponent Tera ({opponent?.teraType ?? "not set"})</label>
        </>}
        <label className="flex min-h-11 cursor-pointer items-center gap-2"><input type="checkbox" checked={screen} onChange={(e) => setScreen(e.target.checked)} className="accent-accent focus-visible:ring-2 focus-visible:ring-accent" />Defender has screens</label>
      </div>
      <p className="text-base text-text-secondary">Full HP, no stat boosts or status conditions. Set weather and terrain for the battle you want to check.</p>
      <div aria-live="polite" className="space-y-2">
        {outcome.error && <p role="alert" className="border-l-2 border-danger pl-3 text-sm text-text-primary">{outcome.error}</p>}
        {result && <>
          <p className="text-lg font-bold tabular-nums">{result.min}–{result.max} HP ({result.minPercent}–{result.maxPercent}%)</p>
          <p className="text-sm font-semibold">{result.survival}</p>
          <p className="text-sm text-text-secondary">{result.description}</p>
        </>}
      </div>
      <button type="button" disabled={!result || isSaved} onClick={() => { if (result) { onAddCalc(result.description, direction); setSavedDescription(result.description); } }} className="min-h-11 rounded-lg bg-text-primary px-4 py-2 font-bold text-background cursor-pointer hover:brightness-110 active:brightness-90 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">
        {isSaved ? "Saved to report" : "Save this calculation"}
      </button>
      <a href="https://github.com/smogon/damage-calc" target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-sm text-text-secondary underline focus-visible:ring-2 focus-visible:ring-accent">Powered by the Smogon damage calculator</a>
    </section>
  );
}
