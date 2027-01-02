import { MOVES } from "@/lib/data/moves";
import { TYPE_COLORS } from "@/lib/utils/type-colors";
import type { PokemonType } from "@/lib/types/pokemon";

// These open-sheet moves have known types but no entry in the team analysis data.
const DISPLAY_TYPES = new Map<string, PokemonType>([
  ["super-fang", "Normal"],
  ["light-of-ruin", "Fairy"],
  ["glaive-rush", "Dragon"],
  ["scorching-sands", "Ground"],
  ["matcha-gotcha", "Grass"],
  ["magma-storm", "Fire"],
  ["rock-tomb", "Rock"],
  ["dragon-darts", "Dragon"],
]);

/** Normalise a move name to the hyphenated-lowercase key used in MOVES. */
export function lookupMoveType(name: string): PokemonType | null {
  const key = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return MOVES[key]?.type ?? DISPLAY_TYPES.get(key) ?? null;
}

/** The move's type colour (hex), or null for moves not in the database. */
export function getMoveTypeColor(moveName: string): string | null {
  const type = lookupMoveType(moveName);
  return (type && TYPE_COLORS[type]?.bg) || null;
}

/**
 * Returns inline style properties for a move pill, marked by the move's type.
 * The text stays ink (`--text-primary`) so it passes 4.5:1 on every type in
 * both modes; the type colour carries the meaning as a faint tint and an even
 * border, never as the text colour (tinted text on a tinted fill failed
 * contrast for Electric, Ice, Ground, Bug and Grass moves) and never as a
 * one-sided stripe.
 * Returns null for moves not in the database — caller should fall back to neutral styling.
 */
export function getMoveTypeStyle(moveName: string): React.CSSProperties | null {
  const color = getMoveTypeColor(moveName);
  if (!color) return null;

  return {
    backgroundColor: `${color}1a`, // ~10% tint
    borderColor: `${color}66`, // ~40% opacity
    color: "var(--text-primary)",
  };
}
