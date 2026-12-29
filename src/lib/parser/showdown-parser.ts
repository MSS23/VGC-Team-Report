import type { ParsedPokemon, ParsedTeam, PokemonType, StatSpread, TeraType } from "@/lib/types/pokemon";
import { isSpFormSpread } from "@/lib/analysis/stat-calculator";
import { isChampionsFormat } from "@/lib/data/tags";
import { isTitleLine, namesPokemon, pasteBlocks, pasteLines, spreadField, splitItem } from "@/lib/parser/paste-lines";

const POKEMON_TYPES: PokemonType[] = [
  "Normal", "Fire", "Water", "Electric", "Grass", "Ice",
  "Fighting", "Poison", "Ground", "Flying", "Psychic", "Bug",
  "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy",
];

// Stellar is a legal Tera type but not a defensive typing, so it is accepted
// here while staying out of `PokemonType` (VGC-294).
const TERA_TYPES: TeraType[] = [...POKEMON_TYPES, "Stellar"];

function defaultEvs(): StatSpread {
  return { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
}

function defaultIvs(): StatSpread {
  return { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
}

function parseStatLine(line: string): Partial<StatSpread> {
  const stats: Partial<StatSpread> = {};
  const statMap: Record<string, keyof StatSpread> = {
    hp: "hp", atk: "atk", def: "def", spa: "spa", spd: "spd", spe: "spe",
  };
  const parts = line.split("/").map(s => s.trim());
  for (const part of parts) {
    // Case-insensitive matching with flexible whitespace
    const match = part.match(/^(\d+)\s*(HP|Atk|Def|SpA|SpD|Spe)$/i);
    if (match) {
      const value = parseInt(match[1], 10);
      const key = statMap[match[2].toLowerCase()];
      if (key) stats[key] = value;
    }
  }
  return stats;
}

/**
 * Split `Nickname (Species)`. The species is all text from the first ` (` after
 * the last earlier `)`. A regex for this takes quadratic time on a long run of
 * spaces or open brackets, and the server parses pastes that strangers saved.
 */
function splitNickname(name: string): { nickname: string; species: string } | null {
  const text = name.trimEnd();
  const end = text.length - 1;
  if (text[end] !== ")") return null;
  for (let at = text.indexOf("(", text.lastIndexOf(")", end - 1) + 1); at >= 0 && at < end - 1; at = text.indexOf("(", at + 1)) {
    if (at >= 2 && /\s/.test(text[at - 1])) return { nickname: text.slice(0, at).trim(), species: text.slice(at + 1, end).trim() };
  }
  return null;
}

type StatForm = NonNullable<ParsedPokemon["statForm"]>;

/**
 * `statForm` is passed in when the caller knows the unit (the regulation was
 * supplied). When it is undefined the unit is inferred from the spread's
 * shape, exactly as before — see `isSpFormSpread` (VGC-291).
 */
function parsePokemonBlock(
  lines: string[],
  statForm?: StatForm
): { pokemon: ParsedPokemon; warnings: string[] } {
  const warnings: string[] = [];

  if (lines.length === 0) {
    return {
      pokemon: {
        species: "Unknown",
        nickname: null,
        gender: null,
        item: null,
        ability: null,
        level: 50,
        teraType: null,
        shiny: false,
        evs: defaultEvs(),
        ivs: defaultIvs(),
        nature: "Serious",
        moves: [],
        statForm: statForm ?? "ev",
      },
      warnings: ["Empty Pokemon block"],
    };
  }

  // Parse first line: Nickname (Species) (G) @ Item
  // or: Species (G) @ Item
  // or: Species @ Item
  let species = "";
  let nickname: string | null = null;
  let gender: "M" | "F" | null = null;
  const { name, item } = splitItem(lines[0]);
  let namePart = name;

  // Check for gender at end: (M) or (F)
  const genderMatch = namePart.match(/(?<!\s)\s*\(([MF])\)$/);
  if (genderMatch) {
    gender = genderMatch[1] as "M" | "F";
    namePart = namePart.slice(0, genderMatch.index).trim();
  }

  // Check for species in parentheses: Nickname (Species)
  const nicknamed = splitNickname(namePart);
  nickname = nicknamed?.nickname ?? null;
  species = nicknamed?.species ?? namePart.trim();

  // Parse remaining lines
  let explicitSp = false;
  let ability: string | null = null;
  const level = 50;
  let teraType: TeraType | null = null;
  let shiny = false;
  const evs = defaultEvs();
  const ivs = defaultIvs();
  let nature: string | null = null;
  const moves: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cleanLine = lines[i];
    const field = spreadField(cleanLine);

    if (/^Ability:\s*/i.test(cleanLine)) {
      ability = cleanLine.replace(/^Ability:\s*/i, "").trim();
    } else if (/^Level:\s*/i.test(cleanLine)) {
      // VGC is always level 50 — ignore any parsed level
    } else if (/^Tera Type:\s*/i.test(cleanLine)) {
      const tt = cleanLine.replace(/^Tera Type:\s*/i, "").trim();
      if (TERA_TYPES.includes(tt as TeraType)) {
        teraType = tt as TeraType;
      }
    } else if (/^Shiny:\s*/i.test(cleanLine)) {
      shiny = cleanLine.replace(/^Shiny:\s*/i, "").trim().toLowerCase() === "yes";
    } else if (field === "evs") {
      explicitSp = !/^EVs/i.test(cleanLine);
      const parsed = parseStatLine(cleanLine.slice(cleanLine.indexOf(":") + 1).trim());
      Object.assign(evs, parsed);
    } else if (field === "ivs") {
      const parsed = parseStatLine(cleanLine.slice(cleanLine.indexOf(":") + 1).trim());
      Object.assign(ivs, parsed);
    } else if (field === "nature") {
      nature = cleanLine.replace(/\s*Nature(?!\w).*$/i, "").trim();
    } else if (cleanLine.startsWith("- ")) {
      moves.push(cleanLine.slice(2).trim());
    }
  }

  // Validation — the hard game cap is 510, but only 508 are actually usable
  // (the last 2 EVs in a 252 allocation provide no stat boost). We warn on
  // anything over 510 here; the UI treats 508 as the "optimized" target and
  // Champions (Reg M-A) suppresses the EV-total warning entirely since SP is
  // the real constraint in that format.
  const evTotal = Object.values(evs).reduce((a, b) => a + b, 0);
  if (evTotal > 510) {
    warnings.push(`${species}: EV total ${evTotal} exceeds maximum of 510`);
  }
  if (moves.length === 0) {
    warnings.push(`${species}: No moves found`);
  }
  if (!ability) {
    warnings.push(`${species}: No ability specified`);
  }

  return {
    pokemon: {
      species,
      nickname,
      gender,
      item,
      ability,
      level,
      teraType,
      shiny,
      evs,
      ivs,
      nature: nature ?? "Serious",
      ...(nature === null && { natureOmitted: true }),
      moves,
      statForm: explicitSp ? "sp" : statForm ?? (isSpFormSpread(evs) ? "sp" : "ev"),
      ...(explicitSp && { explicitSp: true }),
    },
    warnings,
  };
}

/**
 * Parse a Showdown paste into a team.
 *
 * `options.regulation` is optional. When given, it decides the stat unit
 * authoritatively (a Champions regulation means SP, anything else means
 * EVs) and every Pokemon gets that `statForm`. When omitted, the unit is
 * inferred per Pokemon from the spread's shape, which is what every caller
 * got before this option existed — so the one-argument call is unchanged
 * (VGC-291).
 */
export function parseShowdownPaste(
  paste: string,
  options?: { regulation?: string }
): ParsedTeam {
  const team = parseEveryPokemon(paste, options);
  return { ...team, pokemon: team.pokemon.slice(0, 6) };
}

/** `parseShowdownPaste` without the limit of six, for callers that must see a seventh Pokemon. */
export function parseEveryPokemon(
  paste: string,
  options?: { regulation?: string }
): ParsedTeam {
  // An empty/absent regulation is "not supplied" — fall through to inference
  // rather than silently declaring the spread to be in EV units.
  const statForm: StatForm | undefined = !options?.regulation
    ? undefined
    : isChampionsFormat(options.regulation)
      ? "sp"
      : "ev";

  const allWarnings: string[] = [];

  // Check for team name header: === [format] Team Name === or === Team Name ===
  const title = pasteLines(paste).find((line) => isTitleLine(line) && line.length > "======".length);
  const teamName = title?.slice(3, -3).replace(/^\s*\[[^\]]*\](?=.)/, "").trim() || undefined;

  const blocks = pasteBlocks(paste);

  if (blocks.length === 0) {
    return { pokemon: [], warnings: ["No Pokemon found in paste"], teamName };
  }

  const pokemon: ParsedPokemon[] = [];

  for (const block of blocks) {
    if (!namesPokemon(block[0])) {
      allWarnings.push("Skipped part of the paste: it does not start with a Pokémon name");
      continue;
    }
    const { pokemon: parsed, warnings } = parsePokemonBlock(block, statForm);
    if (parsed.species !== "Unknown") {
      pokemon.push(parsed);
      allWarnings.push(...warnings);
    }
  }

  if (pokemon.length === 0) {
    allWarnings.push("No valid Pokemon could be parsed");
  } else if (pokemon.length > 6) {
    allWarnings.push(`Found ${pokemon.length} Pokemon, but a VGC team has 6. Showing first 6.`);
  }

  return { pokemon, warnings: allWarnings, teamName };
}
