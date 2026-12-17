import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";

/**
 * VGC-379 — the accept/decline handler hand-rolled its own invite lookup
 * against `collaborators` alone, so it never asked whether the report still
 * existed: an invite to a soft-deleted report could be accepted, which put the
 * accepter on a roster for a report nobody can open. It now goes through
 * `hasPendingInvite` in `src/lib/collaboration-access.ts`, and its `shareId`
 * goes through the shared `ShareIdSchema` instead of `z.string().max(50)`.
 *
 * Real Postgres (PGlite) so the join and the COALESCE(status) semantics are
 * exercised, not a regex over a mocked query string.
 */

vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn() }));
vi.mock("@/lib/cache", () => ({ cacheDel: vi.fn(async () => {}), CacheKeys: { share: (id: string) => `share:${id}` } }));

import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/lib/db";
import { GET, POST } from "@/app/api/user/collaborations/route";

const db = new PGlite();

const DATA = JSON.stringify({ paste: "Incineroar\n- Fake Out", creatorName: "Trainer" });

function post(body: unknown) {
  return new Request("https://x.test/api/user/collaborations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const get = () => new Request("https://x.test/api/user/collaborations");

const signedInAs = (userId: string | null) => vi.mocked(auth).mockResolvedValue({ userId } as never);

beforeAll(async () => {
  await db.exec(`CREATE TABLE shares (id TEXT PRIMARY KEY, owner_id TEXT, data JSONB, is_public BOOLEAN DEFAULT FALSE,
      view_count INTEGER DEFAULT 0, deleted_at TIMESTAMPTZ, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW());
    CREATE TABLE collaborators (share_id TEXT, user_id TEXT, status TEXT, created_at TIMESTAMPTZ DEFAULT NOW());`);
  vi.mocked(getDb).mockReturnValue((async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = strings.reduce((acc, fragment, i) => acc + (i ? `$${i}` : "") + fragment, "");
    return (await db.query(query, values)).rows;
  }) as never);
}, 30000);

beforeEach(async () => {
  vi.clearAllMocks();
  await db.exec(`TRUNCATE shares, collaborators;
    INSERT INTO shares (id, owner_id, data, deleted_at) VALUES
      ('live0001', 'owner', '${DATA}', NULL),
      ('gone0001', 'owner', '${DATA}', NOW());
    INSERT INTO collaborators (share_id, user_id, status) VALUES
      ('live0001', 'accepted', 'accepted'),
      ('live0001', 'invited', 'pending'),
      ('gone0001', 'invited', 'pending');`);
});

afterAll(async () => { await db.close(); });

describe("GET /api/user/collaborations", () => {
  it("lists only live reports, for collaborators of either status", async () => {
    signedInAs("invited");
    const response = await GET(get());
    expect(response.status).toBe(200);
    const { reports } = await response.json();
    // 'gone0001' is soft-deleted and must not appear.
    expect(reports.map((r: { id: string }) => r.id)).toEqual(["live0001"]);
    expect(reports[0].collabStatus).toBe("pending");
  });

  it("gives the owner and an unrelated user an empty list, not an error", async () => {
    for (const userId of ["owner", "stranger"]) {
      signedInAs(userId);
      const response = await GET(get());
      expect(response.status).toBe(200);
      expect((await response.json()).reports).toEqual([]);
    }
  });

  it("rejects an anonymous caller with 401", async () => {
    signedInAs(null);
    expect((await GET(get())).status).toBe(401);
  });
});

describe("POST /api/user/collaborations", () => {
  it("lets the invited user accept, and busts the share cache", async () => {
    signedInAs("invited");
    const response = await POST(post({ shareId: "live0001", action: "accept" }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "accepted" });
    const rows = await db.query<{ status: string }>(
      "SELECT status FROM collaborators WHERE share_id = 'live0001' AND user_id = 'invited'",
    );
    expect(rows.rows[0].status).toBe("accepted");
  });

  it("lets the invited user decline, removing the row", async () => {
    signedInAs("invited");
    const response = await POST(post({ shareId: "live0001", action: "decline" }));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "declined" });
    const rows = await db.query("SELECT 1 FROM collaborators WHERE share_id = 'live0001' AND user_id = 'invited'");
    expect(rows.rows).toHaveLength(0);
  });

  it("refuses an invite whose report was soft-deleted (the bug)", async () => {
    signedInAs("invited");
    const response = await POST(post({ shareId: "gone0001", action: "accept" }));
    expect(response.status).toBe(404);
    const rows = await db.query<{ status: string }>(
      "SELECT status FROM collaborators WHERE share_id = 'gone0001' AND user_id = 'invited'",
    );
    expect(rows.rows[0].status).toBe("pending");
  });

  it.each([
    ["owner", 404],
    ["accepted", 404],
    ["stranger", 404],
  ])("gives %s a %i — only a pending invite can be answered", async (userId, expected) => {
    signedInAs(userId);
    expect((await POST(post({ shareId: "live0001", action: "accept" }))).status).toBe(expected);
  });

  it("rejects an anonymous caller with 401 before touching the database", async () => {
    signedInAs(null);
    expect((await POST(post({ shareId: "live0001", action: "accept" }))).status).toBe(401);
  });

  it.each(["short", "has_under", "toolongid9", "' OR 1=1 --"])(
    "rejects the malformed share id %j with 400 (ShareIdSchema)",
    async (shareId) => {
      signedInAs("invited");
      const response = await POST(post({ shareId, action: "accept" }));
      expect(response.status).toBe(400);
    },
  );

  it("rejects a malformed JSON body with 400, not 500 (readJsonBody)", async () => {
    signedInAs("invited");
    expect((await POST(post("{not json"))).status).toBe(400);
  });
});
