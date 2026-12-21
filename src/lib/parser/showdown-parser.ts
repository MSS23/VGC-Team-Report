import type { ParsedPokemon, ParsedTeam, PokemonType, StatSpread, TeraType } from "@/lib/types/pokemon";
import { isSpFormSpread } from "@/lib/analysis/stat-calculator";
import { isChampionsFormat } from "@/lib/data/tags";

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

/**
 * Lines a Showdown / PokePaste export legitimately contains that this parser
 * deliberately does not use. Ignoring them is intentional, so they must never
 * produce a warning — only genuinely unreadable input warns.
 *
 * `Level:` is handled by its own branch below (VGC is always level 50, so a
 * pasted Level line is ignored by design) and so never reaches the
 * unreadable-line check; it is listed here anyway so the full set of
 * deliberate ignores is visible in one place.
 */
const IGNORED_LINE_RE =
  /^(?:Level|Happiness|Friendship|Poke\s?ball|Ball|Gigantamax|Dynamax Level|Hidden Power|Gender)\s*:/i;

/** Longest snippet of the user's own text quoted back in a warning. */
const MAX_QUOTED_LENGTH = 60;

/** How many unreadable lines in one block get their own warning before they are summarized. */
const MAX_LINE_WARNINGS = 3;

/** Quote a slice of the paste back to the user, flattened and length-capped. */
function quoteInput(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > MAX_QUOTED_LENGTH ? `${flat.slice(0, MAX_QUOTED_LENGTH - 1)}\u2026` : flat;
}

/**
 * Parse an `EVs:`/`SPs:`/`IVs:` value list. Any `/`-separated chunk that does
 * not read as `<number> <stat>` is returned in `unreadable` so the caller can
 * tell the user which points were thrown away, instead of the spread quietly
 * coming back short.
 */
function parseStatLine(line: string): { stats: Partial<StatSpread>; unreadable: string[] } {
  const stats: Partial<StatSpread> = {};
  const unreadable: string[] = [];
  const statMap: Record<string, keyof StatSpread> = {
    hp: "hp", atk: "atk", def: "def", spa: "spa", spd: "spd", spe: "spe",
  };
  // Normalize non-breaking spaces and other Unicode whitespace to regular spaces
  const cleaned = line.replace(/[\u00a0\u2000-\u200b\u202f\u205f\u3000]/g, " ");
  const parts = cleaned.split("/").map(s => s.trim());
  for (const part of parts) {
    // An empty chunk is just a stray/trailing separator, not lost data.
    if (!part) continue;
    // Case-insensitive matching with flexible whitespace
    const match = part.match(/^(\d+)\s+(HP|Atk|Def|SpA|SpD|Spe)$/i);
    if (match) {
      const value = parseInt(match[1], 10);
      const key = statMap[match[2].toLowerCase()];
      if (key) stats[key] = value;
    } else {
      unreadable.push(part);
    }
  }
  return { stats, unreadable };
}

type StatForm = NonNullable<ParsedPokemon["statForm"]>;

/**
 * `statForm` is passed in when the caller knows the unit (the regulation was
 * supplied). When it is undefined the unit is inferred from the spread's
 * shape, exactly as before — see `isSpFormSpread` (VGC-291).
 */
