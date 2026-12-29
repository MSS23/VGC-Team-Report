import { publicSpecies } from "@/lib/sharing/redact-paste";

/**
 * The leading report-card keys the user/* list routes derive from a `shares`
 * row's `id` and `data`. Spread it first: key order is part of each route's JSON.
 */
export function reportSummaryFields(row: Record<string, unknown>) {
  const data = row.data as Record<string, unknown>;
  return {
    id: row.id as string,
    species: publicSpecies(data),
    tournamentName: (data.tournamentName as string) || undefined,
    creatorName: (data.creatorName as string) || undefined,
    placement: (data.placement as string) || undefined,
  };
}
