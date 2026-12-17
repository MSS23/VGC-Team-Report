import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";

/**
 * VGC-379 — GET /api/changelog/{shareId} hand-rolled its auth prologue and
 * accepted any share id, so a malformed id reached the database and came back
 * as a 403 instead of a 400. It now shares `collaborationAccess`, which is the
 * single source for id validation (400), sign-in (401) and the editor check
 * (403) across every collaboration route.
 *
 * The matrix below is the contract: the owner and an accepted collaborator
 * still get their changelog; a pending invitee, an outsider and an anonymous
 * caller still do not.
 */

vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn() }));

import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/lib/db";
import { GET } from "@/app/api/changelog/[shareId]/route";

const db = new PGlite();

const request = () => new Request("https://x.test/api/changelog/live0001");
const ctx = (shareId: string) => ({ params: Promise.resolve({ shareId }) });
const signedInAs = (userId: string | null) => vi.mocked(auth).mockResolvedValue({ userId } as never);

beforeAll(async () => {
  await db.exec(`CREATE TABLE shares (id TEXT PRIMARY KEY, owner_id TEXT, deleted_at TIMESTAMPTZ);
    CREATE TABLE collaborators (share_id TEXT, user_id TEXT, status TEXT);
    CREATE TABLE edit_changelog (share_id TEXT, version INTEGER, editor_id TEXT, editor_name TEXT,
      sections JSONB, is_published BOOLEAN, created_at TIMESTAMPTZ DEFAULT NOW());`);
  vi.mocked(getDb).mockReturnValue((async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = strings.reduce((acc, fragment, i) => acc + (i ? `$${i}` : "") + fragment, "");
    return (await db.query(query, values)).rows;
  }) as never);
}, 30000);

beforeEach(async () => {
  vi.clearAllMocks();
  await db.exec(`TRUNCATE shares, collaborators, edit_changelog;
    INSERT INTO shares VALUES ('live0001', 'owner', NULL), ('gone0001', 'owner', NOW());
    INSERT INTO collaborators VALUES
      ('live0001', 'accepted', 'accepted'), ('live0001', 'legacy', NULL), ('live0001', 'invited', 'pending');
    INSERT INTO edit_changelog (share_id, version, editor_id, editor_name, sections, is_published)
      VALUES ('live0001', 1, 'owner', 'Trainer', '["overview"]', TRUE);`);
});

afterAll(async () => { await db.close(); });

describe("GET /api/changelog/{shareId}", () => {
  it.each([
    ["owner", 200],
    ["accepted", 200],
    ["legacy", 200],
    ["invited", 403],
    ["stranger", 403],
  ])("signed in as %s -> %i", async (userId, expected) => {
    signedInAs(userId);
    const response = await GET(request(), ctx("live0001"));
    expect(response.status).toBe(expected);
  });

  it("still returns the entries to an editor", async () => {
    signedInAs("accepted");
    const response = await GET(request(), ctx("live0001"));
    expect(response.status).toBe(200);
    const { entries } = await response.json();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ version: 1, editorName: "Trainer", isPublished: true });
  });

  it("rejects an anonymous caller with 401", async () => {
    signedInAs(null);
    expect((await GET(request(), ctx("live0001"))).status).toBe(401);
  });

  it("denies the owner of a soft-deleted report", async () => {
    signedInAs("owner");
    expect((await GET(request(), ctx("gone0001"))).status).toBe(403);
  });

  it.each(["short", "has_under", "toolongid9", "' OR 1=1 --"])(
    "rejects the malformed id %j with 400 before signing anyone in",
    async (shareId) => {
      signedInAs("owner");
      const response = await GET(request(), ctx(shareId));
      expect(response.status).toBe(400);
      expect(vi.mocked(auth)).not.toHaveBeenCalled();
    },
  );
});
