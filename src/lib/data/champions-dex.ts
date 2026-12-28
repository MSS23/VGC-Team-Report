import { CHAMPIONS_REG_MA_MEGAS, CHAMPIONS_REG_MB_MEGAS, CHAMPIONS_REG_MC_MEGAS, CHAMPIONS_REG_MD_MEGAS } from "./mega-pokemon";

/**
 * Base-form Pokemon available in the Champions format (Regulation M-A).
 * Source: https://www.serebii.net/pokemonchampions/rankedbattle/regulationm-a.shtml
 * Checked against the official Eligible Pokémon tables, Dec 2026.
 * https://champions-news.pokemon-home.com/en/page/751.html (M-A)
 * https://champions-news.pokemon-home.com/en/page/776.html (M-B)
 * https://champions-news.pokemon-home.com/en/page/816.html (M-C)
 * https://champions-news.pokemon-home.com/en/page/878.html (M-D)
 *
 * Keys are lowercase-hyphenated species names matching POKEMON_DATA keys.
 *
 * NOTE: This list intentionally excludes Mega forms — they are merged in
 * below from CHAMPIONS_REG_MA_MEGAS so we have one source of truth for
 * Mega legality (see VGC-144). Edit Mega entries in mega-pokemon.ts only.
 *
 * Notable absences (have Megas but their base form is NOT Reg M-A legal,
 * and therefore neither is the Mega): Salamence, Metagross, Mawile.
 */
