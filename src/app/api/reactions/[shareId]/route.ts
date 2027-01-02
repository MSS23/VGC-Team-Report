import { getDb } from "@/lib/db";
import { apiGuard } from "@/lib/security/api-guard";
import { createNotification } from "@/lib/notifications";
import { captureServerEvent } from "@/lib/posthog-server";
import { auth } from "@clerk/nextjs/server";
import { NextResponse, after } from "next/server";
import { z } from "zod";
import { LOOSE_SHARE_ID_RE } from "@/lib/api/ids";
import { readJsonBody } from "@/lib/api/json-body";

const ALLOWED_TYPES = ["fire", "heart", "brain", "battle", "clap"] as const;

const ToggleBody = z.object({
  reactionType: z.enum(ALLOWED_TYPES),
  sessionId: z.string().min(1),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ shareId: string }> },
) {
  try {
    const { shareId } = await params;
    if (!LOOSE_SHARE_ID_RE.test(shareId)) {
      return NextResponse.json({ error: "Invalid share ID" }, { status: 400 });
    }
    const guard = await apiGuard(request, { rateLimit: { key: "reactions-read", max: 60 } });
    if (guard) return guard;
    // The session id is the credential the reaction toggle (POST) and the
    // comment DELETE authorize against, so it must not travel in the query
    // string, which is recorded in server logs, proxy logs and browser
    // history. Preferred transport is the x-session-id header (a GET has no
    // body); the ?sessionId= query param stays readable for older clients.
    const sessionId =
      request.headers.get("x-session-id") ??
      new URL(request.url).searchParams.get("sessionId") ??
      "";
    const sql = getDb();

    const [counts, userReactions] = await Promise.all([
      sql`SELECT reaction_type, COUNT(*)::int as count FROM reactions WHERE share_id = ${shareId}
          AND EXISTS (SELECT 1 FROM shares s WHERE s.id = ${shareId} AND s.deleted_at IS NULL AND (s.is_public = TRUE OR s.is_unlisted = TRUE))
          GROUP BY reaction_type`,
      sessionId
        ? sql`SELECT reaction_type FROM reactions WHERE share_id = ${shareId} AND session_id = ${sessionId}`
        : Promise.resolve([]),
    ]);

    const countsMap: Record<string, number> = {};
    for (const row of counts) {
      countsMap[row.reaction_type as string] = row.count as number;
    }

    return NextResponse.json({
      counts: countsMap,
      userReactions: (userReactions as Array<{ reaction_type: string }>).map((r) => r.reaction_type),
    });
  } catch (e) {
    console.error("Reactions GET error:", e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ shareId: string }> },
) {
  try {
    const { shareId } = await params;
    if (!LOOSE_SHARE_ID_RE.test(shareId)) {
      return NextResponse.json({ error: "Invalid share ID" }, { status: 400 });
    }
    const guard = await apiGuard(request, { rateLimit: { key: "reactions", max: 30 } });
    if (guard) return guard;

    const json = await readJsonBody(request);
    if ("error" in json) return json.error;
    const raw = json.body;
    const parsed = ToggleBody.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }
    const { reactionType, sessionId } = parsed.data;
    const sql = getDb();

    // Fetch owner_id once — reused for the self-like guard below and the
    // owner notification in the "added" branch. Also the existence check:
    // without it, reactions insert rows keyed to share ids that don't exist
    // (or are trashed), which nothing ever cleans up.
    const ownerRows = await sql`SELECT owner_id FROM shares WHERE id = ${shareId} AND deleted_at IS NULL AND (is_public = TRUE OR is_unlisted = TRUE)`;
    if (ownerRows.length === 0) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }
    const ownerId = ownerRows[0]?.owner_id as string | undefined;

    // Prevent owners from liking their own reports
    const { userId } = await auth();
    if (userId && ownerId && ownerId === userId) {
      return NextResponse.json({ error: "Cannot like your own report" }, { status: 403 });
    }

    // Check if already exists
    const existing = await sql`
      SELECT id FROM reactions
      WHERE share_id = ${shareId} AND reaction_type = ${reactionType} AND session_id = ${sessionId}
    `;

    let action: "added" | "removed";
    if (existing.length > 0) {
      await sql`
        DELETE FROM reactions
        WHERE share_id = ${shareId} AND reaction_type = ${reactionType} AND session_id = ${sessionId}
      `;
      action = "removed";
    } else {
      await sql`
        INSERT INTO reactions (share_id, reaction_type, session_id)
        VALUES (${shareId}, ${reactionType}, ${sessionId})
      `;
      action = "added";

      // Notify report owner. Run in the post-response phase so Vercel keeps
      // the lambda alive until the insert completes (reuses the owner_id
      // fetched above — no second SELECT).
      if (ownerId) {
        after(() => createNotification(ownerId, "reaction", shareId, null, `Someone liked your report`));
      }
    }

    captureServerEvent(sessionId, action === "added" ? "reaction_added" : "reaction_removed", {
      report_id: shareId,
      reaction_type: reactionType,
    });

    return NextResponse.json({ action });
  } catch (e) {
    console.error("Reactions POST error:", e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