function parsePokemonBlock(
  block: string,
  statForm?: StatForm
): { pokemon: ParsedPokemon; warnings: string[] } {
  const lines = block.split("\n").map(l => l.trim()).filter(Boolean);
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
      warnings: ["A block of the paste was empty, so no Pokemon was read from it."],
    };
  }

  // Parse first line: Nickname (Species) (G) @ Item
  // or: Species (G) @ Item
  // or: Species @ Item
  const firstLine = lines[0];
  let species = "";
  let nickname: string | null = null;
  let gender: "M" | "F" | null = null;
  let item: string | null = null;

  // Split by @ for item
  const atSplit = firstLine.split(" @ ");
  let namePart = atSplit[0].trim();
  if (atSplit.length > 1) {
    item = atSplit.slice(1).join(" @ ").trim();
  }

  // Check for gender at end: (M) or (F)
  const genderMatch = namePart.match(/\s+\(([MF])\)\s*$/);
  if (genderMatch) {
    gender = genderMatch[1] as "M" | "F";
    namePart = namePart.slice(0, genderMatch.index).trim();
  }

  // Check for species in parentheses: Nickname (Species)
  const speciesMatch = namePart.match(/^(.+?)\s+\(([^)]+)\)\s*$/);
  if (speciesMatch) {
    nickname = speciesMatch[1].trim();
    species = speciesMatch[2].trim();
  } else {
    species = namePart.trim();
  }

  // Parse remaining lines
  let explicitSp = false;
  let ability: string | null = null;
  const level = 50;
  let teraType: TeraType | null = null;
  let shiny = false;
  const evs = defaultEvs();
  const ivs = defaultIvs();
  let nature = "Serious";
  const moves: string[] = [];

  // Input this block contained but could not read. Collected while scanning so
  // the warnings can name the Pokemon they belong to, and so they are reported
  // instead of being dropped on the floor.
  const unreadableLines: string[] = [];
  const unreadableStats: Array<{ label: string; text: string }> = [];
  let unreadableTera: string | null = null;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    // Normalize non-breaking spaces for matching
    const cleanLine = line.replace(/[\u00a0]/g, " ");

    if (/^Ability:\s*/i.test(cleanLine)) {
      ability = cleanLine.replace(/^Ability:\s*/i, "").trim();
    } else if (/^Level:\s*/i.test(cleanLine)) {
      // VGC is always level 50 — ignore any parsed level
    } else if (/^Tera Type:\s*/i.test(cleanLine)) {
      const tt = cleanLine.replace(/^Tera Type:\s*/i, "").trim();
      if (TERA_TYPES.includes(tt as TeraType)) {
        teraType = tt as TeraType;
      } else if (tt) {
        unreadableTera = tt;
      }
    } else if (/^Shiny:\s*/i.test(cleanLine)) {
      shiny = cleanLine.replace(/^Shiny:\s*/i, "").trim().toLowerCase() === "yes";
    } else if (/^(EVs|SPs?|Stat Points):/i.test(cleanLine)) {
      explicitSp = !/^EVs:/i.test(cleanLine);
      // Echo the user's own label ("EVs", "SPs", "Stat Points") back in any warning.
      const statLabel = cleanLine.slice(0, cleanLine.indexOf(":")).trim();
      const parsed = parseStatLine(cleanLine.slice(cleanLine.indexOf(":") + 1).trim());
      Object.assign(evs, parsed.stats);
      for (const text of parsed.unreadable) unreadableStats.push({ label: statLabel, text });
    } else if (/^IVs:\s*/i.test(cleanLine)) {
      const parsed = parseStatLine(cleanLine.replace(/^IVs:\s*/i, "").trim());
      Object.assign(ivs, parsed.stats);
      for (const text of parsed.unreadable) unreadableStats.push({ label: "IVs", text });
    } else if (/Nature\s*$/i.test(cleanLine)) {
      nature = cleanLine.replace(/\s*Nature\s*$/i, "").trim();
    } else if (cleanLine.startsWith("- ")) {
      moves.push(cleanLine.slice(2).trim());
    } else if (!IGNORED_LINE_RE.test(cleanLine)) {
      // Not a line we recognise and not one we ignore on purpose: the user
      // wrote something that did not make it into the report.
      unreadableLines.push(cleanLine);
    }
  }

  // Report whatever this block contained but we could not read. Parsing stays
  // lenient — everything above is still kept — but the user is told which of
  // their own lines did not make it in, instead of the report quietly coming
  // back missing a Tera type, a move or part of a spread.
  const subject = species || "This Pokemon";
  if (unreadableTera) {
    warnings.push(`${subject}: "${quoteInput(unreadableTera)}" is not a Tera type, so no Tera type was set.`);
  }
  for (const { label, text } of unreadableStats) {
    warnings.push(`${subject}: could not read "${quoteInput(text)}" on the ${label} line, so those points were ignored.`);
  }
  for (const text of unreadableLines.slice(0, MAX_LINE_WARNINGS)) {
    warnings.push(`${subject}: could not read the line "${quoteInput(text)}", so it was ignored.`);
  }
  if (unreadableLines.length > MAX_LINE_WARNINGS) {
    warnings.push(
      `${subject}: ${unreadableLines.length - MAX_LINE_WARNINGS} more line(s) in this Pokemon could not be read and were ignored.`
    );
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
      nature,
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
  // An empty/absent regulation is "not supplied" — fall through to inference
  // rather than silently declaring the spread to be in EV units.
  const statForm: StatForm | undefined = !options?.regulation
    ? undefined
    : isChampionsFormat(options.regulation)
      ? "sp"
      : "ev";

  const allWarnings: string[] = [];
  let teamName: string | undefined;

  // Normalize all line endings: \r\n → \n, bare \r → \n
  const normalized = paste.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // Check for team name header: === [format] Team Name === or === Team Name ===
  const headerMatch = normalized.match(/^===\s*(?:\[[^\]]*\]\s*)?(.+?)\s*===\s*$/m);
  if (headerMatch) {
    const name = headerMatch[1].trim();
    if (name) teamName = name;
  }

  // Strip header lines BEFORE splitting into blocks. The old per-block filter
  // only matched a header that was its own block — a header directly followed
  // by a Pokemon (no blank line) became that block's first line and was
  // parsed as the species, silently eating the real first Pokemon.
  const withoutHeaders = normalized.replace(/^===.*===[ \t]*$/gm, "");

  // Split into Pokemon blocks (double newline separated)
  const blocks = withoutHeaders
    .split(/\n\s*\n/)
    .map(b => b.trim())
    .filter(Boolean);

  if (blocks.length === 0) {
    return { pokemon: [], warnings: ["No Pokemon found in paste"], teamName };
  }

  const pokemon: ParsedPokemon[] = [];

  for (const block of blocks) {
    const { pokemon: parsed, warnings } = parsePokemonBlock(block, statForm);
    allWarnings.push(...warnings);
    if (parsed.species === "Unknown") {
      // This block produced no readable species, so it is not added to the
      // team. It used to be dropped together with its warnings, which left the
      // user with a quietly shorter team and nothing to explain it.
      const firstLine = block.split("\n").map(l => l.trim()).find(Boolean) ?? "";
      allWarnings.push(
        firstLine
          ? `Could not read a Pokemon from this part of the paste: "${quoteInput(firstLine)}". It was left out of the report.`
          : "Could not read a Pokemon from one part of the paste. It was left out of the report."
      );
      continue;
    }
    pokemon.push(parsed);
  }

  if (pokemon.length === 0) {
    allWarnings.push("No valid Pokemon could be parsed");
  } else if (pokemon.length > 6) {
    allWarnings.push(`Found ${pokemon.length} Pokemon, but a VGC team has 6. Showing first 6.`);
  }

  return {
    pokemon: pokemon.slice(0, 6),
    warnings: allWarnings,
    teamName,
  };
}
