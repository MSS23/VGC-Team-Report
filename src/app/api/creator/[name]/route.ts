import { getDb } from "@/lib/db";
import { apiGuard } from "@/lib/security/api-guard";
import { extractSpecies } from "@/lib/utils/extract-species";
import { cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";

// Public creator pages are hit repeatedly. Short-TTL Redis cache + a matching
// CDN window keeps the DB (creator UNION + reaction/collaborator batches) cold
// between refreshes. Inline key/TTL so we don't have to touch shared cache.ts.
const CREATOR_CACHE_TTL = 60; // seconds
const CREATOR_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

function creatorResponse(payload: unknown) {
  const res = NextResponse.json(payload);
  res.headers.set("Cache-Control", CREATOR_CACHE_CONTROL);
  // Explicit CDN headers so Vercel's edge actually caches this (some setups
  // ignore s-maxage from Cache-Control alone). Mirrors share/explore routes.
  res.headers.set("CDN-Cache-Control", CREATOR_CACHE_CONTROL);
  res.headers.set("Vercel-CDN-Cache-Control", CREATOR_CACHE_CONTROL);
  return res;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  try {
    const { name } = await params;
    const creatorName = decodeURIComponent(name);
    const guard = await apiGuard(request, { rateLimit: { key: "creator", max: 30 } });
    if (guard) return guard;

    // Serve from cache when warm.
    const cacheKey = `creator:${creatorName}`;
    const cached = await cacheGet<unknown>(cacheKey);
    if (cached) {
      return creatorResponse(cached);
    }

    const sql = getDb();

    // Fetch public reports where this person is the creator OR a collaborator.
    // Exact case-insensitive match (like the verified/profile/follows queries
    // below) — ILIKE here treated the path param as a pattern, so /creator/%25
    // matched every public report in the table. LIMIT bounds the payload.
    const rows = await sql`
      SELECT id, data, created_at, updated_at, COALESCE(view_count, 0) as view_count, 'creator' as role
      FROM shares
      WHERE is_public = TRUE AND deleted_at IS NULL AND LOWER(data->>'creatorName') = ${creatorName.toLowerCase()}

      UNION

      SELECT s.id, s.data, s.created_at, s.updated_at, COALESCE(s.view_count, 0) as view_count, 'collaborator' as role
      FROM shares s
      JOIN collaborators c ON c.share_id = s.id
      WHERE s.is_public = TRUE AND s.deleted_at IS NULL AND LOWER(c.user_name) = ${creatorName.toLowerCase()}
        AND COALESCE(c.status, 'accepted') = 'accepted'

      ORDER BY created_at DESC
      LIMIT 100
    `;

    // Check verified status, profile, and follower count
    const [verifiedCheck, profileCheck, followerCheck] = await Promise.all([
      sql`SELECT name FROM verified_creators WHERE LOWER(name) = ${creatorName.toLowerCase()}`,
      // VGC-253: `name` is written at the user's own casing but matched with
      // LOWER(), so two rows differing only in case both match here. Without an
      // ORDER BY, which one `rows[0]` served was nondeterministic. Prefer the
      // row an account actually owns over an unclaimed legacy row, then break
      // ties on the stored name so the public page is stable across requests.
      // VGC-411: a tiebreak alone was not enough — an attacker could pick the
      // casing that wins it. The write path now claims a name case
      // insensitively and ensureTable() holds a unique index on LOWER(name), so
      // at most one row reaches this ORDER BY; it stays as the deterministic
      // fallback for any collision predating that index.
      sql`
        SELECT bio, twitter, discord, youtube, is_public, avatar_url
        FROM creator_profiles
        WHERE LOWER(name) = ${creatorName.toLowerCase()}
        ORDER BY (user_id IS NULL), name
        LIMIT 1
      `,
      sql`SELECT COUNT(*)::int as count FROM follows WHERE LOWER(creator_name) = ${creatorName.toLowerCase()}`,
    ]);
    const isVerified = verifiedCheck.length > 0;

    // If creator has set their profile to private, return early
    if (profileCheck.length > 0 && profileCheck[0].is_public === false) {
      const privatePayload = { creator: creatorName, isPrivate: true, reports: [] };
      await cacheSet(cacheKey, privatePayload, CREATOR_CACHE_TTL);
      return creatorResponse(privatePayload);
    }

    const profile = profileCheck.length > 0 ? {
      bio: (profileCheck[0].bio as string) || undefined,
      twitter: (profileCheck[0].twitter as string) || undefined,
      discord: (profileCheck[0].discord as string) || undefined,
      youtube: (profileCheck[0].youtube as string) || undefined,
      avatarUrl: (profileCheck[0].avatar_url as string) || undefined,
    } : undefined;
    const followerCount = Number(followerCheck[0]?.count ?? 0);

    // Total views across all reports
    const totalViews = rows.reduce((sum, r) => sum + (Number(r.view_count) || 0), 0);

    if (rows.length === 0) {
      const emptyPayload = { creator: creatorName, isVerified, profile, followerCount, totalReports: 0, totalReactions: 0, totalViews: 0, reports: [] };
      await cacheSet(cacheKey, emptyPayload, CREATOR_CACHE_TTL);
      return creatorResponse(emptyPayload);
    }

    const shareIds = rows.map((r) => r.id as string);

    // Batch reaction counts + collaborator names
    const [reactionRows, collabRows] = await Promise.all([
      sql`
        SELECT share_id, COUNT(*)::int as count
        FROM reactions
        WHERE share_id = ANY(${shareIds})
        GROUP BY share_id
      `,
      sql`
        SELECT share_id, user_name FROM collaborators
        WHERE share_id = ANY(${shareIds}) AND COALESCE(status, 'accepted') = 'accepted'
      `,
    ]);

    const reactionMap: Record<string, number> = {};
    for (const r of reactionRows) {
      reactionMap[r.share_id as string] = r.count as number;
    }

    const collabMap: Record<string, string[]> = {};
    for (const c of collabRows) {
      const sid = c.share_id as string;
      if (!collabMap[sid]) collabMap[sid] = [];
      collabMap[sid].push(c.user_name as string);
    }

    const totalReactions = Object.values(reactionMap).reduce((a, b) => a + b, 0);

    const reports = rows.map((row) => {
      const data = row.data as Record<string, unknown>;
      const paste = (data.paste as string) ?? "";
      return {
        id: row.id as string,
        species: extractSpecies(paste),
        tournamentName: (data.tournamentName as string) || undefined,
        creatorName: (data.creatorName as string) || undefined,
        placement: (data.placement as string) || undefined,
        teamSummary: (data.teamSummary as string) || undefined,
        createdAt: (row.created_at as Date).toISOString(),
        updatedAt: (row.updated_at as Date).toISOString(),
        viewCount: row.view_count as number,
        likeCount: reactionMap[row.id as string] ?? 0,
        collaborators: collabMap[row.id as string] ?? [],
        role: row.role as string,
      };
    });

    const payload = {
      creator: creatorName,
      isVerified,
      profile,
      followerCount,
      totalReports: reports.length,
      totalReactions,
      totalViews,
      reports,
    };
    await cacheSet(cacheKey, payload, CREATOR_CACHE_TTL);
    return creatorResponse(payload);
  } catch (e) {
    console.error("Creator API error:", e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
