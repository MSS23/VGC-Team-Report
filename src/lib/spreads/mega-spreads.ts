/**
 * mega-spreads.ts — the spread/moveset aggregate behind the
 * `/champions/[pokemon]` Mega guide pages (VGC-430).
 *
 * ── Why this exists ─────────────────────────────────────────────────────────
 * Those 87 prerendered pages carried base stats, a type line and one sentence
 * of hand-written `mega.description` — about 15 unique words — while their own
 * meta description promised "best SP spreads, movesets, damage calcs". This
 * module closes that gap with data the site already holds: the spreads and
 * moves written in the public team reports that actually field each Mega.
 *
 * ── Nothing here is invented ────────────────────────────────────────────────
 * Every number this module produces is counted from parsed Showdown pastes in
 * published public reports, or derived from them with the same stat formula
 * the report pages use. There is no "best spread" ranking, no usage estimate,
 * no imported tier data and no damage calc. A Mega that no public report
 * fields gets `totalReports: 0`, empty `spreads` and empty `moves`, and the
 * page renders an honest empty state — never a plausible-looking placeholder.
 *
 * ── Units: SP, not EVs ──────────────────────────────────────────────────────
 * Champions (Reg M-A…M-D) spends Stat Points (66 total, max 32 per stat), so
 * Champions reports are read through `convertToChampionsSp`, exactly as the
 * report UI renders them. Non-Champions reports keep their paste's own EV
 * numbers. The unit is part of the grouping key and is printed on every row:
 * pooling `32 HP / 32 Atk` with `252 HP / 252 Atk` would produce a number that
 * is true of neither. Nothing is converted across units.
 *
 * ── Matching "this Mega" ────────────────────────────────────────────────────
 * SQL only prefilters (ILIKE on the Mega Stone or the Mega species form). The
 * decision is made by `isMegaSet` after a real parse, so a paste that merely
 * mentions the stone in a nickname or in another slot's item never counts, and
 * a set only counts for the form it really is. Matching is exact-equality on
 * normalised names, never prefix: `Charizard-Mega` is a prefix of
 * `Charizard-Mega-X`, which is the bug that once put every X set on the Y page.
 */

import {
  calculateAllChampionsStats,
  convertToChampionsSp,
} from "@/lib/analysis/stat-calculator";
import { isChampionsFormat } from "@/lib/data/tags";
import { getDb } from "@/lib/db";
import { isDatabaseConfigured, warnDatabaseUnavailableOnce } from "@/lib/db-availability";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { formatSpread, type SpreadExampleReport, type SpreadUnit } from "@/lib/spreads/species-spreads";
import type { ParsedPokemon, StatSpread } from "@/lib/types/pokemon";

/**
 * Public reports sampled per Mega, most recently updated first. The percentage
 * denominator is this sample, not the whole table, and the page says so.
 *
 * Deliberately modest: `data->>'paste'` is the largest column in `shares` and
 * this runs for all 87 Megas in one batch, so the figure here is a bandwidth
 * decision as much as a statistical one (the Neon tier is the free 512MB one).
 */
export const MEGA_SPREAD_SAMPLE_LIMIT = 40;
/** Spread groups shown per Mega page. */
export const MEGA_TOP_SPREADS = 5;
/** Move rows shown per Mega page. */
export const MEGA_TOP_MOVES = 8;
/** Example report links per spread group. */
export const MEGA_EXAMPLES_PER_SPREAD = 2;

/** The parts of a `MegaPokemonEntry` the aggregate needs. */
export interface MegaSpreadTarget {
  dataKey: string;
  baseName: string;
  megaStone: string;
}

/** One sampled report, flattened to only the fields the aggregate reads. */
export interface MegaSpreadRow {
  id: string;
  paste: string | null;
  regulation: string | null;
  creatorName?: string | null;
  tournamentName?: string | null;
  placement?: string | null;
}

export interface MegaSpreadUsage {
  /** Showdown-style stat line, e.g. `32 HP / 32 Atk / 2 Spe`. */
  label: string;
  spread: StatSpread;
  unit: SpreadUnit;
  /** Most common nature in this group. */
  nature: string | null;
  /** Most common held item in this group. */
  item: string | null;
  /** Reports running exactly this spread, in this unit. */
  count: number;
  /** `count` as a percentage of `totalReports`, one decimal place. */
  percentage: number;
  /**
   * The level-50 stats this spread actually produces, from the Champions SP
   * formula (IVs 31, level 50) with the group's most common nature. Null for
   * EV-unit groups and whenever base stats were unavailable — the EV formula
   * needs per-report IVs and levels this aggregate does not keep, and an
   * unlabelled mix of the two formulas would be a wrong number.
   */
  stats: StatSpread | null;
  examples: SpreadExampleReport[];
}

