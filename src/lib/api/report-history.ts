import { clerkDisplayName } from "@/lib/api/display-name";
import type { getDb } from "@/lib/db";
import { pasteLengthError } from "@/lib/sharing/paste-limit";
import { currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

type Sql = ReturnType<typeof getDb>;

/**
 * Writing a full-report JSONB blob on every 3-second autosave is what ballooned
 * `share_versions` to 447MB / 131k rows for 119 shares (§1-B). A save within the
 * window of the newest copy makes no new one.
 */
const COALESCE_WINDOW_MINUTES = 10;

/**
 * Keep what a report holds now in `share_versions`, before a save replaces it.
 * Every route that overwrites `shares.data` of an existing report calls this
 * first, and stops when it returns a response.
 *
 * A copy is made for an explicit publish, or when the newest one is older than
 * the window. A report from before the paste limit always gets one: this save
 * replaces it with a shorter report, and the owner cannot save the original
 * again. Without that copy the save must not go on.
 */
export async function keepHistory(
  sql: Sql,
  report: { id: string; version: number; data: unknown },
  { editorId, isPublish }: { editorId: string; isPublish?: boolean },
): Promise<NextResponse | null> {
  const copyRequired = pasteLengthError(report.data) !== null;
  if (!isPublish && !copyRequired && !(await isCopyDue(sql, report.id))) return null;

  // Not `reportJson`: the paste limit is for new text, and this is the only copy of the original.
  const originalJson = JSON.stringify(report.data);
  const editorName = clerkDisplayName(await currentUser().catch(() => null), null);
  try {
    // Awaited, or the lambda can freeze before the copy is written.
    // A row that a stopped save left for this version is replaced, so no error means the copy is there.
    await sql`
      INSERT INTO share_versions (share_id, version, data, editor_id, editor_name)
      VALUES (${report.id}, ${report.version}, ${originalJson}::jsonb, ${editorId}, ${editorName})
      ON CONFLICT (share_id, version) DO UPDATE SET data = EXCLUDED.data
    `;
  } catch (err) {
    console.error("share_versions snapshot failed:", err);
    if (!copyRequired) return null;
    return NextResponse.json(
      { error: "The original report could not be kept in the version history, so this save was stopped. Nothing was changed. Try again in a moment." },
      { status: 503 },
    );
  }

  // Self-cleaning retention (§1-B): the versions UI only ever shows the newest 50.
  try {
    await sql`
      DELETE FROM share_versions
      WHERE share_id = ${report.id}
        AND id NOT IN (
          SELECT id FROM share_versions
          WHERE share_id = ${report.id}
          ORDER BY version DESC
          LIMIT 50
        )
    `;
  } catch (err) {
    console.error("share_versions retention trim failed:", err);
  }
  return null;
}

/** True when a report has no copy yet, or the newest is older than the window. */
async function isCopyDue(sql: Sql, id: string): Promise<boolean> {
  try {
    const [row] = await sql`SELECT MAX(created_at) AS latest FROM share_versions WHERE share_id = ${id}`;
    return !row?.latest || Date.now() - new Date(row.latest as string).getTime() > COALESCE_WINDOW_MINUTES * 60_000;
  } catch (err) {
    // Fail open: a missed copy loses revert history.
    console.error("share_versions coalesce check failed:", err);
    return true;
  }
}

/**
 * True for a draft from before the paste limit. Drafts have no history page, so
 * such a draft is never overwritten, and publishing a shorter version of it
 * does not delete it. It stays on the dashboard until the owner deletes it.
 */
export async function isLongDraft(sql: Sql, id: string, ownerId: string): Promise<boolean> {
  // No length in SQL: Postgres counts an emoji as one character, the paste limit counts two.
  const [draft] = await sql`SELECT data FROM shares WHERE id = ${id} AND owner_id = ${ownerId} AND is_draft = TRUE`;
  return pasteLengthError(draft?.data) !== null;
}
