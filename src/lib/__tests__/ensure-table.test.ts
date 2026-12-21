/**
 * VGC-362: `ensureTable()` in src/lib/db.ts is the only provisioner that ever
 * runs — `src/lib/db/migrations/*.sql` are hand-applied and nothing executes
 * them. So a column that reaches production through a migration file but never
 * reaches `ensureTable()` leaves every freshly provisioned database (preview
 * branch, local dev, restored instance) missing it, and the failure surfaces as
 * a runtime INSERT error rather than at provisioning time.
 *
 * This test re-runs that audit automatically: it parses the net effect of the
 * migration files (ADD COLUMN minus DROP COLUMN) and checks it against the
 * schema `ensureTable()` actually builds, in an embedded Postgres. Add a
 * migration file without folding it into `ensureTable()` and this fails.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { ensureTable } from "@/lib/db";

const MIGRATIONS_DIR = join(__dirname, "..", "db", "migrations");

type ColumnRef = { table: string; column: string };

/** Net columns the hand-applied migration files leave behind, and those they remove. */
function parseMigrations(): { added: ColumnRef[]; dropped: ColumnRef[] } {
  const added = new Map<string, ColumnRef>();
  const dropped = new Map<string, ColumnRef>();
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
  expect(files.length).toBeGreaterThan(0);

  for (const file of files) {
    const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8")
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");

    const addRe = /ALTER\s+TABLE\s+(\w+)\s+ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+)/gi;
    const dropRe = /ALTER\s+TABLE\s+(\w+)\s+DROP\s+COLUMN\s+(?:IF\s+EXISTS\s+)?(\w+)/gi;

    for (const [, table, column] of sql.matchAll(addRe)) {
      const ref = { table: table.toLowerCase(), column: column.toLowerCase() };
      added.set(`${ref.table}.${ref.column}`, ref);
      dropped.delete(`${ref.table}.${ref.column}`);
    }
    for (const [, table, column] of sql.matchAll(dropRe)) {
      const ref = { table: table.toLowerCase(), column: column.toLowerCase() };
      dropped.set(`${ref.table}.${ref.column}`, ref);
      added.delete(`${ref.table}.${ref.column}`);
    }
  }

  return { added: [...added.values()], dropped: [...dropped.values()] };
}

const db = new PGlite();
let provisioned: Set<string>;

describe("ensureTable() is the single source of truth for the schema", () => {
  beforeAll(async () => {
    // Lazy tagged-template adapter over PGlite, matching Neon's client shape.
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

    await ensureTable(((strings: TemplateStringsArray, ...values: unknown[]) => {
      const fragment: Fragment & PromiseLike<unknown[]> = {
        strings,
        values,
        then(resolve, reject) {
          const params: unknown[] = [];
          return db.query(compile(fragment, params), params).then((r) => r.rows).then(resolve, reject);
        },
      };
      return fragment;
    }) as never);

    const rows = await db.query<{ table_name: string; column_name: string }>(
      "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'"
    );
    provisioned = new Set(rows.rows.map((r) => `${r.table_name}.${r.column_name}`));
  }, 120000);

  afterAll(async () => {
    await db.close();
  });

  it("provisions every column the hand-applied migration files add", () => {
    const { added } = parseMigrations();
    const missing = added
      .map((ref) => `${ref.table}.${ref.column}`)
      .filter((key) => !provisioned.has(key));
    // Each entry here is a column production has but a fresh database does not.
    expect(missing).toEqual([]);
  });

  it("does not re-create a column a migration file dropped", () => {
    const { dropped } = parseMigrations();
    const resurrected = dropped
      .map((ref) => `${ref.table}.${ref.column}`)
      .filter((key) => provisioned.has(key));
    // shares.species is the live example: added for a Champions meta read path
    // that never shipped, then dropped under VGC-218 as pure write
    // amplification. Re-adding it to ensureTable() brings that cost back.
    expect(resurrected).toEqual([]);
  });

  // VGC-411: creator_profiles is keyed on the exact-case `name` but read with
  // LOWER(name), so `Wolfey` and `wolfey` were two rows answering one creator
  // page and the ORDER BY tiebreak decided whose bio rendered. The unique index
  // is what makes that pair unrepresentable, so a fresh database must have it.
  it("provisions the unique index that stops two creator profiles differing only in case", async () => {
    await db.exec("INSERT INTO creator_profiles (name, bio) VALUES ('WolfeyVGC', 'Owned bio')");
    await expect(
      db.exec("INSERT INTO creator_profiles (name, bio) VALUES ('wolfeyvgc', 'Takeover bio')"),
    ).rejects.toThrow();
    await db.exec("DELETE FROM creator_profiles WHERE LOWER(name) = 'wolfeyvgc'");
  });

  it("reads the migration files it claims to audit", () => {
    const { added, dropped } = parseMigrations();
    expect([...added, ...dropped].length).toBeGreaterThan(0);
  });
});
