import { getDb } from "@/lib/db";
import { apiGuard } from "@/lib/security/api-guard";
import { getClientIp } from "@/lib/security/input-validation";
import { applyPrivateFieldRedaction, publicSpecies } from "@/lib/sharing/redact-paste";
import { cacheGet, cacheSet, CacheKeys, CacheTTL } from "@/lib/cache";
import { captureServerEvent } from "@/lib/posthog-server";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import {
  parseChronologicalCursor,
  parseMetricCursor,
  serializeChronologicalCursor,
  serializeMetricCursor,
} from "@/lib/explore/chronological-cursor";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const guard = await apiGuard(request, { rateLimit: { key: "explore", max: 30 } });
    if (guard) return guard;

    const ip = getClientIp(request);
    const url = new URL(request.url);
    const cursor = url.searchParams.get("cursor");
    const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "12", 10) || 12, 1), 50);
    const q = url.searchParams.get("q")?.trim().normalize("NFC") ?? "";
    const sortParam = url.searchParams.get("sort") ?? "popular";
    const sort = ["newest", "updated", "views"].includes(sortParam) ? sortParam : "popular";
    const searchType = url.searchParams.get("searchType") ?? "all";
    const filterRegulation = url.searchParams.get("regulation") ?? "";
    const filterEventType = url.searchParams.get("eventType") ?? "";
    const filterArchetype = url.searchParams.get("archetype") ?? ""; // comma-separated
    const filterSpecies = url.searchParams.get("species") ?? ""; // comma-separated Pokemon names for multi-species filter
    const filterExcludeSpecies = url.searchParams.get("excludeSpecies") ?? ""; // comma-separated Pokemon names to exclude
    const filterPlacement = url.searchParams.get("placement") ?? ""; // e.g. "1st", "Top 4", "Top 8"
    const filterFollowing = url.searchParams.get("following") === "1";
    const filterHasRental = url.searchParams.get("hasRental") === "1";
    const freshnessSensitive = sort === "newest" || sort === "updated";

    // ── Cache check (skip for user-specific following queries) ───────
    let cacheKey: string | null = null;
    if (!filterFollowing && !freshnessSensitive) {
      cacheKey = CacheKeys.explore(
        `${sort}:${q}:${searchType}:${cursor ?? ""}:${limit}:${filterRegulation}:${filterEventType}:${filterArchetype}:${filterSpecies}:${filterExcludeSpecies}:${filterPlacement}:rental=${filterHasRental ? 1 : 0}`
      );
      const cached = await cacheGet<{ reports: unknown[]; nextCursor: string | null }>(cacheKey);
      if (cached) {
        const res = NextResponse.json(cached);
        res.headers.set(
          "Cache-Control",
          "public, s-maxage=60, stale-while-revalidate=300",
        );
        return res;
      }
    }

    const sql = getDb();

    // ── Following filter: fetch followed creators ────────────────────
    let followingCreators: string[] = [];
    if (filterFollowing) {
      const { userId } = await auth();
      if (!userId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const followRows = await sql`SELECT creator_name FROM follows WHERE user_id = ${userId}`;
      followingCreators = followRows.map((r) => r.creator_name as string);
      if (followingCreators.length === 0) {
        return NextResponse.json({ reports: [], nextCursor: null });
      }
    }

    const followingCondition = filterFollowing
      ? sql`AND LOWER(s.data->>'creatorName') = ANY(${followingCreators.map(n => n.toLowerCase())})`
      : sql``;

    // Build search condition based on searchType
    // Use full-text search for queries 3+ chars, fall back to ILIKE for short queries
    // and for queries without a word, such as "???"
    const likePattern = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;
    const searchPattern = q ? likePattern(q) : null;
    // Convert query to tsquery: split words, add :* prefix matching to each word.
    // The :* suffix enables prefix matching so "chien" matches "Chien-Pao".
    // Words of any script: \w would drop Japanese and cut "Müller" in two.
    const tsQuery = q.length >= 3
      ? q.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).map(w => `${w}:*`).join(" & ")
      : "";

    const speciesList = filterSpecies.split(",").map((s) => s.trim()).filter(Boolean);
    const excludeSpeciesList = filterExcludeSpecies.split(",").map((s) => s.trim()).filter(Boolean);

    // A report with hidden fields is searched by its public species, never by its raw paste or by
    // `search_vector`, which holds that paste too: a match on "Life Orb" would reveal a hidden item.
    // Like `normalizePrivateFields`, a malformed value counts as hidden.
    const hasHiddenFields = sql`COALESCE(s.data->'privateFields', 'null'::jsonb) NOT IN ('null'::jsonb, '[]'::jsonb)`;
    const speciesOfHidden: Record<string, string> = {};
    if (q || speciesList.length > 0 || excludeSpeciesList.length > 0) {
      // shortcut: reads the paste of every public report with hidden fields, store the species in a column when there are thousands
      const hiddenRows = await sql`
        SELECT s.id, s.data->'paste' AS paste, s.data->'privateFields' AS "privateFields"
        FROM shares s
        WHERE s.is_public = TRUE AND s.deleted_at IS NULL AND ${hasHiddenFields}
      `;
      for (const row of hiddenRows) speciesOfHidden[row.id as string] = publicSpecies(row).join("\n");
    }
    // A report that is not in the list, because its author hid a field just now, has no text.
    const pasteText = sql`(CASE WHEN ${hasHiddenFields}
      THEN COALESCE(${JSON.stringify(speciesOfHidden)}::jsonb->>s.id, '')
      ELSE s.data->>'paste' END)`;

    // For popular sort, we need a subquery to count likes
    // For other sorts, use the column directly
    let rows;

    // Search condition builder — uses FTS when possible, ILIKE fallback for short queries.
    // A restore can leave search_vector pointing at a previous version, including hidden
    // fields. Build matches from the current data and the same safe paste as the filters.
    const ftsCondition = tsQuery
      ? (searchType === "pokemon"
          ? sql`AND to_tsvector('english', COALESCE(${pasteText}, '')) @@ to_tsquery('english', ${tsQuery})`
        : searchType === "tournament"
          ? sql`AND to_tsvector('english', COALESCE(s.data->>'tournamentName', '')) @@ to_tsquery('english', ${tsQuery})`
        : searchType === "creator"
          ? sql`AND to_tsvector('english', COALESCE(s.data->>'creatorName', '')) @@ to_tsquery('english', ${tsQuery})`
        : sql`AND to_tsvector('english', concat_ws(' ', s.data->>'tournamentName', s.data->>'creatorName', ${pasteText}, s.data->>'teamSummary'))
            @@ to_tsquery('english', ${tsQuery})`)
      : sql``;
    const ilikeFallback = searchPattern
      ? (searchType === "pokemon" ? sql`AND ${pasteText} ILIKE ${searchPattern}`
        : searchType === "tournament" ? sql`AND s.data->>'tournamentName' ILIKE ${searchPattern}`
        : searchType === "creator" ? sql`AND s.data->>'creatorName' ILIKE ${searchPattern}`
        : sql`AND (${pasteText} ILIKE ${searchPattern} OR s.data->>'tournamentName' ILIKE ${searchPattern} OR s.data->>'creatorName' ILIKE ${searchPattern})`)
      : sql``;
    const searchCondition = tsQuery ? ftsCondition : ilikeFallback;

    // Shared filter fragments for species and placement
    // Species filter: match each requested species in the paste text (case-insensitive)
    const speciesCondition = speciesList.length > 0
      ? speciesList.reduce((acc, sp) => sql`${acc} AND ${pasteText} ILIKE ${likePattern(sp)}`, sql``)
      : sql``;
    const excludeSpeciesCondition = excludeSpeciesList.length > 0
      ? excludeSpeciesList.reduce((acc, sp) => sql`${acc} AND ${pasteText} NOT ILIKE ${likePattern(sp)}`, sql``)
      : sql``;
    // Parse placement filter to a numeric cutoff so "Top 4" matches 1st/2nd/3rd/4th/T4,
    // "Top 16" matches everything at or better than 16, etc. Raw ILIKE substring matching
    // would miss "1st" when filtering "Top 4" and would false-match "21st" when filtering "1st".
    const placementCutoff = (() => {
      if (!filterPlacement) return 0;
      if (/^\s*1st\s*$/i.test(filterPlacement)) return 1;
      const m = /top\s*(\d+)/i.exec(filterPlacement);
      if (m) return parseInt(m[1], 10);
      const num = /^\s*(\d+)/.exec(filterPlacement);
      return num ? parseInt(num[1], 10) : 0;
    })();
    const placementCondition = placementCutoff > 0
      ? sql`AND (
          CASE
            WHEN s.data->>'placement' ~* '(champion|winner)' THEN 1
            WHEN s.data->>'placement' ~* 'runner[ -]?up' THEN 2
            WHEN s.data->>'placement' ~ '[0-9]' THEN NULLIF(SUBSTRING(s.data->>'placement' FROM '[0-9]+'), '')::int
            ELSE 9999
          END
        ) <= ${placementCutoff}`
      : sql``;
    // hasRental filter — match shares whose rentalCode is a non-empty string.
    // A report with hidden fields does not show its rental code, so it has none here.
    // The rentalCode lives in the JSONB blob, so we string-cast and trim.
    const rentalCondition = filterHasRental
      ? sql`AND COALESCE(NULLIF(BTRIM(s.data->>'rentalCode'), ''), NULL) IS NOT NULL AND NOT ${hasHiddenFields}`
      : sql``;
    const tagFilters = sql`
      ${filterRegulation ? sql`AND s.data->'tags'->>'regulation' = ${filterRegulation}` : sql``}
      ${filterEventType ? sql`AND s.data->'tags'->>'eventType' = ${filterEventType}` : sql``}
      ${filterArchetype ? sql`AND s.data->'tags'->'archetype' ?| ${filterArchetype.split(",").filter(Boolean)}` : sql``}
      ${speciesCondition}
      ${excludeSpeciesCondition}
      ${placementCondition}
      ${rentalCondition}
    `;

    // VGC-295 — keyset pagination needs a TOTAL order, in both halves.
    //
    // The sort metrics tie constantly (most teams have 0 likes and 0 views) and
    // created_at/updated_at can collide to the millisecond, so every ORDER BY
    // below ends in `s.id DESC` and every cursor carries `(value, timestamp, id)`
    // via `serializeMetricCursor` / `serializeChronologicalCursor`.
    //
    // Cursor timestamps are ISO strings minted from the driver's JS `Date`, i.e.
    // millisecond precision, while the stored timestamptz holds microseconds —
    // so the predicate AND the ORDER BY both compare
    // `date_trunc('milliseconds', …)`. They have to agree *exactly*: a raw
    // column on one side and a truncated one on the other is what skipped and
    // duplicated rows across page boundaries. The truncation also keeps the
    // sort key stable between the row we emit the cursor from and the row the
    // next page's predicate compares against.
    //
    // Legacy cursors (no id component) still parse — `parseMetricCursor` yields
    // `id: null` — and fall back to the old 2-column predicate for that one
    // request rather than throwing or resetting the reader to page 1.

    if (sort === "popular") {
      const c = parseMetricCursor(cursor);
      // Sort by like count, then created_at, then id — a total order.
      rows = await sql`
        SELECT s.id, s.data, s.created_at, s.updated_at, COALESCE(s.view_count, 0) as view_count,
               COALESCE(rc.like_count, 0) as like_count
        FROM shares s
        LEFT JOIN (
          SELECT share_id, COUNT(*)::int as like_count
          FROM reactions
          GROUP BY share_id
        ) rc ON rc.share_id = s.id
        WHERE s.is_public = TRUE AND s.deleted_at IS NULL
          ${searchCondition}
          ${tagFilters}
          ${followingCondition}
          ${c?.id
            ? sql`AND (COALESCE(rc.like_count, 0), date_trunc('milliseconds', s.created_at), s.id) < (${c.value}, ${c.timestamp}::timestamptz, ${c.id})`
            : c
              ? sql`AND (COALESCE(rc.like_count, 0), date_trunc('milliseconds', s.created_at)) < (${c.value}, ${c.timestamp}::timestamptz)`
              : sql``}
        ORDER BY COALESCE(rc.like_count, 0) DESC, date_trunc('milliseconds', s.created_at) DESC, s.id DESC
        LIMIT ${limit + 1}
      `;
    } else if (sort === "views") {
      const c = parseMetricCursor(cursor);
      // Sort by view count, then created_at, then id — a total order.
      rows = await sql`
        SELECT s.id, s.data, s.created_at, s.updated_at, COALESCE(s.view_count, 0) as view_count
        FROM shares s
        WHERE s.is_public = TRUE AND s.deleted_at IS NULL
          ${searchCondition}
          ${tagFilters}
          ${followingCondition}
          ${c?.id
            ? sql`AND (COALESCE(s.view_count, 0), date_trunc('milliseconds', s.created_at), s.id) < (${c.value}, ${c.timestamp}::timestamptz, ${c.id})`
            : c
              ? sql`AND (COALESCE(s.view_count, 0), date_trunc('milliseconds', s.created_at)) < (${c.value}, ${c.timestamp}::timestamptz)`
              : sql``}
        ORDER BY COALESCE(s.view_count, 0) DESC, date_trunc('milliseconds', s.created_at) DESC, s.id DESC
        LIMIT ${limit + 1}
      `;
    } else {
      const col = sort === "updated" ? sql`s.updated_at` : sql`s.created_at`;
      const chronologicalCursor = parseChronologicalCursor(cursor);

      rows = await sql`
        SELECT s.id, s.data, s.created_at, s.updated_at, COALESCE(s.view_count, 0) as view_count
        FROM shares s
        WHERE s.is_public = TRUE AND s.deleted_at IS NULL
          ${searchCondition}
          ${tagFilters}
          ${followingCondition}
          ${chronologicalCursor?.id
            ? sql`AND (date_trunc('milliseconds', ${col}), s.id) < (${chronologicalCursor.timestamp}::timestamptz, ${chronologicalCursor.id})`
            : chronologicalCursor
              ? sql`AND date_trunc('milliseconds', ${col}) < ${chronologicalCursor.timestamp}::timestamptz`
              : sql``}
        ORDER BY date_trunc('milliseconds', ${col}) DESC, s.id DESC
        LIMIT ${limit + 1}
      `;
    }

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    // Batch-fetch social counts
    const shareIds = items.map((r) => r.id as string);
    const likeMap: Record<string, number> = {};
    const commentMap: Record<string, number> = {};

    // Collect unique creator names for verification check
    const creatorNames = [...new Set(items.map((r) => ((r.data as Record<string, unknown>).creatorName as string)).filter(Boolean))];
    let verifiedSet = new Set<string>();

    const collabMap: Record<string, string[]> = {};
    // Fork lineage: maps a forked share id -> the original creator's name.
    // Lets the explore card credit the original team builder when a duplicate
    // appears in the feed. Best-effort — column may not exist on older envs.
    const forkedFromCreatorMap: Record<string, string> = {};
    if (shareIds.length > 0) {
      // Fork lineage join — single self-join over forked_from_id so the
      // explore card can credit the original creator on duplicated teams.
      // src.is_public is required, not optional: forking is only allowed from
      // a public source, but the source owner can unpublish afterwards, and
      // without this filter the card would keep crediting (and thereby
      // disclose) the creator of a report that is no longer public.
      // forked_from_id is a recent column and may be absent on older env
      // clones, so this promise catches its own error and degrades to [];
      // that lets it join the same Promise.all batch (one round-trip) instead
      // of running as a separate serial await.
      const forkQuery = (sql`
        SELECT s.id AS fork_id, src.data->>'creatorName' AS source_creator
        FROM shares s
        JOIN shares src ON src.id = s.forked_from_id
        WHERE s.id = ANY(${shareIds})
          AND src.deleted_at IS NULL
          AND src.is_public = true
          AND COALESCE(src.data->>'creatorName', '') <> ''
      ` as Promise<Array<Record<string, unknown>>>).catch(() => [] as Array<Record<string, unknown>>);

      const [likeRows, commentRows, collabRows, verifiedRows, forkRows] = await Promise.all([
        sql`SELECT share_id, COUNT(*)::int as count FROM reactions WHERE share_id = ANY(${shareIds}) GROUP BY share_id`,
        sql`SELECT share_id, COUNT(*)::int as count FROM comments WHERE share_id = ANY(${shareIds}) GROUP BY share_id`,
        sql`SELECT share_id, user_name FROM collaborators WHERE share_id = ANY(${shareIds}) AND COALESCE(status, 'accepted') = 'accepted'`,
        creatorNames.length > 0
          ? sql`SELECT name FROM verified_creators WHERE LOWER(name) = ANY(${creatorNames.map((n) => n.toLowerCase())})`
          : Promise.resolve([] as Array<Record<string, unknown>>),
        forkQuery,
      ]) as [
        Array<Record<string, unknown>>,
        Array<Record<string, unknown>>,
        Array<Record<string, unknown>>,
        Array<Record<string, unknown>>,
        Array<Record<string, unknown>>,
      ];

      for (const r of likeRows) {
        const sid = r.share_id as string;
        likeMap[sid] = (likeMap[sid] ?? 0) + (r.count as number);
      }
      for (const r of commentRows) {
        commentMap[r.share_id as string] = r.count as number;
      }
      for (const c of collabRows) {
        const sid = c.share_id as string;
        if (!collabMap[sid]) collabMap[sid] = [];
        collabMap[sid].push(c.user_name as string);
      }
      if (verifiedRows) {
        verifiedSet = new Set(verifiedRows.map((r) => (r.name as string).toLowerCase()));
      }

      // Populate fork lineage from the batched query above. forkRows is []
      // when forked_from_id is absent (query caught its own error), so the
      // feature degrades silently exactly as before.
      for (const r of forkRows) {
        forkedFromCreatorMap[r.fork_id as string] = r.source_creator as string;
      }
    }

    const reports = items.map((row) => {
      const data = row.data as Record<string, unknown>;
      const sid = row.id as string;
      const creatorNameStr = (data.creatorName as string) || undefined;
      const rentalCodeStr = (applyPrivateFieldRedaction({ privateFields: data.privateFields, rentalCode: data.rentalCode }).data.rentalCode as string) ?? "";
      return {
        id: sid,
        species: publicSpecies(data),
        tournamentName: (data.tournamentName as string) || undefined,
        creatorName: creatorNameStr,
        placement: (data.placement as string) || undefined,
        teamSummary: (data.teamSummary as string) || undefined,
        createdAt: (row.created_at as Date).toISOString(),
        updatedAt: (row.updated_at as Date).toISOString(),
        viewCount: row.view_count as number,
        likeCount: likeMap[sid] ?? 0,
        commentCount: commentMap[sid] || undefined,
        isVerified: creatorNameStr ? verifiedSet.has(creatorNameStr.toLowerCase()) : false,
        tags: (data.tags as Record<string, unknown>) || undefined,
        collaborators: collabMap[sid] ?? [],
        hasRental: rentalCodeStr.trim().length > 0,
        forkedFromCreator: forkedFromCreatorMap[sid],
      };
    });

    let nextCursor: string | null = null;
    if (hasMore) {
      const last = items[items.length - 1];
      if (sort === "popular") nextCursor = serializeMetricCursor((last.like_count as number) ?? 0, last.created_at as Date, last.id as string);
      else if (sort === "views") nextCursor = serializeMetricCursor((last.view_count as number) ?? 0, last.created_at as Date, last.id as string);
      else if (sort === "updated") nextCursor = serializeChronologicalCursor(last.updated_at as Date, last.id as string);
      else nextCursor = serializeChronologicalCursor(last.created_at as Date, last.id as string);
    }

    const result = { reports, nextCursor };
    // Cache for 60s — short TTL keeps data fresh while reducing DB load
    // Skip cache for user-specific following queries
    if (cacheKey) {
      await cacheSet(cacheKey, result, CacheTTL.EXPLORE_LIST);
    }

    // Track searches (only when user actively searched or filtered, not browse)
    if (q || filterRegulation || filterArchetype || filterSpecies) {
      captureServerEvent(ip, "explore_searched", {
        query: q || null,
        sort,
        search_type: searchType,
        filter_regulation: filterRegulation || null,
        filter_archetype: filterArchetype || null,
        filter_species: filterSpecies || null,
        filter_placement: filterPlacement || null,
        result_count: reports.length,
        has_results: reports.length > 0,
      });
    }

    // Let Vercel's edge cache non-user-specific listings. The function
    // still runs on cold cache, but popular filter combos stop billing
    // invocations for the CDN TTL window.
    const res = NextResponse.json(result);
    if (!filterFollowing) {
      if (freshnessSensitive) {
        res.headers.set("Cache-Control", "private, no-store, max-age=0");
        res.headers.set("CDN-Cache-Control", "no-store");
        res.headers.set("Vercel-CDN-Cache-Control", "no-store");
      } else {
        res.headers.set("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
        res.headers.set("CDN-Cache-Control", "public, s-maxage=60");
        res.headers.set("Vercel-CDN-Cache-Control", "public, s-maxage=60");
      }
    }
    return res;
  } catch (e) {
    console.error("Explore API error:", e);
    return NextResponse.json({ error: "Failed to load reports" }, { status: 500 });
  }
}
