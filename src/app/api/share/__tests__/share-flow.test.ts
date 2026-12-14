/**
 * Integration tests for the shares INSERT/UPDATE/dedup flow.
 *
 * These tests verify column-level SQL correctness against an embedded Postgres
 * (PGlite, already used by src/app/api/collaboration/__tests__/postgres.test.ts
 * and src/app/api/quick-share/__tests__/postgres.test.ts). They run in-process
 * on every `vitest run`, including CI.
 *
 * This suite was previously `describe.skipIf(!process.env.DATABASE_URL)`:
 * CI sets no DATABASE_URL, so it never ran there and read as coverage it was
 * not providing, while a local run with a real DATABASE_URL inserted
 * `owner_id = "vitest-share-flow-owner"` rows into whatever that pointed at —
 * for this project, the production Neon database. There is no live-database
 * path left: `@/lib/db` is mocked, and the real `ensureTable()` is handed an
 * explicit PGlite client, so DATABASE_URL is never read.
 *
 * VGC-396: the schema below is NOT restated by hand any more. `beforeAll` runs
 * the real `ensureTable()` from src/lib/db.ts against PGlite, so the fixture is
 * byte-for-byte the schema a fresh Neon database gets. A column added to (or
 * removed from) `ensureTable()` shows up here with no edit, which is what the
 * previous hand-written CREATE TABLE could not do — it had grown a `species`
 * column that production dropped under VGC-218 and was missing the
 * `search_vector` column that every share write actually sets.
 *
 * Three past regressions motivate this suite:
 *   - 17-05: INSERT column/value mismatch silently corrupted owner_id
 *   - 24-05: dedup SELECT omitted is_unlisted, silently demoting unlisted → private
 *   - 14-12: fixture schema had drifted from ensureTable() in both directions
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
import { PGlite } from "@electric-sql/pglite";
import { getDb } from "@/lib/db";
import { weightedSearchVector } from "@/lib/api/search-vector";

const SAMPLE_PASTE = `Garchomp @ Life Orb
Ability: Rough Skin
Tera Type: Ground
EVs: 252 Atk / 4 Def / 252 Spe
Jolly Nature
- Earthquake
- Dragon Claw
- Protect
- Rock Slide

Flutter Mane @ Choice Specs
Ability: Protosynthesis
Tera Type: Fairy
EVs: 252 SpA / 4 SpD / 252 Spe
Timid Nature
- Moonblast
- Shadow Ball
- Dazzling Gleam
- Protect`;

const TEST_OWNER = "vitest-share-flow-owner";

const BASE_STATE = {
  paste: SAMPLE_PASTE,
  matchupPlans: [],
  creatorName: "Test Creator",
  teamSummary: "Test summary",
  tournamentName: "Test Regional",
};

/** Same shape route.ts hands to weightedSearchVector on every share write. */
function searchFields(state: typeof BASE_STATE) {
  return {
    creator: state.creatorName,
    tournament: state.tournamentName,
    paste: state.paste,
    summary: state.teamSummary,
  };
}

