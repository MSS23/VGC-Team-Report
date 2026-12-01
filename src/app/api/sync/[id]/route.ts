import { getDb } from "@/lib/db";
import { apiGuard } from "@/lib/security/api-guard";
import { normalizeReportData } from "@/lib/utils/normalize-report";
import { ShareIdSchema } from "@/lib/api/ids";
import { hasEditorAccess } from "@/lib/collaboration-access";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// Platform limit for this function. The stream below always ends itself well
// before this, so Vercel never has to kill it ("Task timed out after 300
// seconds" happened when the 5-minute stream cap equalled the platform limit
// and a slow poll pushed the close past it).
export const maxDuration = 120;

// Cap each SSE stream comfortably below `maxDuration`. The client reconnects
// (with ?since=version, so nothing is missed) — without a cap, a tab left open
// overnight polls Postgres every 5s indefinitely. These stay unexported:
// Next.js route files may only export handlers and segment config.
const MAX_STREAM_MS = 90_000;
// Gap between the end of one poll and the start of the next. Polls never overlap.
const POLL_INTERVAL_MS = 5_000;
// A poll cycle that takes longer than this is abandoned, so a hung Neon query
// cannot hold the stream open.
const POLL_TIMEOUT_MS = 8_000;

/**
 * Why the server ended the stream (sent as the final `end` event).
 * `unavailable` covers both a deleted share and revoked access, so a revoked
 * client cannot tell the two apart.
 */
type SyncEndReason = "expired" | "timeout" | "unavailable";

/**
 * SSE endpoint for real-time collaborative sync.
 *
 * Clients connect with: GET /api/sync/{shareId}?session={sessionId}&since={version}
 *
 * Events emitted:
 * - `version` — when a newer version is detected (includes full state data)
 * - `presence` — collaborator count updates
 * - `ping` — keepalive every 15s
 * - `end` — final event before the server closes the stream:
 *   `{ reason: "expired" | "timeout" }` → reconnect; `"unavailable"` → stop.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await apiGuard(request, { rateLimit: { key: "sync", max: 10 } });
  if (guard) return guard;

  const { id: rawId } = await params;
  const idResult = ShareIdSchema.safeParse(rawId);
  if (!idResult.success) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }
  const shareId = idResult.data;

  const url = new URL(request.url);
  const sinceParam = url.searchParams.get("since");

  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  // Presence and full-state sync are available only to the owner or an
  // accepted account collaborator. URL tokens are never authorization.
  const sql = getDb();
  if (!(await hasEditorAccess(sql, shareId, userId))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let knownVersion = sinceParam ? parseInt(sinceParam, 10) : 0;


  const encoder = new TextEncoder();
  // Set in start(); also run by cancel() when the consumer goes away.
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      let pollTimer: ReturnType<typeof setTimeout> | undefined;

      // Idempotent, and runs on every exit path (shutdown, enqueue failure,
      // abort, cancel) so no timer or listener outlives the stream.
      cleanup = () => {
        closed = true;
        clearTimeout(pollTimer);
        clearInterval(pingInterval);
        clearTimeout(deadline);
        request.signal.removeEventListener("abort", onAbort);
      };

      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          cleanup();
        }
      };

      const shutdown = (reason?: SyncEndReason) => {
        if (reason) send("end", { reason });
        cleanup();
        try { controller.close(); } catch { /* already closed */ }
      };
      const onAbort = () => shutdown();

      // One poll cycle. It first reads only the lightweight `version`/`is_public`
      // columns; the full `data` JSONB blob is fetched in a second query ONLY when
      // a newer version is detected. This keeps Neon from shipping the whole
      // report every poll when nothing has changed.
      const poll = async () => {
        const metaRows = await sql`
          SELECT COALESCE(version, 1) AS version, is_public
          FROM shares WHERE id = ${shareId} AND deleted_at IS NULL
        `;
        if (closed) return;
        // Share deleted: end now instead of idling until the deadline.
        if (metaRows.length === 0) { shutdown("unavailable"); return; }

        // Recheck access throughout a long-lived stream after revocation.
        if (!(await hasEditorAccess(sql, shareId, userId))) { shutdown("unavailable"); return; }
        if (closed) return;

        const serverVersion = Number(metaRows[0].version);

        // Newer version detected — fetch the full data blob and push to client
        if (serverVersion > knownVersion) {
          const dataRows = await sql`
            SELECT data, COALESCE(version, 1) AS version FROM shares WHERE id = ${shareId} AND deleted_at IS NULL
          `;
          if (dataRows.length > 0) {
            // Normalize before it goes on the wire. `/api/sync` is the THIRD
            // access path to `shares.data`, alongside `GET /api/share/{id}`
            // (route.ts:172/236) and the batch migration route — both of
            // which run `normalizeReportData` on the row. Shipping the raw
            // jsonb here meant a legacy row (string `calcs`, pre-`gamePlans`
            // `planA`/`planB`, un-merged `spreadNotes`) reached the live
            // editor unmigrated and was then saved back in that shape,
            // silently reverting the migration. Normalizing server side
            // makes the wire format canonical for every client, including
            // ones we cannot update, and costs no extra DB round trip —
            // it is a pure transform of the row we already fetched.
            const data = normalizeReportData(dataRows[0].data as Record<string, unknown>);
            knownVersion = Number(dataRows[0].version);
            send("version", {
              version: knownVersion,
              state: data,
              isPublic: !!metaRows[0].is_public,
            });
          }
        }

        // Send presence updates
        const active = await sql`SELECT COUNT(*) AS count FROM collaboration_presence WHERE share_id = ${shareId} AND seen_at > NOW() - INTERVAL '45 seconds'`;
        send("presence", { collaborators: Number(active[0]?.count ?? 0) });
      };

      // Self-scheduling loop: the next poll is queued only after the previous
      // one settles, so polls never overlap. Promise.race cannot cancel a hung
      // query, so a timeout ends the stream (the client reconnects) instead of
      // polling again beside it; the abandoned poll can then only reach send()
      // and shutdown(), which are no-ops once closed.
      const schedulePoll = () => {
        if (closed) return;
        pollTimer = setTimeout(async () => {
          let timeout: ReturnType<typeof setTimeout> | undefined;
          const timedOut = new Promise<"timeout">((resolve) => {
            timeout = setTimeout(() => resolve("timeout"), POLL_TIMEOUT_MS);
          });
          try {
            if ((await Promise.race([poll(), timedOut])) === "timeout") {
              shutdown("timeout");
              return;
            }
          } catch {
            // DB error — skip this cycle
          } finally {
            clearTimeout(timeout);
          }
          schedulePoll();
        }, POLL_INTERVAL_MS);
      };

      // Keepalive ping every 15 seconds
      const pingInterval = setInterval(() => send("ping", { t: Date.now() }), 15_000);

      // Close after MAX_STREAM_MS, even if a poll is in flight; the client
      // reconnects and resumes.
      const deadline = setTimeout(() => shutdown("expired"), MAX_STREAM_MS);

      // Handle client disconnect via AbortSignal
      request.signal.addEventListener("abort", onAbort);

      schedulePoll();
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
