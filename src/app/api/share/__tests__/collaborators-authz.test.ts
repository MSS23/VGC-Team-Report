import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";

// Mock the external boundaries, but NOT `@/lib/collaboration-access` — the
// point of these tests is that the route's editor check is the real helper
// (with its `deleted_at` filter) rather than a hand-rolled copy.
vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(),
  currentUser: vi.fn(async () => ({ firstName: "Owner", lastName: null, username: null })),
  clerkClient: vi.fn(),
}));
vi.mock("@/lib/notifications", () => ({ createNotification: vi.fn(async () => undefined) }));
vi.mock("@/lib/cache", () => ({
  cacheDel: vi.fn(async () => undefined),
  CacheKeys: { share: (id: string) => `share:${id}` },
}));
vi.mock("@/lib/posthog-server", () => ({ captureServerEvent: vi.fn() }));
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));

import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/lib/db";
import { DELETE, GET, POST } from "@/app/api/share/[id]/collaborators/route";

// Real Postgres semantics (PGlite) so the soft-delete condition is exercised
// against the helper's actual SQL instead of a hand-written query matcher.
const db = new PGlite();
const sql = (async (strings: TemplateStringsArray, ...values: unknown[]) => {
  const query = strings.reduce((acc, fragment, i) => acc + (i ? `$${i}` : "") + fragment, "");
  return (await db.query(query, values)).rows;
}) as unknown as ReturnType<typeof getDb>;

const LIVE = "live0001";
const DELETED = "gone0001";

function req(id: string, method = "GET", body?: string) {
  return new Request(`https://x.test/api/share/${id}/collaborators`, { method, body });
}
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const signedInAs = (userId: string | null) => vi.mocked(auth).mockResolvedValue({ userId } as never);

beforeAll(async () => {
  await db.exec(`CREATE TABLE shares (id TEXT PRIMARY KEY, owner_id TEXT, deleted_at TIMESTAMPTZ, data JSONB);
    CREATE TABLE collaborators (share_id TEXT, user_id TEXT, user_name TEXT, added_by TEXT,
      status TEXT, created_at TIMESTAMPTZ DEFAULT NOW(), PRIMARY KEY (share_id, user_id));`);
  // PGlite's WASM boot is slow on a loaded CI box; the other PGlite suites use
  // the same allowance.
}, 60000);

beforeEach(async () => {
  await db.exec(`TRUNCATE shares, collaborators;
    INSERT INTO shares (id, owner_id, deleted_at, data) VALUES
      ('${LIVE}', 'owner', NULL, '{"tournamentName":"Regionals"}'::jsonb),
      ('${DELETED}', 'owner', NOW(), '{"tournamentName":"Deleted"}'::jsonb);
    INSERT INTO collaborators (share_id, user_id, user_name, status) VALUES
      ('${LIVE}', 'mate', 'Mate', 'accepted'),
      ('${DELETED}', 'mate', 'Mate', 'accepted');`);
  vi.mocked(getDb).mockReturnValue(sql);
});

afterAll(async () => { await db.close(); });

describe("GET /api/share/[id]/collaborators — editor check", () => {
  it("lists the roster for the owner and for an accepted collaborator", async () => {
    for (const user of ["owner", "mate"]) {
      signedInAs(user);
      const res = await GET(req(LIVE), params(LIVE));
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.ownerId).toBe("owner");
      expect(json.collaborators).toHaveLength(1);
    }
  });

  it("regression: a soft-deleted share must not pass the editor check — the old inline UNION applied `deleted_at IS NULL` to the owner leg only, so an accepted collaborator could still read a deleted report's roster", async () => {
    signedInAs("mate");
    const res = await GET(req(DELETED), params(DELETED));
    expect(res.status).toBe(403);
  });

  it("also refuses the owner of a soft-deleted share", async () => {
    signedInAs("owner");
    const res = await GET(req(DELETED), params(DELETED));
    expect(res.status).toBe(403);
  });

  it("refuses a stranger, a pending invitee and a signed-out caller", async () => {
    await db.exec(`INSERT INTO collaborators (share_id, user_id, user_name, status)
      VALUES ('${LIVE}', 'invited', 'Invited', 'pending');`);
    for (const user of ["stranger", "invited"]) {
      signedInAs(user);
      expect((await GET(req(LIVE), params(LIVE))).status).toBe(403);
    }
    signedInAs(null);
    expect((await GET(req(LIVE), params(LIVE))).status).toBe(401);
  });

  it("rejects an id that is not a share id", async () => {
    signedInAs("owner");
    expect((await GET(req("../../etc"), params("../../etc"))).status).toBe(400);
  });
});

describe("collaborator mutations — body handling and owner-only gate", () => {
  it("returns 400 (not 500) for malformed JSON on POST and DELETE", async () => {
    signedInAs("owner");
    for (const method of ["POST", "DELETE"] as const) {
      const handler = method === "POST" ? POST : DELETE;
      const res = await handler(req(LIVE, method, "{nope"), params(LIVE));
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: "Invalid JSON body" });
    }
  });

  it("still returns 400 for well-formed JSON that fails the schema", async () => {
    signedInAs("owner");
    const res = await POST(req(LIVE, "POST", JSON.stringify({ userId: "" })), params(LIVE));
    expect(res.status).toBe(400);
  });

  it("keeps add/remove owner-only: an accepted collaborator gets 403", async () => {
    signedInAs("mate");
    const body = JSON.stringify({ userId: "someone" });
    expect((await POST(req(LIVE, "POST", body), params(LIVE))).status).toBe(403);
    expect((await DELETE(req(LIVE, "DELETE", body), params(LIVE))).status).toBe(403);
  });

  it("removes a collaborator for the owner", async () => {
    signedInAs("owner");
    const res = await DELETE(req(LIVE, "DELETE", JSON.stringify({ userId: "mate" })), params(LIVE));
    expect(res.status).toBe(200);
    expect((await db.query(`SELECT 1 FROM collaborators WHERE share_id = $1`, [LIVE])).rows).toHaveLength(0);
  });
});
