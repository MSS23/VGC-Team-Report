import type { StatSpread, StatName } from "@/lib/types/pokemon";

export interface StatBoost {
  stats: StatName[];
  multiplier: number;
}

const BOOSTER_ABILITIES = ["protosynthesis", "quark drive"];

/** Items that always multiply the same stats. */
const FLAT_BOOSTS: Record<string, StatBoost> = {
  "choice scarf": { stats: ["spe"], multiplier: 1.5 },
  "choice band": { stats: ["atk"], multiplier: 1.5 },
  "choice specs": { stats: ["spa"], multiplier: 1.5 },
  "assault vest": { stats: ["spd"], multiplier: 1.5 },
  // shortcut: a fully evolved holder gets no boost in the game, but the dex here does not record who can still evolve.
  "eviolite": { stats: ["def", "spd"], multiplier: 1.5 },
};

/**
 * Returns the stat boost applied by the Pokémon's held item, if any: the items of FLAT_BOOSTS,
 * Light Ball on Pikachu (Atk and SpA ×2), and Booster Energy with Protosynthesis or Quark Drive
 * (highest non-HP stat ×1.3, or ×1.5 if that is Speed). Multiply the stat that is on screen, so
 * that Champions SP and Mega forms give the item the right base.
 */
export function getItemStatBoost(
  item: string | null,
  ability: string | null,
  calculatedStats: StatSpread,
  species = "",
): StatBoost | null {
  const normalized = item?.toLowerCase().trim();
  if (!normalized) return null;

  if (Object.hasOwn(FLAT_BOOSTS, normalized)) return FLAT_BOOSTS[normalized];

  if (normalized === "light ball" && /^pikachu\b/i.test(species)) return { stats: ["atk", "spa"], multiplier: 2 };

  if (normalized === "booster energy" && ability && BOOSTER_ABILITIES.includes(ability.toLowerCase().trim())) {
    const battleStats: StatName[] = ["atk", "def", "spa", "spd", "spe"];
    const highest = battleStats.reduce((best, stat) => (calculatedStats[stat] > calculatedStats[best] ? stat : best));
    return { stats: [highest], multiplier: highest === "spe" ? 1.5 : 1.3 };
  }

  return null;
}
