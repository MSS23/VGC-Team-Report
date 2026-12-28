import { verifyBearer } from "@/lib/auth/verify-bearer";
import { reportJson } from "@/lib/api/report-json";
import { weightedSearchVector } from "@/lib/api/search-vector";
import { getDb } from "@/lib/db";
import { normalizeReportData } from "@/lib/utils/normalize-report";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * POST /api/migrate
 *
 * Batch-migrates all reports in the database to the latest data format.
 * Protected by MIGRATE_SECRET environment variable — pass it as
 * `Authorization: Bearer <MIGRATE_SECRET>` (no longer accepted in the JSON body).
 *
 * What it does:
 * 1. Normalizes matchupPlans from legacy planA/planB/selectedIndices → gamePlans[]
 * 2. Ensures all top-level fields exist with proper defaults
 * 3. Backfills search_vector for public reports missing it
 * 4. Preserves ALL existing user data — only adds missing defaults
 *
 * Safe to run multiple times (idempotent).
 */
export async function POST(request: Request) {
  // Auth check — require bearer token to prevent abuse.
  // verifyBearer uses crypto.timingSafeEqual to prevent timing oracles.
  if (!verifyBearer(request, "MIGRATE_SECRET")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const sql = getDb();
    const stats = { total: 0, migrated: 0, searchVectorBackfilled: 0, errors: 0 };

    // Fetch all shares in batches of 100
    let offset = 0;
    const batchSize = 100;

    while (true) {
      const rows = await sql`
        SELECT id, data, is_public, search_vector
        FROM shares
        WHERE deleted_at IS NULL
        ORDER BY created_at ASC
        LIMIT ${batchSize} OFFSET ${offset}
      `;

      if (rows.length === 0) break;
      offset += rows.length;

      for (const row of rows) {
        stats.total++;
        try {
          const data = row.data as Record<string, unknown>;
          const normalized = normalizeReportData(data);
          // An older report over the paste limit keeps its data as it is; reads normalize it.
          const stored = reportJson(normalized);
          const json = "json" in stored && stored.json !== JSON.stringify(data) ? stored.json : null;

          // Check if search_vector needs backfill
          const needsSearchVector = row.is_public && !row.search_vector;
          const searchFields = {
            creator: (normalized.creatorName as string) ?? "",
            tournament: (normalized.tournamentName as string) ?? "",
            paste: (normalized.paste as string) ?? "",
            summary: (normalized.teamSummary as string) ?? "",
          };

          if (json && needsSearchVector) {
            await sql`
              UPDATE shares
              SET data = ${json}::jsonb,
                  search_vector = ${weightedSearchVector(sql, searchFields)}
              WHERE id = ${row.id}
            `;
            stats.migrated++;
            stats.searchVectorBackfilled++;
          } else if (json) {
            await sql`
              UPDATE shares SET data = ${json}::jsonb WHERE id = ${row.id}
            `;
            stats.migrated++;
          } else if (needsSearchVector) {
            await sql`
              UPDATE shares
              SET search_vector = ${weightedSearchVector(sql, searchFields)}
              WHERE id = ${row.id}
            `;
            stats.searchVectorBackfilled++;
          }
        } catch (e) {
          console.error(`Migration error for share ${row.id}:`, e);
          stats.errors++;
        }
      }
    }

    return NextResponse.json({
      success: true,
      stats,
      message: `Processed ${stats.total} reports. Migrated ${stats.migrated} data structures. Backfilled ${stats.searchVectorBackfilled} search vectors. ${stats.errors} errors.`,
    });
  } catch (e) {
    console.error("Migration error:", e);
    return NextResponse.json({ error: "Migration failed" }, { status: 500 });
  }
}
