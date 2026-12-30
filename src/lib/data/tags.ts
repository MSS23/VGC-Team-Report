export const ARCHETYPES = [
  "Rain", "Sun", "Sand", "Snow", "Trick Room", "Semi-TR",
  "Hyper Offense", "Balance", "Bulky Offense", "Tailwind", "Goodstuffs",
  "Mega Offense", "Primal Weather",
] as const;

export const REGULATIONS = [
  "Reg A", "Reg B", "Reg C", "Reg D", "Reg E",
  "Reg F", "Reg G", "Reg H", "Reg I", "Reg J", "Reg M-A", "Reg M-B", "Reg M-C", "Reg M-D",
  "Custom",
] as const;

const CHAMPIONS_REGULATIONS = ["Reg M-A", "Reg M-B", "Reg M-C", "Reg M-D"] as const;
export type ChampionsRegulation = (typeof CHAMPIONS_REGULATIONS)[number];

/** The live regulation, 2 Dec 2026 to 3 Mar 2027. New Champions teams get this tag. */
export const CURRENT_CHAMPIONS_REG: ChampionsRegulation = "Reg M-D";

/**
 * Pokémon Champions formats. Reg M-A, M-B, M-C and M-D share the same engine —
 * Mega Evolution, Stat Points (32/66) instead of EVs, IVs locked to 31, and
 * no Tera. Each reg is a superset of the last (M-A ⊂ M-B ⊂ M-C ⊂ M-D); later-reg
 * picks are NOT legal in earlier regs.
 *
 * Use this everywhere instead of `regulation === "Reg M-A"` so both Champions
 * regs get the same Mega/SP/IV treatment in the report.
 */
export function isChampionsFormat(regulation?: string | null): regulation is ChampionsRegulation {
  return CHAMPIONS_REGULATIONS.some((reg) => reg === regulation);
}

export const EVENT_TYPES = [
  "Local", "Regional", "National", "International",
  "Online", "Worlds", "Other",
] as const;

export type Archetype = (typeof ARCHETYPES)[number];
export type Regulation = (typeof REGULATIONS)[number];

export interface ReportTags {
  tournamentUrl?: string;
  tournamentDate?: string;
  tournamentPlayers?: number;
  tournamentRegion?: string;
  archetype?: string[];
  regulation?: string;
  eventType?: string;
  /**
   * True when the regulation tag was set by the auto-detector, false or
   * omitted when the user picked it manually. Surfaced in the UI so
   * viewers can distinguish a user-claimed format from a machine guess.
   */
  regulationAutoDetected?: boolean;
}