function makeId(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function makeToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const db = new PGlite();

/** Statements ensureTable() logged as skipped, i.e. SQL PGlite refused. */
const skippedStatements: string[] = [];

describe("shares INSERT/UPDATE/dedup — SQL column correctness", () => {
  let sql: ReturnType<typeof getDb>;

  beforeAll(async () => {
    // Lazy like Neon's client: a query runs only when awaited, so a nested
    // fragment (e.g. weightedSearchVector) is inlined into its parent instead
    // of being stringified as a Promise.
    type Fragment = { strings: TemplateStringsArray; values: unknown[] };
    const compile = (f: Fragment, params: unknown[]): string => f.strings.reduce((text, chunk, i) => {
      if (i === 0) return chunk;
      const value = f.values[i - 1];
      if (value && typeof value === "object" && "strings" in value) {
        return text + compile(value as Fragment, params) + chunk;
      }
      params.push(value);
      return text + `$${params.length}` + chunk;
    }, "");

    const adapter = ((strings: TemplateStringsArray, ...values: unknown[]) => {
      const fragment: Fragment & PromiseLike<unknown[]> = {
        strings,
        values,
        then(resolve, reject) {
          const params: unknown[] = [];
          const query = compile(fragment, params);
          return db.query(query, params).then((r) => r.rows).then(resolve, reject);
        },
      };
      return fragment;
    }) as never;

    vi.mocked(getDb).mockReturnValue(adapter);
    sql = getDb();

    // Derive the fixture from the real provisioner rather than restating it.
    // `@/lib/db` is mocked for getDb, so reach past the mock for ensureTable;
    // the explicit client means its own getDb() is never called.
    const { ensureTable } = await vi.importActual<typeof import("@/lib/db")>("@/lib/db");
    const warn = vi.spyOn(console, "warn").mockImplementation((...args: unknown[]) => {
      if (String(args[0]).startsWith("Migration statement skipped")) {
        skippedStatements.push(args.map(String).join(" "));
      }
    });
    await ensureTable(adapter);
    warn.mockRestore();
  }, 120000);

  // Each test owns the table outright: the dedup SELECT below is reproduced
  // verbatim from route.ts, so it must not be able to match a row another test
  // in this file left behind.
  beforeEach(async () => {
    await db.exec("TRUNCATE shares");
  });

  afterAll(async () => {
    await db.close();
  });

  // ── 0. The fixture really is ensureTable()'s schema ────────────────────────
  it("provisions the fixture from ensureTable() with no statement skipped", () => {
    // A skipped statement means PGlite refused SQL that Neon accepts, which
    // would silently hand the tests below a different schema from production.
    expect(skippedStatements).toEqual([]);
  });

  it("gives shares exactly the columns ensureTable() defines — no hand-maintained copy", async () => {
    const rows = await db.query<{ column_name: string }>(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'shares' ORDER BY column_name"
    );
    const columns = rows.rows.map((r) => r.column_name);
    // Every column the /api/share write path touches must be present.
    expect(columns).toEqual(expect.arrayContaining([
      "id", "edit_token", "data", "created_at", "updated_at", "version",
      "is_public", "is_unlisted", "view_count", "owner_id", "forked_from_id",
      "deleted_at", "is_draft", "search_vector",
    ]));
    // VGC-218 dropped shares.species; nothing reads or writes it. If it comes
    // back, the write amplification that migration removed is back with it.
    expect(columns).not.toContain("species");
  });

  // ── 1. INSERT ──────────────────────────────────────────────────────────────
  it("INSERT writes all columns correctly — owner_id must not be clobbered", async () => {
    const id = makeId();
    const editToken = makeToken();

    await sql`
      INSERT INTO shares (id, edit_token, data, version, is_public, is_unlisted, owner_id, search_vector)
      VALUES (
        ${id},
        ${editToken},
        ${JSON.stringify(BASE_STATE)}::jsonb,
        1,
        false,
        false,
        ${TEST_OWNER},
        ${weightedSearchVector(sql, searchFields(BASE_STATE))}
      )
    `;

    const rows = await sql`
      SELECT id, edit_token, version, is_public, is_unlisted, owner_id,
             search_vector::text AS search_vector,
             search_vector @@ to_tsquery('english', 'garchomp') AS paste_searchable,
             data->>'creatorName' AS creator_name
      FROM shares WHERE id = ${id}
    `;

    expect(rows).toHaveLength(1);
    const row = rows[0];

    // Core identity columns
    expect(row.id).toBe(id);
    expect(row.edit_token).toBe(editToken);
    expect(row.owner_id).toBe(TEST_OWNER);

    // Payload integrity
    expect(row.version).toBe(1);
    expect(row.is_public).toBe(false);
    expect(row.is_unlisted).toBe(false);
    expect(row.creator_name).toBe(BASE_STATE.creatorName);

    // search_vector is written, and written with the production weights
    // (creator/tournament A, paste B, summary C). The old fixture had no such
    // column, so this whole class of mismatch was invisible (VGC-396).
    expect(row.paste_searchable).toBe(true);
    expect(row.search_vector).toMatch(/'creator':\d+A/);
    expect(row.search_vector).toMatch(/'region':\d+A/);
    expect(row.search_vector).toMatch(/'garchomp':\d+B/);
    expect(row.search_vector).toMatch(/'summari':\d+C/);
  });

  // ── 2. UPDATE via edit_token ───────────────────────────────────────────────
  it("UPDATE via edit_token: owner_id not clobbered, version increments, data and search_vector update", async () => {
    const id = makeId();
    const editToken = makeToken();

    await sql`
      INSERT INTO shares (id, edit_token, data, version, is_public, is_unlisted, owner_id, search_vector)
      VALUES (
        ${id}, ${editToken}, ${JSON.stringify(BASE_STATE)}::jsonb,
        1, false, false, ${TEST_OWNER}, ${weightedSearchVector(sql, searchFields(BASE_STATE))}
      )
    `;

    const updatedState = { ...BASE_STATE, teamSummary: "Updated summary" };
    await sql`
      UPDATE shares
      SET data       = ${JSON.stringify(updatedState)}::jsonb,
          updated_at = NOW(),
          version    = COALESCE(version, 1) + 1,
          is_public  = false,
          is_unlisted = false,
          search_vector = ${weightedSearchVector(sql, searchFields(updatedState))}
      WHERE id = ${id} AND edit_token = ${editToken}
    `;

    const rows = await sql`
      SELECT owner_id, version, is_public, is_unlisted,
             search_vector::text AS search_vector,
             data->>'teamSummary' AS team_summary
      FROM shares WHERE id = ${id}
    `;

    expect(rows).toHaveLength(1);
    const row = rows[0];

    // owner_id must survive the UPDATE (this was the 17-05 regression)
    expect(row.owner_id).toBe(TEST_OWNER);

    // version incremented
    expect(row.version).toBe(2);

    // data updated
    expect(row.team_summary).toBe("Updated summary");

    // search_vector tracks the new summary instead of going stale or NULL
    expect(row.search_vector).toMatch(/'updat':\d+C/);

    // visibility unchanged
    expect(row.is_public).toBe(false);
    expect(row.is_unlisted).toBe(false);
  });

  // ── 3. Dedup SELECT must include is_unlisted (the 24-05 regression) ────────
  it("dedup SELECT includes is_unlisted so unlisted shares are not demoted to private", async () => {
    const id = makeId();
    const editToken = makeToken();

    // Create an unlisted share
    await sql`
      INSERT INTO shares (id, edit_token, data, version, is_public, is_unlisted, owner_id, search_vector)
      VALUES (
        ${id}, ${editToken}, ${JSON.stringify(BASE_STATE)}::jsonb,
        1, false, true, ${TEST_OWNER}, ${weightedSearchVector(sql, searchFields(BASE_STATE))}
      )
    `;

    // Replicate the dedup query from route.ts exactly, including is_unlisted
    const dupRows = await sql`
      SELECT id, edit_token, COALESCE(version, 1) AS version, is_public, is_unlisted
      FROM shares
      WHERE owner_id = ${TEST_OWNER}
        AND deleted_at IS NULL
        AND is_draft = FALSE
        AND data->>'paste' = ${SAMPLE_PASTE}
      ORDER BY updated_at DESC
      LIMIT 1
    `;

    expect(dupRows).toHaveLength(1);
    const dup = dupRows[0];

    // is_unlisted must be in the SELECT result (24-05 bug: it was omitted)
    expect(dup.is_unlisted).toBeDefined();
    expect(dup.is_unlisted).toBe(true);

    // Confirm the dedup UPDATE preserves unlisted status
    const reShared = { ...BASE_STATE, teamSummary: "Re-shared" };
    await sql`
      UPDATE shares
      SET data        = ${JSON.stringify(reShared)}::jsonb,
          updated_at  = NOW(),
          version     = COALESCE(version, 1) + 1,
          is_public   = ${!!dup.is_public},
          is_unlisted = ${dup.is_unlisted as boolean},
          search_vector = ${weightedSearchVector(sql, searchFields(reShared))}
      WHERE id = ${dup.id}
    `;

    const afterRows = await sql`
      SELECT is_unlisted, is_public, version FROM shares WHERE id = ${id}
    `;

    // Unlisted must survive the dedup UPDATE — was silently demoted before the fix
    expect(afterRows[0].is_unlisted).toBe(true);
    expect(afterRows[0].is_public).toBe(false);
    expect(afterRows[0].version).toBe(2);
  });
});
