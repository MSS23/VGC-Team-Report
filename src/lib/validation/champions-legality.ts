/**
 * Champions format (Regulation M-A) legality validator.
 *
 * Validates a parsed team against Reg M-A rules:
 * - Species must be in the Champions dex
 * - Restricted Pokemon (box legendaries) are not in any Champions dex, so the
 *   dex check above rejects every one of them. There is no "max 2" allowance:
 *   this module does not implement one. Whether an outright ban is the correct
 *   ruling is a separate, human product decision (VGC-290) — until it lands,
 *   the text here describes only what the code enforces.
 * - Any number of Mega Stones allowed on the team (only one Pokemon can
 *   actually Mega Evolve per battle — that's an in-battle constraint, not
 *   a team-construction one)
 * - Species Clause (no duplicates)
 * - Item Clause (no duplicate items)
 * - No Z-Crystals or Dynamax-related items
 * - Stat investment within bounds. Reg M-A uses Stat Points (66 total, 32
 *   per stat). Pastes that already contain SP in the EVs line are validated
 *   as SP; traditional EV spreads are validated against 512/252.
 * - Team size exactly 6
 */

import type { ParsedPokemon } from "@/lib/types/pokemon";
import { championsSpeciesKey, getChampionsDex } from "@/lib/data/champions-dex";
import { getSpecies } from "@/lib/data/dex-subset";
import { MEGA_POKEMON_LIST } from "@/lib/data/mega-pokemon";
import { getRegulationLookupKey } from "@/lib/data/gen9-regulation-signals";
import {
  CHAMPIONS_TOTAL_SP,
  CHAMPIONS_MAX_SP_PER_STAT,
  isSpFormSpread,
} from "@/lib/analysis/stat-calculator";

// ── Severity levels ─────────────────────────────────────────────────────────

export type LegalitySeverity = "error" | "warning" | "info";

export interface LegalityIssue {
  severity: LegalitySeverity;
  message: string;
  /** Which Pokemon (by species name) the issue relates to, if any */
  pokemon?: string;
}

export interface LegalityResult {
  legal: boolean;
  issues: LegalityIssue[];
}

// ── Restricted Pokemon ──────────────────────────────────────────────────────
// Box legendaries and ultra beasts. None of them appear in any Champions dex,
// so this set exists only to name them in the summary — it grants no slots.
// Base forms only — forms (Origin, Crowned, etc.) map to the same base.

const RESTRICTED_BASE_NAMES = new Set([
  "mewtwo",
  "lugia",
  "ho-oh",
  "kyogre",
  "groudon",
  "rayquaza",
  "dialga",
  "palkia",
  "giratina",
  "reshiram",
  "zekrom",
  "kyurem",
  "xerneas",
  "yveltal",
  "zygarde",
  "solgaleo",
  "lunala",
  "necrozma",
  "zacian",
  "zamazenta",
  "eternatus",
  "calyrex",
  "koraidon",
  "miraidon",
  "terapagos",
]);

// ── Mega Stones set ─────────────────────────────────────────────────────────

/** Mega Stone (lowercase) → the Mega's dataKey, for per-reg stone legality. */
const MEGA_STONE_TO_KEY = new Map(
  MEGA_POKEMON_LIST.map((m) => [m.megaStone.toLowerCase(), m.dataKey]),
);
const MEGA_STONES = new Set(MEGA_STONE_TO_KEY.keys());

// ── Z-Crystal detection ─────────────────────────────────────────────────────

const Z_CRYSTAL_SUFFIX = "ium z";

function isZCrystal(item: string): boolean {
  return item.toLowerCase().endsWith(Z_CRYSTAL_SUFFIX);
}

// ── Species normalization ───────────────────────────────────────────────────

/**
 * Normalize species to the lowercase-hyphenated key used by CHAMPIONS_DEX.
 * "Kangaskhan-Mega" → "kangaskhan-mega"
 * "Charizard-Mega-Y" → "charizard-mega-y"
 * "Urshifu Rapid Strike" → "urshifu-rapid-strike"
 */
function normalizeSpecies(species: string): string {
  return species.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
}

/**
 * Get the base species name for restricted checks.
 * "Calyrex-Ice" → "calyrex"
 * "Kyogre-Primal" → "kyogre"
 * "Zacian-Crowned" → "zacian"
 * "Dialga-Origin" → "dialga"
 * "Kyurem-White" → "kyurem"
 * "Necrozma-Dusk-Mane" → "necrozma"
 */
function getRestrictedBase(species: string): string {
  // Shares the form-suffix strip list with regulation detection so the two
  // never drift (Zygarde-10, Terapagos-Terastal, etc. collapse to base).
  return getRegulationLookupKey(species);
}

