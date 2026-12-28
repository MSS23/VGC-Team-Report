import { CHAMPIONS_MAX_SP_PER_STAT, CHAMPIONS_TOTAL_SP } from "@/lib/analysis/stat-calculator";
import { getChampionsDex } from "@/lib/data/champions-dex";
import { allMegaStones, allSpecies, getSpecies } from "@/lib/data/dex-subset";
import { CHAMPIONS_REG_ORDER } from "@/lib/data/mega-pokemon";
import { MOVE_NAMES } from "@/lib/data/move-names";
import { MOVES } from "@/lib/data/moves";
import { NATURES } from "@/lib/data/natures";
import { lookupPokemon } from "@/lib/data/pokemon";
import type { StatName, StatSpread } from "@/lib/types/pokemon";
import { HELD_ITEMS } from "./items";
import type { PhotoField, PhotoImportResult, PhotoMon, PhotoTeam, PhotoWarning } from "./types";

/** Below this, a field that matched is still listed for the user to check. */
const LOW_CONFIDENCE = 0.75;

const STATS: [StatName, string][] = [
  ["hp", "HP"], ["atk", "Atk"], ["def", "Def"], ["spa", "SpA"], ["spd", "SpD"], ["spe", "Spe"],
];

const toId = (name: string) => name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");

type Names = Map<string, string>;
const byId = (names: Iterable<string>): Names => new Map([...names].map((name) => [toId(name), name]));

const realSpecies = allSpecies().filter((s) => !["CAP", "Custom"].includes(s.isNonstandard ?? ""));
const SPECIES = byId(realSpecies.map((s) => s.name));
// Champions regs are nested supersets, so the newest one is the widest dex and the
// right dictionary to disambiguate a photographed team sheet against. Derived from
// CHAMPIONS_REG_ORDER (oldest first) so a future reg needs no edit here: pinning
// this to M-C left all 27 Reg M-D species out, and "Virilion" was corrected to
// Vivillon instead of Virizion (VGC-433).
const CURRENT_CHAMPIONS_REG = `Reg ${CHAMPIONS_REG_ORDER[CHAMPIONS_REG_ORDER.length - 1]}`;
const CHAMPIONS_IDS = new Set([...getChampionsDex(CURRENT_CHAMPIONS_REG)].map(toId));
const CHAMPIONS_SPECIES: Names = new Map([...SPECIES].filter(([id]) => CHAMPIONS_IDS.has(id)));
const ITEMS = byId([...HELD_ITEMS, ...allMegaStones().map((stone) => stone.name)]);
const ABILITIES = byId(realSpecies.flatMap((s) => s.abilities));
const MOVE_LIST = byId([...Object.keys(MOVE_NAMES), ...Object.values(MOVES).map((move) => move.name)]);
const NATURE_LIST = byId(Object.keys(NATURES));

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** The one closest name within 1 edit (2 for 8+ letters). A tie is a guess, so it returns null. */
function closest(id: string, names: Names): string | null {
  if (id.length < 4) return null;
  let best = id.length >= 8 ? 2 : 1;
  let found: string | null = null;
  for (const [candidate, name] of names) {
    if (Math.abs(candidate.length - id.length) > best) continue;
    const distance = editDistance(id, candidate);
    if (distance < best || (distance === best && found === null)) {
      best = distance;
      found = name;
    } else if (distance === best) {
      found = "";
    }
  }
  return found || null;
}

/** Exact match in `all` first, then the closest name in `preferred`, then in `all`. */
function match(read: string, all: Names, preferred?: Names): string | null {
  const id = toId(read);
  return all.get(id) ?? (preferred && closest(id, preferred)) ?? closest(id, all);
}