export interface MegaMoveUsage {
  move: string;
  /** Reports whose set for this Mega lists the move. */
  count: number;
  percentage: number;
}

export interface MegaSpreadsSummary {
  dataKey: string;
  /** Sampled public reports that really field this Mega. The percentage base. */
  totalReports: number;
  spreads: MegaSpreadUsage[];
  moves: MegaMoveUsage[];
  /** True when the database could not be reached. Distinct from "no data". */
  unavailable: boolean;
}

/** Empty, honest summary. Used for "no reports" and for "no database" alike. */
export function emptyMegaSpreads(dataKey: string, unavailable = false): MegaSpreadsSummary {
  return { dataKey, totalReports: 0, spreads: [], moves: [], unavailable };
}

/** Case/punctuation-insensitive comparison key for species and item names. */
function normalizeName(value: string | null | undefined): string {
  return (value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Showdown-format Mega species form for a dataKey, e.g. `charizard-mega-y` ->
 * `Charizard-Mega-Y`. Kept local on purpose (a copy of the same helper in
 * `src/lib/data/featured-teams.ts`) so the two SQL prefilters stay
 * independently owned; ILIKE is case-insensitive, so the casing only affects
 * how the pattern reads in a log.
 */
export function megaSpeciesForm(dataKey: string): string {
  return dataKey
    .split("-")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join("-");
}

/**
 * Base species names that count as this Mega when the set also holds its Mega
 * Stone: the catalogue's `baseName`, plus the dataKey with its `-mega[-x|y|z]`
 * suffix removed. The second covers forms whose paste name carries a suffix
 * the baseName drops — `tatsugiri-curly-mega` -> `tatsugiri-curly`, which is
 * how a Curly set is written when it is not written bare.
 */
function baseSpeciesKeys(target: MegaSpreadTarget): Set<string> {
  return new Set([
    normalizeName(target.baseName),
    normalizeName(target.dataKey.replace(/-mega(-[xyz])?$/, "")),
  ]);
}

/**
 * Whether a parsed set is this Mega.
 *
 * Either the species IS the Mega form (`Kangaskhan-Mega`), or it is the base
 * species holding this Mega's exact stone (`Kangaskhan @ Kangaskhanite`).
 * Both sides compare whole normalised names, so `Charizardite X` never counts
 * on the Charizardite Y page and `Tatsugiri-Droopy` never counts as Curly.
 */
export function isMegaSet(target: MegaSpreadTarget, mon: ParsedPokemon): boolean {
  const species = normalizeName(mon.species);
  if (species === normalizeName(target.dataKey)) return true;
  return (
    baseSpeciesKeys(target).has(species) &&
    normalizeName(mon.item) === normalizeName(target.megaStone)
  );
}

/** Most frequent entry; ties broken alphabetically so output is deterministic. */
function mostCommon(counts: Map<string, number>): string | null {
  let best: string | null = null;
  let bestCount = 0;
  for (const [value, count] of [...counts].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

function percentageOf(count: number, total: number): number {
  return Math.round((count / total) * 1000) / 10;
}

function optional(value: string | null | undefined): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

interface SpreadGroup {
  unit: SpreadUnit;
  spread: StatSpread;
  count: number;
  natures: Map<string, number>;
  items: Map<string, number>;
  examples: SpreadExampleReport[];
}

/** Stable grouping key: the unit plus the six values in canonical order. */
function groupKey(unit: SpreadUnit, spread: StatSpread): string {
  return `${unit}:${spread.hp}/${spread.atk}/${spread.def}/${spread.spa}/${spread.spd}/${spread.spe}`;
}

/**
 * Pure aggregation over already-fetched rows, so the grouping and percentage
 * maths are testable with no database anywhere in the picture.
 *
 * Rows are expected in display order (most recently updated first); each
 * group's examples are the first rows that landed in it.
 *
 * `baseStats` is only used to derive the level-50 stat line for SP groups.
 * Pass null and every `stats` field is null — the counts are unaffected.
 */
export function aggregateMegaSpreads(
  target: MegaSpreadTarget,
  baseStats: StatSpread | null,
  rows: MegaSpreadRow[],
): MegaSpreadsSummary {
  const groups = new Map<string, SpreadGroup>();
  const moveCounts = new Map<string, number>();
  let totalReports = 0;

  for (const row of rows) {
    if (typeof row.paste !== "string" || !row.paste.trim()) continue;

    // Pass the regulation so the parser decides the EV/SP unit authoritatively
    // instead of inferring it from the numbers (`EVs: 33 HP` is a legal EV line
    // and an illegal SP line that look identical to a shape check).
    const team = parseShowdownPaste(row.paste, {
      regulation: row.regulation ?? undefined,
    });
    const mon = team.pokemon.find((p) => isMegaSet(target, p));
    if (!mon) continue;

    totalReports++;

    const champions = isChampionsFormat(row.regulation);
    const unit: SpreadUnit = champions ? "sp" : "ev";
    // `champions` is true only when the row carried a Champions regulation,
    // which is the same value the parser was just given — so `statForm` is the
    // authoritative "these numbers are already SP" signal and the spread is
    // passed through verbatim rather than being read as EVs and re-converted.
    const spread = champions
      ? convertToChampionsSp(mon.evs, mon.statForm === "sp" || mon.explicitSp === true)
      : { ...mon.evs };

    const key = groupKey(unit, spread);
    let group = groups.get(key);
    if (!group) {
      group = { unit, spread, count: 0, natures: new Map(), items: new Map(), examples: [] };
      groups.set(key, group);
    }
    group.count++;
    group.natures.set(mon.nature, (group.natures.get(mon.nature) ?? 0) + 1);
    if (mon.item) group.items.set(mon.item, (group.items.get(mon.item) ?? 0) + 1);
    if (group.examples.length < MEGA_EXAMPLES_PER_SPREAD) {
      group.examples.push({
        id: row.id,
        creatorName: optional(row.creatorName),
        tournamentName: optional(row.tournamentName),
        placement: optional(row.placement),
      });
    }

    // Once per report, so a duplicated move line cannot inflate a move's share
    // past 100%.
    for (const move of new Set(mon.moves.filter((m) => m.trim()))) {
      moveCounts.set(move, (moveCounts.get(move) ?? 0) + 1);
    }
  }

  if (totalReports === 0) return emptyMegaSpreads(target.dataKey);

  const spreads: MegaSpreadUsage[] = [...groups.values()]
    .map((group) => {
      const nature = mostCommon(group.natures);
      return {
        label: formatSpread(group.spread),
        spread: group.spread,
        unit: group.unit,
        nature,
        item: mostCommon(group.items),
        count: group.count,
        percentage: percentageOf(group.count, totalReports),
        stats:
          group.unit === "sp" && baseStats && nature
            ? calculateAllChampionsStats(baseStats, group.spread, nature)
            : null,
        examples: group.examples,
      };
    })
    // Count desc, then label/unit asc so equal counts never reorder between
    // revalidations — these pages are cached HTML, and a flapping order is a
    // diff for every crawler that revisits.
    .sort(
      (a, b) =>
        b.count - a.count || a.label.localeCompare(b.label) || a.unit.localeCompare(b.unit),
    )
    .slice(0, MEGA_TOP_SPREADS);

  const moves: MegaMoveUsage[] = [...moveCounts.entries()]
    .map(([move, count]) => ({ move, count, percentage: percentageOf(count, totalReports) }))
    .sort((a, b) => b.count - a.count || a.move.localeCompare(b.move))
    .slice(0, MEGA_TOP_MOVES);

  return { dataKey: target.dataKey, totalReports, spreads, moves, unavailable: false };
}

/* ────────────────────────── fetching ────────────────────────── */

/**
 * Matches `export const revalidate = 3600` on the Mega guide pages, so a
 * long-lived server can never serve spread rows staler than the page itself.
 * A whole `next build` finishes well inside this window.
 */
const BATCH_TTL_MS = 3_600_000;
/** After a failure, how long before another attempt (never during a build). */
const FAILURE_TTL_MS = 60_000;

function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

/**
 * One query for every Mega's sampled reports, mirroring the batching in
 * `featured-teams.ts`: 87 statically generated pages must not mean 87 Neon
 * round-trips. `unnest` turns the Mega list into rows and the LATERAL
 * subquery runs the same prefilter against each, capped at
 * 87 x `MEGA_SPREAD_SAMPLE_LIMIT` rows.
 *
 * Only the five JSON fields the aggregate reads are selected — a `shares.data`
 * blob also carries matchups, notes and every other report field, none of
 * which this page needs.
 */
async function fetchBatch(targets: MegaSpreadTarget[]): Promise<Map<string, MegaSpreadRow[]>> {
  const keys = targets.map((m) => m.dataKey);
  const stonePatterns = targets.map((m) => `%${m.megaStone}%`);
  const speciesPatterns = targets.map((m) => `%${megaSpeciesForm(m.dataKey)}%`);

  const sql = getDb();
  const rows = (await sql`
    SELECT m.mega_key, t.id, t.paste, t.regulation, t.creator_name, t.tournament_name, t.placement
    FROM unnest(
      ${keys}::text[],
      ${stonePatterns}::text[],
      ${speciesPatterns}::text[]
    ) AS m(mega_key, stone_pattern, species_pattern)
    CROSS JOIN LATERAL (
      SELECT s.id,
             s.data->>'paste' AS paste,
             COALESCE(s.data->'tags'->>'regulation', s.data->>'regulation') AS regulation,
             s.data->>'creatorName' AS creator_name,
             s.data->>'tournamentName' AS tournament_name,
             s.data->>'placement' AS placement
      FROM shares s
      WHERE s.is_public = TRUE
        AND s.deleted_at IS NULL
        AND s.data->>'paste' IS NOT NULL
        AND (
          s.data->>'paste' ILIKE m.stone_pattern
          OR s.data->>'paste' ILIKE m.species_pattern
        )
      ORDER BY s.updated_at DESC
      LIMIT ${MEGA_SPREAD_SAMPLE_LIMIT}
    ) t
  `) as unknown as Array<Record<string, unknown>>;

  const byMega = new Map<string, MegaSpreadRow[]>();
  for (const key of keys) byMega.set(key, []);
  for (const row of rows) {
    const bucket = byMega.get(row.mega_key as string);
    if (!bucket) continue;
    bucket.push({
      id: row.id as string,
      paste: (row.paste as string) ?? null,
      regulation: (row.regulation as string) ?? null,
      creatorName: (row.creator_name as string) ?? null,
      tournamentName: (row.tournament_name as string) ?? null,
      placement: (row.placement as string) ?? null,
    });
  }
  return byMega;
}

let batch: Promise<Map<string, MegaSpreadRow[]>> | null = null;
let batchExpiresAt = 0;
/** Megas whose rows the live batch covers; a miss means "query this one". */
let batchKeys = new Set<string>();

function getBatch(targets: MegaSpreadTarget[]): Promise<Map<string, MegaSpreadRow[]>> {
  const now = Date.now();
  if (batch && now < batchExpiresAt) return batch;
  batchExpiresAt = now + BATCH_TTL_MS;
  batchKeys = new Set(targets.map((m) => m.dataKey));
  batch = fetchBatch(targets).catch((e) => {
    // Logged once for the whole batch rather than once per page.
    console.error("Failed to fetch Mega spread samples:", e);
    if (!isBuildPhase()) batchExpiresAt = Date.now() + FAILURE_TTL_MS;
    batchKeys = new Set();
    return new Map<string, MegaSpreadRow[]>();
  });
  return batch;
}

/** One Mega resolved on demand (legal but sprite-less, so not in the batch). */
async function fetchOne(target: MegaSpreadTarget): Promise<MegaSpreadRow[]> {
  return (await fetchBatch([target])).get(target.dataKey) ?? [];
}

/**
 * Sampled rows plus aggregate for a single Mega. Never rejects: any database
 * failure resolves to `unavailable: true` with no numbers at all, because the
 * alternative — a prerendered page carrying placeholder competitive data — is
 * strictly worse than a page that says it has none.
 */
export async function getMegaSpreads(
  target: MegaSpreadTarget,
  baseStats: StatSpread | null,
  allTargets: MegaSpreadTarget[],
): Promise<MegaSpreadsSummary> {
  if (!isDatabaseConfigured()) {
    warnDatabaseUnavailableOnce("Mega guide spread aggregate");
    return emptyMegaSpreads(target.dataKey, true);
  }

  try {
    const byMega = await getBatch(allTargets);
    const rows = batchKeys.has(target.dataKey)
      ? (byMega.get(target.dataKey) ?? [])
      : await fetchOne(target);
    return aggregateMegaSpreads(target, baseStats, rows);
  } catch (e) {
    console.error("Mega spread aggregation unavailable for", target.dataKey, e);
    return emptyMegaSpreads(target.dataKey, true);
  }
}

/** Test-only: drop the memoised batch. */
export function __resetMegaSpreadBatch(): void {
  batch = null;
  batchExpiresAt = 0;
  batchKeys = new Set();
}