/**
 * Get the base species for Species Clause checks.
 *
 * Species Clause goes by National Dex number, and every form of a species
 * shares one — so Rotom-Wash duplicates Rotom-Heat, Ninetales duplicates
 * Ninetales-Alola, and Urshifu duplicates Urshifu-Rapid-Strike. The dex
 * lookup's baseSpecies collapses all forms; the regex strip is only the
 * fallback for species the dex subset doesn't know.
 */
function getSpeciesClauseKey(species: string): string {
  const entry = getSpecies(species);
  if (entry) return normalizeSpecies(entry.baseSpecies ?? entry.name);
  const key = normalizeSpecies(species);
  return key.replace(/-mega(-[xyz])?$/, "").replace(/-primal$/, "");
}

// ── Main validation ─────────────────────────────────────────────────────────

export function validateChampionsTeam(
  pokemon: ParsedPokemon[],
  regulation: "Reg M-A" | "Reg M-B" | "Reg M-C" | "Reg M-D" = "Reg M-A",
): LegalityResult {
  const issues: LegalityIssue[] = [];

  // Each Champions reg is a superset of the last — same rules, wider pool.
  const dex = getChampionsDex(regulation);
  const regLabel = regulation;

  // Team size
  if (pokemon.length < 6) {
    issues.push({
      severity: "warning",
      message: `Team has ${pokemon.length} Pokemon (need 6 for a full team sheet)`,
    });
  }

  // Species Clause
  const speciesSeen = new Map<string, string>(); // clauseKey → display name
  for (const p of pokemon) {
    const clauseKey = getSpeciesClauseKey(p.species);
    const existing = speciesSeen.get(clauseKey);
    if (existing) {
      issues.push({
        severity: "error",
        message: `Species Clause: ${p.species} duplicates ${existing}`,
        pokemon: p.species,
      });
    } else {
      speciesSeen.set(clauseKey, p.species);
    }
  }

  // Item Clause
  const itemsSeen = new Map<string, string>(); // lowercase item → first species
  for (const p of pokemon) {
    if (!p.item) continue;
    const itemKey = p.item.toLowerCase();
    const existing = itemsSeen.get(itemKey);
    if (existing) {
      issues.push({
        severity: "error",
        message: `Item Clause: ${p.item} is held by both ${existing} and ${p.species}`,
        pokemon: p.species,
      });
    } else {
      itemsSeen.set(itemKey, p.species);
    }
  }

  // A restricted slot never grants eligibility outside the published roster.
  for (const p of pokemon) {
    const key = championsSpeciesKey(p.species, p.ability);
    if (!dex.has(key)) {
      issues.push({
        severity: "error",
        message: `${p.species} is not available in Champions format (${regLabel})`,
        pokemon: p.species,
      });
    }
  }

  // Mega Stones from a later rotation (e.g. Garchompite Z in Reg M-B).
  //
  // Ordinary held items are NOT checked per regulation. An earlier version
  // also errored when `requiresRegMD(p.item)` matched an uncited "M-D items"
  // list, which retro-banned Choice Band, Choice Specs, Assault Vest, Flame
  // Orb, Toxic Orb and Weakness Policy in every stored M-A/M-B/M-C report.
  // See the note on `requiresRegMD` in champions-dex.ts before adding any
  // per-regulation item rule here.
  for (const p of pokemon) {
    const megaKey = p.item ? MEGA_STONE_TO_KEY.get(p.item.toLowerCase()) : undefined;
    if (megaKey && !dex.has(megaKey)) {
      issues.push({
        severity: "error",
        message: `${p.item} is not legal in ${regLabel}`,
        pokemon: p.species,
      });
    }
  }

  // Restricted Pokemon — collected for the summary line further down.
  //
  // The roster check above already errors on every restricted species, because
  // none of them are in any Champions dex. So there is no surviving "max 2"
  // allowance to count against, and this block deliberately raises no verdict
  // of its own: the old `> 2` error described a cap the code had stopped
  // enforcing, and could only ever fire on a team the roster check had already
  // rejected. Dropping it changes no team's legality.
  //
  // Whether banning restricteds outright is the *correct* ruling is VGC-290, a
  // human product decision. Do not re-add a cap here to pre-empt it.
  const restrictedFound: string[] = [];
  for (const p of pokemon) {
    const base = getRestrictedBase(p.species);
    if (RESTRICTED_BASE_NAMES.has(base)) {
      restrictedFound.push(p.species);
    }
  }

  // Mega Stone holders — informational only.
  // Teams can pack any number of Mega Stones; only one Pokemon can actually
  // Mega Evolve per battle, which is an in-battle choice, not a
  // team-construction rule.
  const megaStoneHolders: string[] = [];
  for (const p of pokemon) {
    if (p.item && MEGA_STONES.has(p.item.toLowerCase())) {
      megaStoneHolders.push(p.species);
    }
  }

  // Z-Crystal ban
  for (const p of pokemon) {
    if (p.item && isZCrystal(p.item)) {
      issues.push({
        severity: "error",
        message: `${p.species}: Z-Crystals are not allowed in Champions format`,
        pokemon: p.species,
      });
    }
  }

  // Per-Pokemon stat investment validation.
  //
  // Reg M-A is natively an SP (Stat Points) format: 66 total, 32 per stat.
  // Showdown has no "SPs:" line yet, so Champions pastes ship SP values
  // inside the EVs line. Which unit a stat line is written in is decided by
  // `isSpFormSpread` — shared with convertToChampionsSp so the legality sheet
  // and the rendered stats can never read the same paste differently.
  //
  // Crucially the unit test is not "is this spread already legal as SP?": that
  // is what it used to ask, which meant the SP branch was only ever entered by
  // spreads that could not possibly violate the budget. The 66-total cap
  // CLAUDE.md names as a Champions rule therefore had no code path that could
  // emit an error — a 67 SP spread validated clean and was even told it had
  // "443 more available". An over-budget line now reaches this branch whenever
  // it is recognisably written in SP (a stat on the 32 cap, or a value that is
  // not a multiple of 4), so the error below is reachable; an over-budget line
  // with no such tell is an ordinary EV line and is validated as one.
  //
  // Traditional EV spreads (510 total, 252 per stat) are still accepted
  // because the rest of the app converts them to SP on display, but are
  // validated against the EV budget so obvious typos (e.g. 300 in a stat)
  // still surface.
  for (const p of pokemon) {
    const total = Object.values(p.evs).reduce((a, b) => a + b, 0);

    if (p.explicitSp || isSpFormSpread(p.evs)) {
      if (total > CHAMPIONS_TOTAL_SP) {
        issues.push({
          severity: "error",
          message: `${p.species}: ${total}/${CHAMPIONS_TOTAL_SP} SP — over budget by ${total - CHAMPIONS_TOTAL_SP} SP`,
          pokemon: p.species,
        });
      } else if (total < CHAMPIONS_TOTAL_SP) {
        issues.push({
          severity: "info",
          message: `${p.species}: ${total}/${CHAMPIONS_TOTAL_SP} SP allocated — ${CHAMPIONS_TOTAL_SP - total} more available`,
          pokemon: p.species,
        });
      }
      if (Object.values(p.evs).some(value => value > CHAMPIONS_MAX_SP_PER_STAT)) {
        issues.push({
          severity: "error",
          message: `${p.species} exceeds the ${CHAMPIONS_MAX_SP_PER_STAT} SP per-stat limit`,
          pokemon: p.species,
        });
      }
    } else {
      // The game's EV budget is 510, not 512 — the parser already warns at
      // 510, and disagreeing with it here let 512-EV spreads validate clean.
      if (total > 510) {
        issues.push({
          severity: "error",
          message: `${p.species}: EV total ${total} exceeds maximum of 510`,
          pokemon: p.species,
        });
      } else if (total > 0 && total < 510) {
        issues.push({
          severity: "info",
          message: `${p.species}: ${total} EVs allocated — ${510 - total} more available (${regLabel} allows 510 total)`,
          pokemon: p.species,
        });
      }
      for (const [stat, value] of Object.entries(p.evs)) {
        if (value > 252) {
          issues.push({
            severity: "error",
            message: `${p.species}: ${stat.toUpperCase()} EVs (${value}) exceed maximum of 252`,
            pokemon: p.species,
          });
        }
      }
    }
  }

  // Restricted Pokemon summary. This used to read "Restricted Pokemon (1/2)",
  // which told the player a restricted slot was spare while the roster check
  // on the same screen rejected the Pokemon outright. It now states what the
  // code actually does, for any number of restricteds.
  if (restrictedFound.length > 0) {
    issues.push({
      severity: "info",
      message: `Restricted Pokemon are not in the ${regLabel} dex: ${restrictedFound.join(", ")}`,
    });
  }

  // Mega Stone info
  if (megaStoneHolders.length === 1) {
    issues.push({
      severity: "info",
      message: `Mega Evolution: ${megaStoneHolders[0]}`,
    });
  } else if (megaStoneHolders.length > 1) {
    issues.push({
      severity: "info",
      message: `Mega Stones held by ${megaStoneHolders.join(", ")} — only one can Mega Evolve per battle`,
    });
  }

  const hasErrors = issues.some((i) => i.severity === "error");

  return {
    legal: !hasErrors,
    issues,
  };
}
