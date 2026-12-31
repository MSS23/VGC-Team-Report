const BASE = "https://play.pokemonshowdown.com/sprites";

function toSlug(species: string): string {
  return species
    .toLowerCase()
    .replace(/♂/g, "m")
    .replace(/♀/g, "f")
    .replace(/[éè]/g, "e")
    .replace(/[''.:\u2019]/g, "")
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

const SLUG_MAP: Record<string, string> = {
  "ho-oh": "hooh", "type-null": "typenull", "mr-mime": "mrmime", "mr-rime": "mrrime",
  "mime-jr": "mimejr", "jangmo-o": "jangmoo", "hakamo-o": "hakamoo", "kommo-o": "kommoo",
  "tapu-koko": "tapukoko", "tapu-lele": "tapulele",
  "tapu-bulu": "tapubulu", "tapu-fini": "tapufini",
  "flutter-mane": "fluttermane", "iron-hands": "ironhands", "iron-bundle": "ironbundle",
  "iron-valiant": "ironvaliant", "iron-moth": "ironmoth", "iron-thorns": "ironthorns",
  "iron-jugulis": "ironjugulis", "iron-leaves": "ironleaves", "iron-boulder": "ironboulder",
  "iron-crown": "ironcrown", "great-tusk": "greattusk", "brute-bonnet": "brutebonnet",
  "scream-tail": "screamtail", "sandy-shocks": "sandyshocks", "slither-wing": "slitherwing",
  "roaring-moon": "roaringmoon", "walking-wake": "walkingwake", "gouging-fire": "gougingfire",
  "raging-bolt": "ragingbolt", "chien-pao": "chienpao", "chi-yu": "chiyu",
  "ting-lu": "tinglu", "wo-chien": "wochien",
  "urshifu-rapid-strike": "urshifu-rapidstrike",
  "necrozma-dusk-mane": "necrozma-duskmane", "necrozma-dawn-wings": "necrozma-dawnwings",
  "oricorio-pom-pom": "oricorio-pompom", "mr-mime-galar": "mrmime-galar",
  "tauros-paldea-combat": "tauros-paldeacombat", "tauros-paldea-blaze": "tauros-paldeablaze",
  "tauros-paldea-aqua": "tauros-paldeaaqua",
  "bloodmoon-ursaluna": "ursaluna-bloodmoon",
  // Meowstic's Mega is gendered on Showdown; the bare Mega is the male one.
  "meowstic-mega": "meowstic-mmega",
  "meowstic-m-mega": "meowstic-mmega",
  "meowstic-f-mega": "meowstic-fmega",
  "tatsugiri-curly": "tatsugiri",
  "greninja-bond": "greninja",
  // Tatsugiri's Megas are per-form; Showdown joins the form and "mega".
  "tatsugiri-mega": "tatsugiri-curlymega",
  "tatsugiri-curly-mega": "tatsugiri-curlymega",
  "tatsugiri-droopy-mega": "tatsugiri-droopymega",
  "tatsugiri-stretchy-mega": "tatsugiri-stretchymega",
};

/** Showdown joins lettered Mega suffixes: Charizard-Mega-X → charizard-megax,
 *  Garchomp-Mega-Z → garchomp-megaz, Raichu-Mega-Y → raichu-megay. */
export function resolveSlug(species: string): string {
  const slug = toSlug(species);
  return SLUG_MAP[slug] ?? slug.replace(/-mega-([xyz])$/, "-mega$1");
}

/**
 * Resolved slugs that Showdown never produced an animated GIF for, so the
 * `ani`/`gen5ani` folders 404. The Treasures of Ruin (Chien-Pao, Chi-Yu,
 * Ting-Lu, Wo-Chien) are the common VGC offenders. For these we skip the
 * animated attempts entirely and serve the static HOME sprite directly —
 * otherwise the team preview fires two 404s and flashes a broken image
 * before falling back. Keyed by the RESOLVED slug (post-SLUG_MAP).
 */
export const STATIC_ONLY_SLUGS = new Set<string>([
  "chienpao",
  "chiyu",
  "tinglu",
  "wochien",
]);

/** The HOME picture of these is a grey ball that Showdown serves with status 200, so no fallback runs. */
const PLACEHOLDER_HOME_SLUGS = new Set(["floette-eternal"]);

/** Static HOME sprite URL for a species or form name, or the Pokédex one when HOME has no picture. */
export function homeSpriteUrl(species: string): string {
  const slug = resolveSlug(species);
  return `${BASE}/${PLACEHOLDER_HOME_SLUGS.has(slug) ? "dex" : "home"}/${slug}.png`;
}

/** Ordered sprite URLs: animated GIF first, then static PNG fallbacks.
 *
 * No silent base-form fallback for Megas — pretending a base-form
 * sprite is the Mega is dishonest UX. Callers that surface Megas
 * (e.g. the Champions index) are expected to gate visibility on
 * MEGAS_WITH_SPRITES from mega-pokemon.ts so missing-sprite Megas
 * never reach a sprite renderer in the first place. */
export function getSpriteUrls(species: string): string[] {
  const slug = resolveSlug(species);
  return [
    `${BASE}/ani/${slug}.gif`,
    `${BASE}/gen5ani/${slug}.gif`,
    homeSpriteUrl(species),
    `${BASE}/gen5/${slug}.png`,
  ];
}
