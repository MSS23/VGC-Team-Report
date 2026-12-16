import { apiGuard } from "@/lib/security/api-guard";
import { collaborationAccess } from "@/lib/collaboration-access";
import { NextResponse } from "next/server";

/**
 * GET /api/changelog/{shareId}
 *
 * Returns the edit changelog for a shared report.
 * Only accessible to authenticated owners and accepted collaborators.
 *
 * The id check, the auth check and the editor check all come from
 * `collaborationAccess` (400 / 401 / 403) so this route can never drift from
 * the other collaboration routes — an unvalidated share id used to reach the
 * database here.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ shareId: string }> }
) {
  try {
    const { shareId } = await params;
    const guard = await apiGuard(request, { rateLimit: { key: "changelog", max: 30 } });
    if (guard) return guard;

    const access = await collaborationAccess(shareId);
    if (access.error) return access.error;
    const { sql } = access;

    // Fetch changelog entries
    const entries = await sql`
      SELECT version, editor_id, editor_name, sections, created_at, COALESCE(is_published, FALSE) as is_published
      FROM edit_changelog
      WHERE share_id = ${shareId}
      ORDER BY version DESC
      LIMIT 50
    `;

    return NextResponse.json({
      entries: entries.map((e) => ({
        version: e.version,
        editorName: e.editor_name,
        sections: e.sections,
        isPublished: !!e.is_published,
        createdAt: (e.created_at as Date).toISOString(),
      })),
    });
  } catch (e) {
    console.error("Changelog fetch error:", e);
    return NextResponse.json({ error: "Failed to load changelog" }, { status: 500 });
  }
}