const CHAMPIONS_BASE_DEX = new Set<string>([
  // Gen 1
  "venusaur",
  "charizard",
  "blastoise",
  "beedrill",
  "pidgeot",
  "arbok",
  "pikachu",
  "raichu",
  "raichu-alola",
  "clefable",
  "ninetales",
  "ninetales-alola",
  "arcanine",
  "arcanine-hisui",
  "alakazam",
  "machamp",
  "victreebel",
  "slowbro",
  "slowbro-galar",
  "gengar",
  "kangaskhan",
  "tauros",
  "tauros-paldea-combat",
  "tauros-paldea-blaze",
  "tauros-paldea-aqua",
  "starmie",
  "pinsir",
  "gyarados",
  "ditto",
  "vaporeon",
  "jolteon",
  "flareon",
  "aerodactyl",
  "snorlax",
  "dragonite",

  // Gen 2
  "meganium",
  "typhlosion",
  "typhlosion-hisui",
  "feraligatr",
  "ariados",
  "ampharos",
  "azumarill",
  "politoed",
  "espeon",
  "umbreon",
  "slowking",
  "slowking-galar",
  "forretress",
  "steelix",
  "scizor",
  "heracross",
  "skarmory",
  "houndoom",
  "tyranitar",

  // Gen 3
  "pelipper",
  "gardevoir",
  "sableye",
  "aggron",
  "medicham",
  "manectric",
  "sharpedo",
  "camerupt",
  "torkoal",
  "altaria",
  "milotic",
  "castform",
  "castform-sunny",
  "castform-rainy",
  "castform-snowy",
  "banette",
  "chimecho",
  "absol",
  "glalie",

  // Gen 4
  "torterra",
  "infernape",
  "empoleon",
  "luxray",
  "roserade",
  "rampardos",
  "bastiodon",
  "lopunny",
  "spiritomb",
  "garchomp",
  "lucario",
  "hippowdon",
  "toxicroak",
  "abomasnow",
  "weavile",
  "rhyperior",
  "leafeon",
  "glaceon",
  "mamoswine",
  "gliscor",
  "gallade",
  "froslass",
  "rotom",
  "rotom-heat",
  "rotom-wash",
  "rotom-frost",
  "rotom-fan",
  "rotom-mow",

  // Gen 5
  "serperior",
  "emboar",
  "samurott",
  "samurott-hisui",
  "watchog",
  "liepard",
  "simisage",
  "simisear",
  "simipour",
  "excadrill",
  "audino",
  "conkeldurr",
  "whimsicott",
  "krookodile",
  "cofagrigus",
  "garbodor",
  "zoroark",
  "zoroark-hisui",
  "reuniclus",
  "vanilluxe",
  "emolga",
  "chandelure",
  "beartic",
  "stunfisk",
  "stunfisk-galar",
  "golurk",
  "hydreigon",
  "volcarona",

  // Gen 6
  "chesnaught",
  "delphox",
  "greninja",
  "diggersby",
  "talonflame",
  "vivillon",
  "floette-eternal",
  "florges",
  "pangoro",
  "furfrou",
  "meowstic",
  "meowstic-f",
  "aegislash",
  "aegislash-blade",
  "aromatisse",
  "slurpuff",
  "clawitzer",
  "heliolisk",
  "tyrantrum",
  "aurorus",
  "sylveon",
  "hawlucha",
  "dedenne",
  "goodra",
  "goodra-hisui",
  "klefki",
  "trevenant",
  "gourgeist",
  "gourgeist-small",
  "gourgeist-large",
  "gourgeist-super",
  "avalugg",
  "avalugg-hisui",
  "noivern",

  // Gen 7
  "decidueye",
  "decidueye-hisui",
  "incineroar",
  "primarina",
  "toucannon",
  "crabominable",
  "lycanroc",
  "lycanroc-midnight",
  "lycanroc-dusk",
  "toxapex",
  "mudsdale",
  "araquanid",
  "salazzle",
  "tsareena",
  "oranguru",
  "passimian",
  "mimikyu",
  "drampa",
  "kommo-o",

  // Gen 8
  "corviknight",
  "flapple",
  "appletun",
  "sandaconda",
  "polteageist",
  "hatterene",
  "mr-rime",
  "runerigus",
  "alcremie",
  "morpeko",
  "dragapult",

  // Gen 8 - Hisui
  "wyrdeer",
  "kleavor",
  "basculegion",
  "basculegion-f",
  "sneasler",

  // Gen 9
  "meowscarada",
  "skeledirge",
  "quaquaval",
  "maushold",
  "garganacl",
  "armarouge",
  "ceruledge",
  "bellibolt",
  "scovillain",
  "espathra",
  "tinkaton",
  "palafin",
  "orthworm",
  "glimmora",
  "farigiraf",
  "kingambit",
  "sinistcha",
  "archaludon",
  "hydrapple",
]);

/**
 * Full Champions Regulation M-A dex: base forms + all Reg M-A legal Megas.
 *
 * Megas are merged in from CHAMPIONS_REG_MA_MEGAS (mega-pokemon.ts) so the
 * Mega list lives in exactly one place. Add new base forms above; add new
 * Mega entries to MEGA_POKEMON_LIST + CHAMPIONS_REG_MA_MEGAS in
 * mega-pokemon.ts.
 */
export const CHAMPIONS_DEX = new Set<string>([
  ...CHAMPIONS_BASE_DEX,
  ...CHAMPIONS_REG_MA_MEGAS,
]);

/**
 * Base-form Pokemon NEWLY added in Regulation M-B (not legal in Reg M-A).
 * Source: https://www.serebii.net/pokemonchampions/rankedbattle/regulationm-b.shtml
 * (cross-referenced June 2026.) All already exist in POKEMON_DATA. The Megas
 * for these (where they exist) live in CHAMPIONS_REG_MB_MEGAS (mega-pokemon.ts).
 */
const CHAMPIONS_MB_BASE_ADDITIONS = new Set<string>([
  "vileplume",
  "qwilfish",
  "sceptile",
  "blaziken",
  "swampert",
  "mawile",
  "metagross",
  "staraptor",
  "musharna",
  "scolipede",
  "scrafty",
  "eelektross",
  "pyroar",
  "malamar",
  "barbaracle",
  "dragalge",
  "grimmsnarl",
  "falinks",
  "overqwil",
  "houndstone",
  "annihilape",
  "gholdengo",
]);

