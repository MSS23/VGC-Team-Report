import { calculate, Field, Generations, Move, Pokemon, toID } from "@smogon/calc";
import type { State } from "@smogon/calc";
import type { ParsedPokemon } from "@/lib/types/pokemon";
import { isChampionsFormat } from "@/lib/data/tags";
import { detectMegaFromItem, isMegaForm } from "@/lib/utils/mega-detect";
import { convertToChampionsSp } from "./stat-calculator";

export interface DamageOptions {
  regulation?: string;
  attackerTera?: boolean;
  defenderTera?: boolean;
  field?: Partial<State.Field>;
}

const generation = (regulation?: string) => Generations.get(isChampionsFormat(regulation) ? 0 : 9);

/** Forms that the report and the calculator spell differently. */
const CALC_SPECIES: Record<string, string> = {
  // Blade attack stats and Shield defences: Stance Change switches between them.
  aegislash: "aegislashboth",
  meowsticmega: "meowsticmmega",
  tatsugiricurly: "tatsugiri",
};

// Wrong damage is worse than none: anything the calculator does not know stops the calculation.
const unsupported = (name: string) => new Error(`${name} is not supported by the damage calculator in this format, so no damage is shown.`);

/** A holder of its own Mega Stone, as the Mega that it becomes. Only Champions has Mega Evolution. */
export function withMegaForm(parsed: ParsedPokemon, regulation?: string): ParsedPokemon {
  if (!isChampionsFormat(regulation) || isMegaForm(parsed.species)) return parsed;
  const mega = detectMegaFromItem(parsed.item, parsed.species);
  return mega ? { ...parsed, species: mega.dataKey, ability: mega.ability } : parsed;
}

/** Status moves deal no damage, so they are not offered as an attack. Unknown moves stay, and explain themselves. */
export function attackingMoves(moves: string[], regulation?: string): string[] {
  const gen = generation(regulation);
  return moves.filter((move) => gen.moves.get(toID(move))?.category !== "Status");
}

export function createCalcPokemon(parsed: ParsedPokemon, regulation?: string, tera = false): Pokemon {
  const champions = isChampionsFormat(regulation);
  const gen = generation(regulation);
  const id = toID(parsed.species);
  const species = gen.species.get(toID(CALC_SPECIES[id] ?? id));
  if (!species) throw unsupported(parsed.species);
  if (!gen.natures.get(toID(parsed.nature))) throw unsupported(`The nature ${parsed.nature}`);
  if (parsed.ability && !gen.abilities.get(toID(parsed.ability))) throw unsupported(`The ability ${parsed.ability}`);
  if (parsed.item && !gen.items.get(toID(parsed.item))) throw unsupported(`The item ${parsed.item}`);
  return new Pokemon(gen, species.name, {
    level: 50,
    nature: parsed.nature,
    ability: parsed.ability ?? undefined,
    // Slow Start lasts for the first five turns, so full-power Regigigas would be misleading. The description names it.
    abilityOn: toID(parsed.ability ?? "") === "slowstart",
    item: parsed.item ?? undefined,
    ivs: { ...parsed.ivs },
    // The calculator's Champions generation takes SP in its evs field.
    evs: champions ? convertToChampionsSp(parsed.evs, parsed.explicitSp) : { ...parsed.evs },
    teraType: !champions && tera ? parsed.teraType ?? undefined : undefined,
  });
}

/** "32+ Atk" of the engine is 32 SP in Champions and reads as 32 EVs without the unit. */
const withSpUnit = (description: string) => description.replace(/\b(\d+[+-]?) (?=(?:HP|Atk|Def|SpA|SpD|Spe)\b)/g, "$1 SP ");

export function calculateReportDamage(attacker: ParsedPokemon, defender: ParsedPokemon, moveName: string, options: DamageOptions = {}) {
  const champions = isChampionsFormat(options.regulation);
  const gen = generation(options.regulation);
  const moveData = gen.moves.get(toID(moveName));
  if (!moveData) throw unsupported(`The move ${moveName}`);
  if (moveData.category === "Status") throw new Error(`${moveName} does not deal direct damage.`);
  const attack = createCalcPokemon(attacker, options.regulation, options.attackerTera);
  const defend = createCalcPokemon(defender, options.regulation, options.defenderTera);
  const move = new Move(gen, moveData.name, { ability: attack.ability, item: attack.item });
  const result = calculate(gen, attack, defend, move, new Field({ gameType: "Doubles", ...options.field }));
  const [min, max] = result.range();
  const hp = result.defender.maxHP();
  const description = max === 0
    ? `${attack.name} ${moveName} vs. ${defend.name}: 0 (0%) — immune`
    : result.desc();
  return {
    min, max, hp,
    minPercent: Math.floor(min / hp * 1000) / 10,
    maxPercent: Math.floor(max / hp * 1000) / 10,
    description: champions ? withSpUnit(description) : description,
    survival: max < hp ? "Survives every damage roll from full HP" : min >= hp ? "Guaranteed KO from full HP" : "A KO is possible from full HP",
  };
}
