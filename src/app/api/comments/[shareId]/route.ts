import { getDb } from "@/lib/db";
import { apiGuard } from "@/lib/security/api-guard";
import { containsBlockedWords } from "@/lib/utils/word-filter";
import { escapeHtml } from "@/lib/utils/sanitize";
import { createNotification } from "@/lib/notifications";
import { sendCommentNotificationEmail } from "@/lib/email";
import { captureServerEvent } from "@/lib/posthog-server";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { NextResponse, after } from "next/server";
import { z } from "zod";
import { LOOSE_SHARE_ID_RE } from "@/lib/api/ids";
import { readJsonBody } from "@/lib/api/json-body";

const CommentBody = z.object({
  displayName: z.string().max(50).optional(),
  body: z.string().min(1).max(500),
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
    const guard = await apiGuard(request, { rateLimit: { key: "comments-read", max: 60 } });
    if (guard) return guard;
    const url = new URL(request.url);
    const cursor = url.searchParams.get("cursor");
    const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "20", 10) || 20, 50);
    // Caller's own session id — the same value the DELETE handler authorizes
    // against. Used only to compute `isOwn` server-side; the raw session_id of
    // each comment is NEVER returned, since it is the exact credential the
    // DELETE handler trusts.
    //
    // Because it IS a credential it must not travel in the query string:
    // query strings are recorded in server logs, proxy logs and browser
    // history. Preferred transport is the x-session-id header (a GET has no
    // body). The ?sessionId= query param is still read for backward
    // compatibility with the current client; follow-up: once
    // components/social/CommentSection.tsx sends the header, delete the query
    // fallback here.
    const callerSessionId =
      request.headers.get("x-session-id") ?? url.searchParams.get("sessionId") ?? "";

    const sql = getDb();

    // Same visibility rule as POST below: comment threads are only readable
    // on live public reports. Without this, anyone holding an old id could
    // read display names + bodies on a report that went private or trashed.
    const visible = await sql`
      SELECT 1 FROM shares WHERE id = ${shareId} AND is_public = TRUE AND deleted_at IS NULL
    `;
    if (visible.length === 0) {
      return NextResponse.json({ comments: [], nextCursor: null });
    }

    let rows;
    if (cursor) {
      rows = await sql`
        SELECT id, display_name, body, session_id, created_at
        FROM comments
        WHERE share_id = ${shareId} AND id < ${parseInt(cursor, 10)}
        ORDER BY id DESC
        LIMIT ${limit + 1}
      `;
    } else {
      rows = await sql`
        SELECT id, display_name, body, session_id, created_at
        FROM comments
        WHERE share_id = ${shareId}
        ORDER BY id DESC
        LIMIT ${limit + 1}
      `;
    }

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    const comments = items.map((row) => ({
      id: row.id as number,
      displayName: row.display_name as string,
      body: row.body as string,
      isOwn: callerSessionId.length > 0 && (row.session_id as string) === callerSessionId,
      createdAt: (row.created_at as Date).toISOString(),
    }));

    const nextCursor = hasMore ? String(items[items.length - 1].id) : null;

    return NextResponse.json({ comments, nextCursor });
  } catch (e) {
    console.error("Comments GET error:", e);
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
    const guard = await apiGuard(request, { rateLimit: { key: "comments", max: 5 } });
    if (guard) return guard;

    const json = await readJsonBody(request);
    if ("error" in json) return json.error;
    const raw = json.body;
    const parsed = CommentBody.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid comment", details: parsed.error.flatten().fieldErrors }, { status: 400 });
    }
    const { displayName, body, sessionId } = parsed.data;
    const name = escapeHtml(displayName?.trim() || "Anonymous");
    const sanitizedBody = escapeHtml(body.trim());

    // Word filter
    if (containsBlockedWords(sanitizedBody) || (displayName && containsBlockedWords(displayName))) {
      return NextResponse.json({ error: "Comment contains inappropriate language." }, { status: 400 });
    }

    const sql = getDb();

    // Verify share exists, is public, and has comments enabled.
    // owner_id is fetched here too so the notification step below doesn't
    // need a second lookup of the same row.
    const shareCheck = await sql`SELECT data, owner_id FROM shares WHERE id = ${shareId} AND is_public = TRUE AND deleted_at IS NULL`;
    if (shareCheck.length === 0) {
      return NextResponse.json({ error: "Report not found or not public" }, { status: 404 });
    }
    const shareData = shareCheck[0].data as Record<string, unknown>;
    if (!shareData.allowComments) {
      return NextResponse.json({ error: "Comments are disabled on this report" }, { status: 403 });
    }

    const rows = await sql`
      INSERT INTO comments (share_id, display_name, body, session_id)
      VALUES (${shareId}, ${name}, ${sanitizedBody}, ${sessionId})
      RETURNING id, display_name, body, session_id, created_at
    `;

    // Notify report owner about the new comment.
    const ownerId = shareCheck[0].owner_id as string | undefined;
    if (ownerId) {
      // Get the commenter's Clerk user ID (if logged in) to avoid self-notification.
      // auth() reads request headers, so it must run during the request, not in after().
      const { userId: commenterId } = await auth();
      const isSelfComment = commenterId && commenterId === ownerId;

      if (!isSelfComment) {
        const reportTitle = (shareData.tournamentName as string) || (shareData.creatorName as string) || "your report";
        // Run notification + email in the post-response phase so Vercel keeps
        // the lambda alive until they finish (fire-and-forget would risk the
        // function freezing before completion).
        after(async () => {
          await createNotification(ownerId, "comment", shareId, name, `${name} commented on your report`);
          try {
            const client = await clerkClient();
            const ownerUser = await client.users.getUser(ownerId);
            const ownerEmail = ownerUser.emailAddresses?.[0]?.emailAddress;
            if (ownerEmail) {
              await sendCommentNotificationEmail({
                ownerEmail,
                commenterName: name,
                commentBody: sanitizedBody,
                reportTitle,
                shareId,
              });
            }
          } catch (e) {
            console.warn("Comment email notification failed:", e);
          }
        });
      }
    }

    captureServerEvent(sessionId, "comment_posted", {
      report_id: shareId,
      comment_length: sanitizedBody.length,
    });

    const row = rows[0];
    return NextResponse.json({
      comment: {
        id: row.id,
        displayName: row.display_name,
        body: row.body,
        // The caller authored this comment, so it is always their own.
        // We never echo back the raw session_id (see GET handler note).
        isOwn: true,
        createdAt: (row.created_at as Date).toISOString(),
      },
    });
  } catch (e) {
    console.error("Comments POST error:", e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
