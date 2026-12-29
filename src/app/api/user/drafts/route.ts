import { getDb } from "@/lib/db";
import { extractSpecies } from "@/lib/utils/extract-species";
import { draftIdFor, generateAlphanumericId, generateEditToken, ShareIdSchema } from "@/lib/api/ids";
import { readJsonBody } from "@/lib/api/json-body";
import { reportJson } from "@/lib/api/report-json";
import { isLongDraft } from "@/lib/api/report-history";
import { apiGuard } from "@/lib/security/api-guard";
import { auth } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
// Server-only route: import the schemas module directly so this path keeps a
// static zod import. `url-codec.ts` no longer re-exports the schemas (VGC-256)
// because it sits in the homepage client graph.
import { ShareableStateSchema } from "@/lib/sharing/url-codec.schemas";
import { isSamplePaste } from "@/lib/parser/sample-paste";

const DraftBodySchema = z.object({
  // Reuse the canonical report schema so drafts cannot silently lose newly
  // added fields when they are saved and resumed later.
  state: ShareableStateSchema,
  // The app sends null until a draft exists: create one and return its id.
  draftId: z.string().nullish(),
  // One for each new team, so a create that is sent twice makes one draft. Older clients send none.
  creationKey: z.uuid().nullish(),
});

/** GET /api/user/drafts — list user's draft reports */
export async function GET(request: NextRequest) {
  const guard = await apiGuard(request, { rateLimit: { key: "user-drafts", max: 30 } });
  if (guard) return guard;

  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sql = getDb();

    // Single draft fetch with full data (for resuming)
    const draftId = request.nextUrl.searchParams.get("id");
    if (draftId) {
      const rows = await sql`
        SELECT id, data, created_at, updated_at
        FROM shares
        WHERE id = ${draftId} AND owner_id = ${userId} AND is_draft = TRUE AND deleted_at IS NULL
      `;
      if (rows.length === 0) {
        return NextResponse.json({ drafts: [] });
      }
      const row = rows[0];
      return NextResponse.json({
        drafts: [{
          id: row.id as string,
          data: row.data,
          createdAt: (row.created_at as Date).toISOString(),
          updatedAt: (row.updated_at as Date).toISOString(),
        }],
      });
    }

    const rows = await sql`
      SELECT id, data, created_at, updated_at
      FROM shares
      WHERE owner_id = ${userId} AND is_draft = TRUE AND deleted_at IS NULL
      ORDER BY updated_at DESC
      LIMIT 20
    `;

    const drafts = rows.map((row) => {
      const data = row.data as Record<string, unknown>;
      const paste = (data.paste as string) ?? "";
      return {
        id: row.id as string,
        species: extractSpecies(paste),
        tournamentName: (data.tournamentName as string) || undefined,
        creatorName: (data.creatorName as string) || undefined,
        teamSummary: (data.teamSummary as string) || undefined,
        createdAt: (row.created_at as Date).toISOString(),
        updatedAt: (row.updated_at as Date).toISOString(),
      };
    });

    return NextResponse.json({ drafts });
  } catch (e) {
    console.error("User drafts error:", e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

/** POST /api/user/drafts — create or update a draft */
export async function POST(request: NextRequest) {
  const guard = await apiGuard(request, { rateLimit: { key: "user-drafts-save", max: 60 }, maxBodySize: 512_000 });
  if (guard) return guard;

  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const json = await readJsonBody(request);
    if ("error" in json) return json.error;
    const parsed = DraftBodySchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }

    const { state, draftId, creationKey } = parsed.data;
    const stored = reportJson(state);
    if ("error" in stored) return stored.error;

    // Never save sample teams
    if (isSamplePaste(state.paste)) {
      return NextResponse.json({ error: "Sample teams cannot be saved as drafts" }, { status: 400 });
    }

    const sql = getDb();

    // Update existing draft
    if (draftId && !(await isLongDraft(sql, draftId, userId))) {
      const rows = await sql`
        UPDATE shares
        SET data = ${stored.json}::jsonb, updated_at = NOW()
        WHERE id = ${draftId} AND owner_id = ${userId} AND is_draft = TRUE AND deleted_at IS NULL
        RETURNING id
      `;
      if (rows.length > 0) {
        return NextResponse.json({ id: draftId, updated: true });
      }
      // Draft not found — fall through to create new
    }

    // Create a new draft, or update the one that an earlier request with this key created.
    // No row comes back when that id is no longer an open draft of this owner. Then take a new id.
    const newId = generateAlphanumericId(8);
    for (const id of creationKey ? [await draftIdFor(userId, creationKey), newId] : [newId]) {
      const [row] = await sql`
        INSERT INTO shares (id, edit_token, data, version, is_public, is_draft, owner_id)
        VALUES (${id}, ${generateEditToken()}, ${stored.json}::jsonb, 1, FALSE, TRUE, ${userId})
        ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
        WHERE shares.owner_id = EXCLUDED.owner_id AND shares.is_draft = TRUE AND shares.deleted_at IS NULL
        RETURNING id, updated_at > created_at AS updated
      `;
      if (row) return NextResponse.json({ id: row.id, updated: row.updated });
    }
    throw new Error("No free draft id");
  } catch (e) {
    console.error("Draft save error:", e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

/** DELETE /api/user/drafts — delete a draft */
export async function DELETE(request: NextRequest) {
  const guard = await apiGuard(request, { rateLimit: { key: "user-drafts-del", max: 30 } });
  if (guard) return guard;

  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const json = await readJsonBody(request);
    if ("error" in json) return json.error;
    const raw = json.body as { draftId?: unknown };
    if (!raw.draftId) {
      return NextResponse.json({ error: "Missing draftId" }, { status: 400 });
    }
    const parsedId = ShareIdSchema.safeParse(raw.draftId);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid draftId" }, { status: 400 });
    }
    const draftId = parsedId.data;

    const sql = getDb();
    await sql`
      DELETE FROM shares
      WHERE id = ${draftId} AND owner_id = ${userId} AND is_draft = TRUE
    `;

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("Draft delete error:", e);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
