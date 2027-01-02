/**
 * VGC-411 regression (residual of VGC-253): ownership was bound to the
 * exact-case `name` primary key while every read matches LOWER(name). A creator
 * holding `WolfeyVGC` could therefore be shadowed by an attacker claiming
 * `wolfeyvgc` or `WOLFEYVGC`: the INSERT hit no conflict, so a SECOND row
 * answered the same creator page, and the ORDER BY tiebreak decided whose bio,
 * socials and avatar rendered under the established creator's name.
 *
 * Runs against real Postgres (PGlite) with the production-shaped schema,
 * including the unique index on LOWER(name) that ensureTable() creates, because
 * the fix is the agreement between that index and a write that claims a name
 * case insensitively.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";

vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@/lib/posthog-server", () => ({ captureServerEvent: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), currentUser: vi.fn() }));

import { currentUser } from "@clerk/nextjs/server";
import { getDb } from "@/lib/db";
import { pgliteSql } from "@/test-utils/pglite-sql";
import { PUT } from "../route";

const db = new PGlite();

type ProfileRow = { name: string; user_id: string | null; bio: string | null };

beforeAll(async () => {
  // Mirrors creator_profiles as ensureTable() builds it in src/lib/db.ts,
  // including the VGC-411 unique index on LOWER(name).
  await db.exec(`
    CREATE TABLE creator_profiles (
      name TEXT PRIMARY KEY,
      bio TEXT,
      twitter TEXT,
      discord TEXT,
      youtube TEXT,
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      is_public BOOLEAN DEFAULT TRUE,
      accent_theme TEXT,
      avatar_url TEXT,
      user_id TEXT
    );
    CREATE UNIQUE INDEX idx_creator_profiles_name_lower ON creator_profiles (LOWER(name));
  `);
}, 30_000);

beforeEach(async () => {
  await db.exec("TRUNCATE creator_profiles");
  vi.mocked(getDb).mockReturnValue(pgliteSql(db) as never);
});

afterAll(async () => { await db.close(); });

/** Signs in as a Clerk account whose display name resolves to `name`. */
function signIn(id: string, name: string) {
  vi.mocked(currentUser).mockResolvedValue({ id, firstName: null, lastName: null, username: name, imageUrl: null } as never);
}

function saveRequest(body: Record<string, unknown>) {
  return new Request("https://example.test/api/user/profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function rows() {
  return (await db.query<ProfileRow>("SELECT name, user_id, bio FROM creator_profiles ORDER BY name")).rows;
}

describe("PUT /api/user/profile — a differently-cased name cannot take over a creator page (VGC-411)", () => {
  it.each(["wolfeyvgc", "WOLFEYVGC", "WoLfEyVgC"])(
    "rejects an attacker claiming %s against the established WolfeyVGC",
    async (attackerName) => {
      signIn("user_victim", "WolfeyVGC");
      expect((await PUT(saveRequest({ bio: "Real bio", twitter: "wolfeyvgc" }))).status).toBe(200);

      signIn("user_attacker", attackerName);
      const response = await PUT(saveRequest({ bio: "Follow my scam link", twitter: "attacker" }));

      expect(response.status).toBe(409);
      expect((await response.json()).error).toMatch(/another account/i);

      // The takeover worked by adding a second row answering the same page.
      const saved = await rows();
      expect(saved).toHaveLength(1);
      expect(saved[0]).toMatchObject({ name: "WolfeyVGC", user_id: "user_victim", bio: "Real bio" });
    },
  );

  it("claims a legacy row whose casing differs instead of adding a rival row", async () => {
    await db.exec("INSERT INTO creator_profiles (name, bio, user_id) VALUES ('WolfeyVGC', 'Legacy bio', NULL)");

    signIn("user_victim", "wolfeyvgc");
    expect((await PUT(saveRequest({ bio: "Claimed bio" }))).status).toBe(200);

    const saved = await rows();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ user_id: "user_victim", bio: "Claimed bio" });

    // Once claimed, no casing of the name is up for grabs any more.
    signIn("user_attacker", "WOLFEYVGC");
    expect((await PUT(saveRequest({ bio: "Too late" }))).status).toBe(409);
    expect((await rows())[0].bio).toBe("Claimed bio");
  });

  it("keeps the owner's display casing and never duplicates their own row", async () => {
    signIn("user_victim", "WolfeyVGC");
    expect((await PUT(saveRequest({ bio: "First draft" }))).status).toBe(200);

    // The owner re-cases their Clerk display name and saves again.
    signIn("user_victim", "wolfeyVGC");
    expect((await PUT(saveRequest({ bio: "Second draft" }))).status).toBe(200);

    const saved = await rows();
    expect(saved).toHaveLength(1);
    // Stored name is the casing it was created with — the fix normalises the
    // match, not the value a visitor sees.
    expect(saved[0]).toMatchObject({ name: "WolfeyVGC", user_id: "user_victim", bio: "Second draft" });
  });

  it("still lets a creator claim a name nobody holds", async () => {
    signIn("user_new", "NewCreator");
    expect((await PUT(saveRequest({ bio: "Hello" }))).status).toBe(200);
    expect(await rows()).toHaveLength(1);
    expect((await rows())[0]).toMatchObject({ name: "NewCreator", user_id: "user_new" });
  });

  it("does not let another account claim a legacy row beside an owned one", async () => {
    // Duplicates older than the unique index, so the index cannot exist here.
    await db.exec(`
      DROP INDEX idx_creator_profiles_name_lower;
      INSERT INTO creator_profiles (name, bio, user_id) VALUES ('WolfeyVGC', 'Legacy bio', NULL), ('wolfeyvgc', 'Real bio', 'user_victim');
    `);
    try {
      signIn("user_attacker", "WolfeyVGC");
      expect((await PUT(saveRequest({ bio: "Scam" }))).status).toBe(409);
      expect((await rows()).map((row) => row.bio).sort()).toEqual(["Legacy bio", "Real bio"]);

      signIn("user_victim", "WolfeyVGC");
      expect((await PUT(saveRequest({ bio: "New bio" }))).status).toBe(200);

      // A free name still has one row, whatever the casing of the second claim.
      signIn("user_new", "NewCreator");
      expect((await PUT(saveRequest({ isPublic: false }))).status).toBe(200);
      signIn("user_attacker", "newcreator");
      expect((await PUT(saveRequest({ bio: "Scam" }))).status).toBe(409);
    } finally {
      await db.exec("TRUNCATE creator_profiles; CREATE UNIQUE INDEX idx_creator_profiles_name_lower ON creator_profiles (LOWER(name))");
    }
  });
});