/** Text we could not match goes into the paste, so keep it to one line without paste syntax. */
function plain(read: string): string {
  return read.replace(/[^\p{L}\p{N} '’.:%-]/gu, " ").replace(/\s+/g, " ").replace(/^[- ]+/, "").trim().slice(0, 40);
}

/** Cap each stat at 32, then take points off the smallest investments until the total is 66. */
function clampSp(sp: StatSpread): StatSpread {
  const out = { ...sp };
  for (const [stat] of STATS) {
    out[stat] = Math.min(CHAMPIONS_MAX_SP_PER_STAT, Math.max(0, Math.round(sp[stat])));
  }
  let excess = STATS.reduce((sum, [stat]) => sum + out[stat], 0) - CHAMPIONS_TOTAL_SP;
  while (excess > 0) {
    const [smallest] = STATS.map(([stat]) => stat).filter((stat) => out[stat] > 0).sort((a, b) => out[a] - out[b]);
    const cut = Math.min(excess, out[smallest]);
    out[smallest] -= cut;
    excess -= cut;
  }
  return out;
}

const spLine = (sp: StatSpread) =>
  STATS.filter(([stat]) => sp[stat] !== 0).map(([stat, label]) => `${sp[stat]} ${label}`).join(" / ");

function monToBlock(mon: PhotoMon, warn: (warning: PhotoWarning) => void): string {
  const known = mon.species
    ? match(mon.species, SPECIES, CHAMPIONS_SPECIES) ?? lookupPokemon(mon.species)?.name ?? null
    : null;
  // The parser drops a block named just "Unknown", which would lose the Pokémon silently.
  const species = known ?? (plain(mon.species ?? "") || "Unknown Pokemon");
  const add = (field: PhotoField, kind: PhotoWarning["kind"], message: string) =>
    warn({ pokemon: species, field, kind, message });

  /** Resolve one name, with at most one warning for it. */
  const check = (field: PhotoField, read: string | null, matched: string | null, confidence: number): string | null => {
    const label = field[0].toUpperCase() + field.slice(1);
    if (!read || !(matched || plain(read))) {
      add(field, "missing", `${label} could not be read. Add it.`);
      return null;
    }
    if (!matched) {
      add(field, "unknown", `${label} "${plain(read)}" is not a name this app knows. Check the spelling.`);
      return plain(read);
    }
    if (toId(read) !== toId(matched)) {
      add(field, "corrected", `${label} was read as "${plain(read)}" and changed to "${matched}". Check it.`);
    } else if (confidence < LOW_CONFIDENCE) {
      add(field, "low-confidence", `${label} "${matched}" was hard to read. Check it.`);
    }
    return matched;
  };

  check("species", mon.species, known, mon.confidence.species);

  const item = check("item", mon.item, mon.item && match(mon.item, ITEMS), mon.confidence.item);

  const own = known ? byId((getSpecies(known) ?? lookupPokemon(known))?.abilities ?? []) : new Map<string, string>();
  const ability = check("ability", mon.ability, mon.ability && match(mon.ability, ABILITIES, own), mon.confidence.ability);
  if (ability && own.size > 0 && ABILITIES.has(toId(ability)) && !own.has(toId(ability))) {
    add("ability", "unknown", `${species} does not normally have the ability "${ability}". Check it.`);
  }

  const moves = mon.moves.slice(0, 4).flatMap((read, i) => {
    const move = check("move", read, match(read, MOVE_LIST), mon.confidence.moves[i] ?? 0);
    return move ? [move] : [];
  });
  if (mon.moves.length < 4) {
    add("move", "missing", `Only ${mon.moves.length} of 4 moves could be read. Add the rest.`);
  }

  let nature: string | null = null;
  if (mon.nature) {
    nature = match(mon.nature, NATURE_LIST);
    if (nature) {
      check("nature", mon.nature, nature, mon.confidence.nature);
    } else {
      add("nature", "unknown", `Nature "${plain(mon.nature)}" is not a nature, so it was left out. Add it.`);
    }
  }

  let sp: StatSpread | null = null;
  if (mon.sp) {
    sp = clampSp(mon.sp);
    const read = mon.sp;
    if (STATS.some(([stat]) => sp![stat] !== read[stat])) {
      add("sp", "corrected", `Stat Points were read as ${spLine(read)}, which breaks the limit of ${CHAMPIONS_MAX_SP_PER_STAT} per stat and ${CHAMPIONS_TOTAL_SP} in total. They were lowered to fit. Check them.`);
    } else if (mon.confidence.sp < LOW_CONFIDENCE) {
      add("sp", "low-confidence", "Stat Points were hard to read. Check them.");
    }
  }

  return [
    item ? `${species} @ ${item}` : species,
    ability && `Ability: ${ability}`,
    "Level: 50",
    // Champions pastes carry Stat Points on the EVs line; the parser reads them as SP.
    sp && spLine(sp) && `EVs: ${spLine(sp)}`,
    nature && `${nature} Nature`,
    ...moves.map((move) => `- ${move}`),
  ].filter(Boolean).join("\n");
}

/** Check a team read from a photo against the app's data and write it as a Showdown paste. */
export function photoTeamToPaste(team: PhotoTeam): PhotoImportResult {
  const warnings: PhotoWarning[] = [];
  const blocks = team.map((mon) => monToBlock(mon, (warning) => warnings.push(warning)));

  // Team sheets never show these, so say it once for the team, not once per Pokémon.
  const noteMissing = (field: PhotoField, isMissing: (mon: PhotoMon) => boolean, message: string) => {
    const missing = team.flatMap((mon, i) => (isMissing(mon) ? [blocks[i].split("\n")[0].split(" @ ")[0]] : []));
    if (missing.length === 0) return;
    const pokemon = missing.length === team.length ? [null] : missing;
    warnings.push(...pokemon.map((name) => ({ pokemon: name, field, kind: "missing" as const, message })));
  };
  noteMissing("nature", (mon) => !mon.nature, "The photo does not show a nature (Stat Alignment). Without one, the report uses a neutral nature.");
  noteMissing("sp", (mon) => !mon.sp, "The photo does not show Stat Points. Without them, the report uses 0 in every stat.");

  return { paste: blocks.join("\n\n"), warnings, pokemonCount: team.length };
}
