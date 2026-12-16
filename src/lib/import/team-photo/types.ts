import type { StatSpread } from "@/lib/types/pokemon";

/** 0..1, as reported by the model, for each field it read. */
export interface PhotoConfidence {
  species: number;
  item: number;
  ability: number;
  /** Same order as `PhotoMon.moves`. */
  moves: number[];
  nature: number;
  sp: number;
}

/** One Pokémon exactly as the model read it: unchecked text. `null` = not shown in the image. */
export interface PhotoMon {
  species: string | null;
  item: string | null;
  ability: string | null;
  /** 0 to 4 names. */
  moves: string[];
  /** Champions calls this "Stat Alignment". */
  nature: string | null;
  /** Champions Stat Points (max 32 per stat, 66 total). */
  sp: StatSpread | null;
  confidence: PhotoConfidence;
}

export type PhotoTeam = PhotoMon[];

export type PhotoField = "species" | "item" | "ability" | "move" | "nature" | "sp";

export interface PhotoWarning {
  /** Name as written in the paste; `null` when the warning is about the whole team. */
  pokemon: string | null;
  field: PhotoField;
  kind: "unknown" | "low-confidence" | "corrected" | "missing";
  message: string;
}

/** The checked team, ready for the user to review. */
export interface PhotoImportResult {
  paste: string;
  warnings: PhotoWarning[];
  pokemonCount: number;
}