/**
 * Full Champions Regulation M-B dex. Reg M-B is a SUPERSET of Reg M-A: every
 * M-A species is M-B legal, plus the base additions above and the 16 new M-B
 * Megas (CHAMPIONS_REG_MB_MEGAS already folds in the M-A Megas). M-A teams are
 * legal in M-B; M-B-only picks are NOT legal in M-A.
 */
export const CHAMPIONS_MB_DEX = new Set<string>([
  ...CHAMPIONS_DEX,
  ...CHAMPIONS_MB_BASE_ADDITIONS,
  ...CHAMPIONS_REG_MB_MEGAS,
]);

/**
 * Base-form Pokemon NEWLY added in Regulation M-C (Sep 9 – Dec 2 2026).
 * Source: The Pokémon Company announcement as listed by Game8 / Stratadex /
 * Victory Road (cross-referenced Oct 2026). Megas live in
 * CHAMPIONS_REG_MC_MEGAS (mega-pokemon.ts).
 */
const CHAMPIONS_MC_BASE_ADDITIONS = new Set<string>([
  "wigglytuff", "persian", "persian-alola", "mr-mime", "swalot", "salamence",
  "gogoat", "golisopod", "rillaboom", "cinderace", "inteleon", "thievul",
  "toxtricity", "toxtricity-low-key", "grapploct", "perrserker", "pincurchin",
  "indeedee", "indeedee-f", "pawmot", "arboliva", "squawkabilly",
  "squawkabilly-blue", "squawkabilly-yellow", "squawkabilly-white",
  "mabosstiff", "baxcalibur", "farfetchd", "sirfetchd",
]);

/** Full Champions Regulation M-C dex — a superset of M-B (nothing rotated out). */
export const CHAMPIONS_MC_DEX = new Set<string>([
  ...CHAMPIONS_MB_DEX,
  ...CHAMPIONS_MC_BASE_ADDITIONS,
  ...CHAMPIONS_REG_MC_MEGAS,
]);

/**
 * Base-form Pokemon NEWLY added in Regulation M-D (Dec 2 2026 – Mar 3 2027):
 * the 24 additions in the official Pokémon HOME "Regular Roster M-D" news,
 * cross-checked with pokemon.com and Serebii (Dec 2026). Tatsugiri is legal
 * in all three forms (Curly is the bare "tatsugiri" key). Greninja was
 * already legal; M-D adds the Battle Bond form ("greninja-bond") only —
 * Greninja-Ash stays illegal. Megas live in CHAMPIONS_REG_MD_MEGAS.
 */
export const CHAMPIONS_MD_BASE_ADDITIONS = new Set<string>([
  "grumpig", "flygon", "zangoose", "seviper", "kecleon",
  "regirock", "regice", "registeel", "latias", "latios", "porygon-z",
  "heatran", "regigigas", "cryogonal", "cobalion", "terrakion", "virizion",
  "greninja-bond", "regieleki", "regidrago", "grafaiai", "flamigo", "dondozo",
  "tatsugiri", "tatsugiri-curly", "tatsugiri-droopy", "tatsugiri-stretchy",
]);

/** Full Champions Regulation M-D dex — a superset of M-C (nothing rotated out). */
export const CHAMPIONS_MD_DEX = new Set<string>([
  ...CHAMPIONS_MC_DEX,
  ...CHAMPIONS_MD_BASE_ADDITIONS,
  ...CHAMPIONS_REG_MD_MEGAS,
]);

/** Dex for a Champions regulation tag; unknown tags fall back to M-A. */
export function getChampionsDex(regulation?: string | null): Set<string> {
  if (regulation === "Reg M-D") return CHAMPIONS_MD_DEX;
  if (regulation === "Reg M-C") return CHAMPIONS_MC_DEX;
  if (regulation === "Reg M-B") return CHAMPIONS_MB_DEX;
  return CHAMPIONS_DEX;
}

