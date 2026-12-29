import { getDb } from "@/lib/db";
import { apiGuard } from "@/lib/security/api-guard";
import { ShareIdSchema } from "@/lib/api/ids";
import { clerkDisplayName } from "@/lib/api/display-name";
import { reportJson } from "@/lib/api/report-json";
import { readJsonBody } from "@/lib/api/json-body";
import { isAcceptedCollaborator } from "@/lib/collaboration-access";
import { auth, currentUser } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";

/**
 * GET /api/share/{id}/versions
 * Returns version history for a shared report.
 * Only accessible by the owner or collaborators.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await apiGuard(request, { rateLimit: { key: "versions-read", max: 30 } });
  if (guard) return guard;

  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const idResult = ShareIdSchema.safeParse(id);
    if (!idResult.success) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const sql = getDb();

    // Verify ownership or collaborator status
    const shareRows = await sql`
      SELECT owner_id, COALESCE(version, 1) AS current_version FROM shares WHERE id = ${id} AND deleted_at IS NULL
    `;
    if (shareRows.length === 0) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const isOwner = shareRows[0].owner_id === userId;
    if (!isOwner && !(await isAcceptedCollaborator(sql, id, userId))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Fetch version history (metadata only — no full data blobs)
    const versions = await sql`
      SELECT sv.version, sv.editor_name, sv.created_at,
             COALESCE(ec.sections, '[]'::jsonb) AS sections
      FROM share_versions sv
      LEFT JOIN edit_changelog ec ON ec.share_id = sv.share_id AND ec.version = sv.version
      WHERE sv.share_id = ${id}
      ORDER BY sv.version DESC
      LIMIT 50
    `;

    return NextResponse.json({
      currentVersion: Number(shareRows[0].current_version),
      versions: versions.map((v) => ({
        version: Number(v.version),
        editorName: v.editor_name ?? null,
        sections: v.sections ?? [],
        createdAt: (v.created_at as Date).toISOString(),
      })),
    });
  } catch (e) {
    console.error("Version history error:", e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

/**
 * POST /api/share/{id}/versions
 * Revert to a specific version. Creates a new version with the old data.
 * Body: { version: number }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await apiGuard(request, { rateLimit: { key: "versions-write", max: 10 } });
  if (guard) return guard;

  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const idResult = ShareIdSchema.safeParse(id);
    if (!idResult.success) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const json = await readJsonBody(request);
    if ("error" in json) return json.error;
    const body = json.body as { version: unknown };
    const targetVersion = Number(body.version);
    if (!Number.isInteger(targetVersion) || targetVersion < 1) {
      return NextResponse.json({ error: "Invalid version" }, { status: 400 });
    }

    const sql = getDb();

    // Verify ownership or collaborator status
    const shareRows = await sql`
      SELECT owner_id, edit_token, data, COALESCE(version, 1) AS current_version
      FROM shares WHERE id = ${id} AND deleted_at IS NULL
    `;
    if (shareRows.length === 0) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const isOwner = shareRows[0].owner_id === userId;
    if (!isOwner && !(await isAcceptedCollaborator(sql, id, userId))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Fetch the target version snapshot
    const versionRows = await sql`
      SELECT data FROM share_versions WHERE share_id = ${id} AND version = ${targetVersion}
    `;
    if (versionRows.length === 0) {
      return NextResponse.json({ error: "Version not found" }, { status: 404 });
    }

    const currentVersion = Number(shareRows[0].current_version);

    // Both writes are checked before anything is stored. A current report over the
    // paste limit has to be shortened first: that save keeps the original in the
    // history. A version over the limit can be read and compared, not restored.
    const snapshot = reportJson(shareRows[0].data);
    if ("error" in snapshot) return snapshot.error;
    const reverted = reportJson(versionRows[0].data);
    if ("error" in reverted) return reverted.error;

    // Snapshot current state before reverting
    const user = await currentUser();
    const editorName = clerkDisplayName(user, "Unknown");

    // Snapshot the current state AND apply the revert atomically. Previously the
    // snapshot INSERT was fire-and-forget (swallowed .catch) and the UPDATE ran
    // separately, so a crash between them could bump the version without ever
    // preserving the pre-revert state. Batch both in a single transaction so
    // either both land or neither does.
    let newVersion: number;
    try {
      const results = await sql.transaction([
        sql`
          INSERT INTO share_versions (share_id, version, data, editor_id, editor_name)
          VALUES (${id}, ${currentVersion}, ${snapshot.json}::jsonb, ${userId}, ${editorName})
          ON CONFLICT (share_id, version) DO NOTHING
        `,
        sql`
          UPDATE shares
          SET data = ${reverted.json}::jsonb, updated_at = NOW(), version = COALESCE(version, 1) + 1
          WHERE id = ${id}
          RETURNING COALESCE(version, 1) AS version
        `,
      ]);
      const updateRows = results[1] as Array<{ version: number }>;
      if (!updateRows || updateRows.length === 0) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      newVersion = Number(updateRows[0].version);
    } catch (txErr) {
      console.error("Version revert transaction failed:", txErr);
      return NextResponse.json({ error: "Failed to revert" }, { status: 500 });
    }

    // Record revert in changelog (non-critical). Awaited so the lambda can't
    // freeze mid-write; the catch keeps a failure from failing the revert.
    await sql`
      INSERT INTO edit_changelog (share_id, version, editor_id, editor_name, sections)
      VALUES (${id}, ${newVersion}, ${userId}, ${editorName}, ${JSON.stringify([`Reverted to version ${targetVersion}`])}::jsonb)
    `.catch(() => {});

    return NextResponse.json({
      success: true,
      newVersion,
      revertedTo: targetVersion,
    });
  } catch (e) {
    console.error("Version revert error:", e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
