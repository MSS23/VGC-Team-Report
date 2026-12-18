import { MEGA_POKEMON_LIST, MEGA_BY_KEY } from "@/lib/data/mega-pokemon";
import type { MegaPokemonEntry } from "@/lib/data/mega-pokemon";
import {
  detectMegaFromItemDex,
  getMegaEntryFromDex,
} from "@/lib/data/pkmn-dex-fallback";

/**
 * Lookup mega stone name → MegaPokemonEntry candidates. One stone can serve
 * several forms (Tatsugirinite → Curly/Droopy/Stretchy), so the holder's
 * form picks the entry by baseName.
 */
const MEGA_STONE_MAP = new Map<string, MegaPokemonEntry[]>();
for (const m of MEGA_POKEMON_LIST) {
  const key = m.megaStone.toLowerCase();
  MEGA_STONE_MAP.set(key, [...(MEGA_STONE_MAP.get(key) ?? []), m]);
}

/**
 * Given a Pokemon's item string, return the matching MegaPokemonEntry if the item
 * is a mega stone. Returns null for non-mega-stone items.
 */
export function detectMegaFromItem(
  item: string | null,
  species: string,
): MegaPokemonEntry | null {
  if (!item) return null;
  // Verify the stone matches the holder's base form (Charizard X/Y, Tatsugiri forms)
  const baseSpecies = species
    .replace(/-Mega(-[XYZ])?$/i, "")
    .replace(/^Tatsugiri-Curly$/i, "Tatsugiri")
    .replace(/^Floette-Eternal$/i, "Floette")
    .toLowerCase();
  const entry = MEGA_STONE_MAP.get(item.toLowerCase())
    ?.find((m) => m.baseName.toLowerCase() === baseSpecies);
  if (entry) return entry;
  // Dynamic fallback — covers mega stones not yet in our static list.
  return detectMegaFromItemDex(item, species);
}

/**
 * Normalize a species string to the dataKey format used by MEGA_BY_KEY
 * (e.g. "Kangaskhan-Mega" → "kangaskhan-mega", "Charizard-Mega-Y" →
 * "charizard-mega-y"). Shared by isMegaForm and getMegaEntryFromSpecies
 * so they can never disagree — if one says "this is a mega", the other
 * will always find the entry.
 */
function normalizeMegaKey(species: string): string {
  return species.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
}

/**
 * Check if a species string is already a mega form.
 */
export function isMegaForm(species: string): boolean {
  if (MEGA_BY_KEY.has(normalizeMegaKey(species))) return true;
  // Dynamic fallback — Pokemon-Mega names not in our static list.
  return getMegaEntryFromDex(species) !== null;
}

/**
 * Given a species string that IS already a mega form (e.g. "Kangaskhan-Mega",
 * "Charizard-Mega-Y"), return the matching MegaPokemonEntry.
 *
 * Used by the per-card Mega/Base toggle to resolve the mega entry for
 * already-Mega imports, so the user can flip back to the base form to
 * compare stats/types/ability. Returns null for non-mega species.
 *
 * Shares normalizeMegaKey with isMegaForm — any species isMegaForm
 * accepts will always resolve to an entry here.
 */
export function getMegaEntryFromSpecies(species: string): MegaPokemonEntry | null {
  return MEGA_BY_KEY.get(normalizeMegaKey(species)) ?? getMegaEntryFromDex(species);
}
