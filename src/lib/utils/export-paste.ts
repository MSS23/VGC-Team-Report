import type { ParsedPokemon } from "@/lib/types/pokemon";
import type { StatName } from "@/lib/types/pokemon";
import { isChampionsFormat } from "@/lib/data/tags";

const STAT_LABELS: Record<StatName, string> = {
  hp: "HP", atk: "Atk", def: "Def", spa: "SpA", spd: "SpD", spe: "Spe",
};

const STAT_ORDER: StatName[] = ["hp", "atk", "def", "spa", "spd", "spe"];

function formatStatLine(prefix: string, stats: Record<StatName, number>, defaultVal: number): string | null {
  const parts: string[] = [];
  for (const stat of STAT_ORDER) {
    if (stats[stat] !== defaultVal) {
      parts.push(`${stats[stat]} ${STAT_LABELS[stat]}`);
    }
  }
  return parts.length > 0 ? `${prefix}: ${parts.join(" / ")}` : null;
}

export function pokemonToShowdown(mon: ParsedPokemon): string {
  const lines: string[] = [];

  // Line 1: Species/nickname + gender + item
  let line1 = "";
  if (mon.nickname) {
    line1 = `${mon.nickname} (${mon.species})`;
  } else {
    line1 = mon.species;
  }
  if (mon.gender) {
    line1 += ` (${mon.gender})`;
  }
  if (mon.item) {
    line1 += ` @ ${mon.item}`;
  }
  lines.push(line1);

  // Ability
  if (mon.ability) {
    lines.push(`Ability: ${mon.ability}`);
  }

  // Level (only if not default 50)
  if (mon.level !== 50) {
    lines.push(`Level: ${mon.level}`);
  }

  // Shiny
  if (mon.shiny) {
    lines.push("Shiny: Yes");
  }

  // Tera Type
  if (mon.teraType) {
    lines.push(`Tera Type: ${mon.teraType}`);
  }

  // EVs
  const evLine = formatStatLine("EVs", mon.evs, 0);
  if (evLine) lines.push(evLine);

  // Nature (without one in the paste, `nature` is only the parser's default)
  if (!mon.natureOmitted) lines.push(`${mon.nature} Nature`);

  // IVs (only non-default)
  const ivLine = formatStatLine("IVs", mon.ivs, 31);
  if (ivLine) lines.push(ivLine);

  // Moves
  for (const move of mon.moves) {
    lines.push(`- ${move}`);
  }

  return lines.join("\n");
}

export function teamToShowdown(pokemon: ParsedPokemon[]): string {
  return pokemon.map(pokemonToShowdown).join("\n\n");
}

/**
 * Open Team Sheet format — what is visible to your opponent at the start of
 * a match. Species, item, ability, Tera Type, level (if non-default), and
 * moves are visible; EVs, IVs, and nature are hidden.
 */
function pokemonToOpenSheet(mon: ParsedPokemon): string {
  const lines: string[] = [];

  let line1 = "";
  if (mon.nickname) {
    line1 = `${mon.nickname} (${mon.species})`;
  } else {
    line1 = mon.species;
  }
  if (mon.gender) {
    line1 += ` (${mon.gender})`;
  }
  if (mon.item) {
    line1 += ` @ ${mon.item}`;
  }
  lines.push(line1);

  if (mon.ability) {
    lines.push(`Ability: ${mon.ability}`);
  }

  if (mon.level !== 50) {
    lines.push(`Level: ${mon.level}`);
  }

  if (mon.shiny) {
    lines.push("Shiny: Yes");
  }

  if (mon.teraType) {
    lines.push(`Tera Type: ${mon.teraType}`);
  }

  for (const move of mon.moves) {
    lines.push(`- ${move}`);
  }

  return lines.join("\n");
}

/** The team as an open sheet shows it: Champions has no Terastallization, so a pasted Tera Type is dropped. */
export function openSheetTeam(pokemon: ParsedPokemon[], regulation?: string): ParsedPokemon[] {
  return isChampionsFormat(regulation) ? pokemon.map((mon) => ({ ...mon, teraType: null })) : pokemon;
}

export function teamToOpenSheet(pokemon: ParsedPokemon[], regulation?: string): string {
  return openSheetTeam(pokemon, regulation).map(pokemonToOpenSheet).join("\n\n");
}