/** Match Showdown names to the roster, preserving variants that unlock later. */
export function championsSpeciesKey(species: string, ability?: string | null): string {
  const key = species.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
  if (key === "greninja" && ability?.trim().toLowerCase() === "battle bond") return "greninja-bond";
  if (key === "meowstic-f-mega" || key === "meowstic-m-mega") return "meowstic-mega";
  if (key === "tatsugiri-mega") return "tatsugiri-curly-mega";
  if (key === "gastrodon-east" || key === "gastrodon-west") return "gastrodon";
  return key;
}

/**
 * Held items *claimed* to have arrived with the M-D rotation, excluding the
 * separately checked Mega Stones.
 *
 * ⚠️ NOT ENFORCED. This list does not gate legality or regulation detection.
 * See `requiresRegMD` below for why, and do not re-wire it into either without
 * reading that note first.
 *
 * Provenance: the only in-repo source for this list is one sentence of
 * user-facing prose in `src/app/faq/page.tsx` ("Choice Band, Choice Specs,
 * Assault Vest, Weakness Policy, Mirror Herb, Adrenaline Orb, Toxic Orb and
 * Flame Orb are also newly available"), added by the M-D feature commit
 * 5b2eb78. That commit cites four official Pokémon HOME roster pages — but
 * those citations are for the *species* roster, and every structured record of
 * the M-D delta it shipped alongside them (the `CHAMPIONS_MD_BASE_ADDITIONS`
 * docstring above, changelog 5.35, `public/llms-full.txt`, the format-guide
 * blog post) describes the delta as 24 Pokémon plus 4 Megas and does not model
 * held items at all. So the claim is uncited prose, not data.
 */
const MD_ITEMS = new Set([
  "adrenaline orb", "assault vest", "choice band", "choice specs", "flame orb",
  "mirror herb", "toxic orb", "weakness policy",
]);

/**
 * Whether `item` is on the unverified M-D item list above.
 *
 * Informational only — deliberately has no production caller.
 *
 * This predicate used to gate two things, and both were wrong under the
 * nested-superset model that the rest of this module implements:
 *
 *   1. `validateChampionsTeam` raised `severity: "error"` — "<item> is not
 *      legal in Reg M-A/M-B/M-C". Because stored reports are re-validated
 *      against their *stored* regulation tag, that retro-judged every saved
 *      M-A/M-B/M-C report holding Choice Band, Choice Specs, Assault Vest,
 *      Flame Orb, Toxic Orb or Weakness Policy — six staple items — as hard
 *      illegal, months after those reports were published.
 *   2. `teamFitsDex` refused M-A/M-B/M-C for such a team, so the detector
 *      relabelled genuine M-A teams as M-D.
 *
 * The regulations are nested supersets: an item legal in M-A stays legal in
 * M-B, M-C and M-D. A set of items that *only* M-D permits is therefore a
 * claim that needs a source, and the balance of in-repo evidence does not
 * support it (see MD_ITEMS). Under that uncertainty the costs are badly
 * asymmetric: not flagging an M-D-only item on a mis-tagged team loses one
 * advisory message, whereas enforcing a wrong list tells players their legal,
 * already-published teams are illegal. So this is not enforced.
 *
 * TODO(Manraj): confirm the real M-D held-item delta against the official
 * format list. If some items genuinely did rotate in, re-enable enforcement
 * with that citation recorded here — and make it a `warning` worded as
 * "rotated into Champions with M-D" for reports tagged before M-D, rather than
 * an error. If no items rotated in, delete MD_ITEMS, this function and the
 * FAQ sentence together.
 */
export function requiresRegMD(item?: string | null): boolean {
  return !!item && MD_ITEMS.has(item.trim().toLowerCase());
}
