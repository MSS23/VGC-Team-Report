/**
 * PERF-SSG-DB-FANOUT regression: the Mega guide featured-teams fetch lived
 * inside `src/app/champions/[pokemon]/page.tsx` and ran once per statically
 * generated page — 81 sprited Reg M-C Megas means 81 Neon round-trips on every
 * build (and 81 "No database connection string" lines when there is no
 * `DATABASE_URL`).
 *
 * The assertions worth having are therefore:
 *   1. N callers cause ONE batched query (plus its one like-count query).
 *   2. The rows each Mega gets are identical to the old per-Mega query — this
 *      is a data-fetching change, not a product change.
 *   3. With no `DATABASE_URL`, nothing is queried and exactly one warning is
 *      logged no matter how many pages render.
 *
 * Real Postgres (PGlite) so `unnest(...) CROSS JOIN LATERAL` and the ILIKE
 * patterns are checked by Postgres itself, not by a mock that agrees with me.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";

vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));

import { getDb } from "@/lib/db";
import { getFeaturedTeamsForMega, __resetFeaturedTeamsBatch } from "@/lib/data/featured-teams";
import { pgliteSql } from "@/test-utils/pglite-sql";
import { __resetDatabaseUnavailableWarning } from "@/lib/db-availability";
import { getRegMCMegasWithSprites, getRegMDMegasWithSprites } from "@/lib/data/mega-pokemon";

const db = new PGlite();

/** Every `sql` tagged-template call that reached Postgres this test. */
let queries: string[] = [];

/** `failBatch` makes the batched query throw, forcing the single-Mega fallback. */
function sqlTag({ failBatch = false } = {}) {
  return pgliteSql(db, (query) => {
    queries.push(query);
    if (failBatch && query.includes("CROSS JOIN LATERAL")) throw new Error("batch disabled for test");
  }) as never;
}

async function seed(rows: Array<{ id: string; paste: string; updatedAt: string; privateFields?: unknown }>) {
  for (const r of rows) {
    await db.query(
      "INSERT INTO shares (id, data, created_at, updated_at, view_count, is_public) VALUES ($1, $2, $3, $3, 0, TRUE)",
      [r.id, JSON.stringify({ paste: r.paste, privateFields: r.privateFields }), r.updatedAt],
    );
  }
}

/** The query this module replaced, run verbatim, as the equivalence oracle. */
async function legacyFetch(dataKey: string, megaStone: string): Promise<string[]> {
  const megaSpeciesForm = dataKey
    .split("-")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join("-");
  const res = await db.query<{ id: string }>(
    `SELECT s.id FROM shares s
     WHERE s.is_public = TRUE AND s.deleted_at IS NULL
       AND (s.data->>'paste' ILIKE $1 OR s.data->>'paste' ILIKE $2)
     ORDER BY s.updated_at DESC LIMIT 9`,
    [`%${megaStone}%`, `%${megaSpeciesForm}%`],
  );
  return res.rows.map((r) => r.id);
}

beforeAll(async () => {
  await db.exec(`
    CREATE TABLE shares (id TEXT PRIMARY KEY, data JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW(), view_count INTEGER, is_public BOOLEAN, deleted_at TIMESTAMPTZ);
    CREATE TABLE reactions (id SERIAL PRIMARY KEY, share_id TEXT NOT NULL, reaction_type TEXT, session_id TEXT);
  `);
}, 30_000);

beforeEach(async () => {
  await db.exec("TRUNCATE shares, reactions");
  queries = [];
  __resetFeaturedTeamsBatch();
  __resetDatabaseUnavailableWarning();
  process.env.DATABASE_URL = "postgres://pglite/test";
  vi.mocked(getDb).mockClear();
  vi.mocked(getDb).mockReturnValue(sqlTag());
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.close();
});

describe("getFeaturedTeamsForMega", () => {
  it("fetches once for many callers instead of once per Mega guide page", async () => {
    await seed([
      { id: "a", paste: "Scizor-Mega @ Scizorite", updatedAt: "2026-10-01T00:00:00Z" },
      { id: "b", paste: "Charizard-Mega-Y @ Charizardite Y", updatedAt: "2026-10-02T00:00:00Z" },
    ]);

    const megas = getRegMCMegasWithSprites();
    expect(megas.length).toBeGreaterThan(50); // the fan-out this guards against

    // Every statically generated page, exactly as the build renders them.
    const results = await Promise.all(
      megas.map((m) => getFeaturedTeamsForMega(m.dataKey, m.megaStone)),
    );
    // ...and again sequentially, which is how the build actually interleaves
    // them across workers.
    for (const m of megas) await getFeaturedTeamsForMega(m.dataKey, m.megaStone);

    expect(results).toHaveLength(megas.length);
    // One batched teams query + one batched like-count query. Not 81 of each.
    expect(queries).toHaveLength(2);
    expect(queries.filter((q) => q.includes("CROSS JOIN LATERAL"))).toHaveLength(1);
    expect(getDb).toHaveBeenCalledTimes(1);
  });

  it("returns the same rows, in the same order, as the old per-Mega query", async () => {
    // Charizardite X/Y and the exact Mega form names are the case that broke
    // before (VGC: "Charizard-Mega" is an ILIKE prefix of "Charizard-Mega-X").
    await seed([
      { id: "scizor-1", paste: "Scizor-Mega @ Scizorite", updatedAt: "2026-10-01T00:00:00Z" },
      { id: "scizor-2", paste: "Scizor @ Scizorite", updatedAt: "2026-10-05T00:00:00Z" },
      { id: "zard-x", paste: "Charizard-Mega-X @ Charizardite X", updatedAt: "2026-10-03T00:00:00Z" },
      { id: "zard-y", paste: "Charizard-Mega-Y @ Charizardite Y", updatedAt: "2026-10-04T00:00:00Z" },
      { id: "unrelated", paste: "Flutter Mane @ Booster Energy", updatedAt: "2026-10-06T00:00:00Z" },
    ]);

    const cases: Array<[string, string]> = [
      ["scizor-mega", "Scizorite"],
      ["charizard-mega-x", "Charizardite X"],
      ["charizard-mega-y", "Charizardite Y"],
      ["kangaskhan-mega", "Kangaskhanite"],
    ];
    for (const [dataKey, stone] of cases) {
      const batched = (await getFeaturedTeamsForMega(dataKey, stone)).map((t) => t.id);
      expect(batched).toEqual(await legacyFetch(dataKey, stone));
    }

    // Sanity: the Y page must not pick up the X paste, and vice versa.
    const y = (await getFeaturedTeamsForMega("charizard-mega-y", "Charizardite Y")).map((t) => t.id);
    expect(y).toEqual(["zard-y"]);
  });

  // Regression: a report that hides its items was listed on the guide of its Mega
  // Stone, which told every reader the item.
  it("does not match a Mega Stone that the author hid", async () => {
    await seed([
      { id: "shown", paste: "Scizor @ Scizorite", updatedAt: "2026-10-01T00:00:00Z", privateFields: ["evs"] },
      { id: "hidden", paste: "Scizor @ Scizorite", updatedAt: "2026-10-02T00:00:00Z", privateFields: ["item"] },
      { id: "broken", paste: "Scizor @ Scizorite", updatedAt: "2026-10-03T00:00:00Z", privateFields: "item" },
    ]);
    expect((await getFeaturedTeamsForMega("scizor-mega", "Scizorite")).map((t) => t.id)).toEqual(["shown"]);

    __resetFeaturedTeamsBatch();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(getDb).mockReturnValue(sqlTag({ failBatch: true }));
    expect((await getFeaturedTeamsForMega("scizor-mega", "Scizorite")).map((t) => t.id)).toEqual(["shown"]);
  });

  it("carries like counts through the batch", async () => {
    await seed([{ id: "liked", paste: "Scizor-Mega @ Scizorite", updatedAt: "2026-10-01T00:00:00Z" }]);
    await db.exec(
      "INSERT INTO reactions (share_id, reaction_type, session_id) VALUES ('liked','like','s1'),('liked','like','s2')",
    );
    const teams = await getFeaturedTeamsForMega("scizor-mega", "Scizorite");
    expect(teams.map((t) => [t.id, t.likeCount])).toEqual([["liked", 2]]);
  });

  it("warns once and renders empty for every page when DATABASE_URL is absent", async () => {
    delete process.env.DATABASE_URL;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    const megas = getRegMCMegasWithSprites();
    const results = await Promise.all(
      megas.map((m) => getFeaturedTeamsForMega(m.dataKey, m.megaStone)),
    );

    expect(results.every((r) => r.length === 0)).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1); // not once per page
    expect(error).not.toHaveBeenCalled();
    expect(getDb).not.toHaveBeenCalled(); // nothing even tried to connect
  });

  it("falls back to a single query for an on-demand Mega outside the batch", async () => {
    await seed([{ id: "gone", paste: "Froslass-Mega @ Froslassite", updatedAt: "2026-10-01T00:00:00Z" }]);
    const batchKeys = new Set(getRegMCMegasWithSprites().map((m) => m.dataKey));
    expect(batchKeys.has("not-a-real-mega")).toBe(false);

    const teams = await getFeaturedTeamsForMega("froslass-mega-notprerendered", "Froslassite");
    expect(teams.map((t) => t.id)).toEqual(["gone"]);
    // batch + batch likes + the one-off query (+ its likes)
    expect(queries.filter((q) => q.includes("CROSS JOIN LATERAL"))).toHaveLength(1);
  });

  describe("shared Mega Stone (Tatsugirinite)", () => {
    const TATSUGIRI = ["tatsugiri-curly-mega", "tatsugiri-droopy-mega", "tatsugiri-stretchy-mega"];

    // One paste per case; later updated_at = earlier in each page's list.
    const PASTES: Array<{ id: string; paste: string }> = [
      { id: "curly-bare", paste: "Tatsugiri @ Tatsugirinite\nAbility: Commander" },
      { id: "curly-suffix", paste: "Tatsugiri-Curly (F) @ Tatsugirinite\r\nAbility: Commander" },
      { id: "curly-nick", paste: "Sushi (Tatsugiri) @ Tatsugirinite" },
      { id: "curly-mega-form", paste: "Tatsugiri-Curly-Mega @ Tatsugirinite" },
      { id: "droopy", paste: "Dondozo @ Leftovers\n\nTatsugiri-Droopy @ Tatsugirinite" },
      // Nickname "Tatsugiri" on a Droopy: must be Droopy, not Curly.
      { id: "droopy-nick", paste: "Tatsugiri (Tatsugiri-Droopy) (M) @ Tatsugirinite" },
      { id: "droopy-mega-form", paste: "Tatsugiri-Droopy-Mega @ Tatsugirinite" },
      { id: "stretchy", paste: "tatsugiri-stretchy @ tatsugirinite" },
      // Stone on a non-Tatsugiri; a stoneless Tatsugiri elsewhere on the team.
      { id: "stone-on-other", paste: "Dondozo @ Tatsugirinite\n\nTatsugiri @ Choice Scarf" },
      { id: "no-stone", paste: "Tatsugiri-Droopy @ Life Orb" },
      { id: "heatran", paste: "Heatran @ Heatranite\n\nTatsugiri @ Tatsugirinite" },
      { id: "latias", paste: "Latias @ Latiasite" },
      { id: "latios-mega-form", paste: "Latios-Mega @ Latiosite" },
      { id: "heatran-plain", paste: "Heatran-Mega @ Heatranite" },
    ];

    beforeEach(async () => {
      await seed(
        PASTES.map((p, i) => ({
          id: p.id,
          paste: p.paste,
          updatedAt: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(),
        })),
      );
    });

    async function pageIds(dataKey: string): Promise<string[]> {
      return (await getFeaturedTeamsForMega(dataKey, "Tatsugirinite")).map((t) => t.id);
    }

    it("lists only each form's own teams", async () => {
      expect(await pageIds("tatsugiri-curly-mega")).toEqual([
        "heatran", "curly-mega-form", "curly-nick", "curly-suffix", "curly-bare",
      ]);
      expect(await pageIds("tatsugiri-droopy-mega")).toEqual([
        "droopy-mega-form", "droopy-nick", "droopy",
      ]);
      expect(await pageIds("tatsugiri-stretchy-mega")).toEqual(["stretchy"]);
    });

    it("never lists a team whose Tatsugirinite is on a non-Tatsugiri", async () => {
      for (const key of TATSUGIRI) expect(await pageIds(key)).not.toContain("stone-on-other");
    });

    it("leaves every other Reg M-D Mega equal to the legacy query", async () => {
      const others = getRegMDMegasWithSprites().filter((m) => !TATSUGIRI.includes(m.dataKey));
      expect(others.map((m) => m.dataKey)).toEqual(
        expect.arrayContaining(["heatran-mega", "latias-mega", "latios-mega"]),
      );
      for (const m of others) {
        const batched = (await getFeaturedTeamsForMega(m.dataKey, m.megaStone)).map((t) => t.id);
        expect(batched, m.dataKey).toEqual(await legacyFetch(m.dataKey, m.megaStone));
      }
      // Spot-check the M-D neighbours explicitly, not just "equal to legacy".
      expect((await getFeaturedTeamsForMega("heatran-mega", "Heatranite")).map((t) => t.id))
        .toEqual(["heatran-plain", "heatran"]);
      expect((await getFeaturedTeamsForMega("latias-mega", "Latiasite")).map((t) => t.id))
        .toEqual(["latias"]);
      expect((await getFeaturedTeamsForMega("latios-mega", "Latiosite")).map((t) => t.id))
        .toEqual(["latios-mega-form"]);
    });

    it("the single-Mega fallback returns the same rows as the batch", async () => {
      const keys = [...TATSUGIRI, "heatran-mega", "latias-mega", "latios-mega"];
      const stone: Record<string, string> = {
        "heatran-mega": "Heatranite", "latias-mega": "Latiasite", "latios-mega": "Latiosite",
      };
      const batched: Record<string, string[]> = {};
      for (const k of keys) {
        batched[k] = (await getFeaturedTeamsForMega(k, stone[k] ?? "Tatsugirinite")).map((t) => t.id);
      }

      __resetFeaturedTeamsBatch();
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.mocked(getDb).mockReturnValue(sqlTag({ failBatch: true }));
      queries = [];
      for (const k of keys) {
        const single = (await getFeaturedTeamsForMega(k, stone[k] ?? "Tatsugirinite")).map((t) => t.id);
        expect(single, k).toEqual(batched[k]);
      }
      // Proves these came from fetchOneMega, not a cached batch.
      expect(queries.filter((q) => !q.includes("CROSS JOIN LATERAL") && q.includes("ORDER BY"))).toHaveLength(keys.length);
    });
  });

  it("does not list a report by a Mega Stone that its author hid", async () => {
    const mega = getRegMDMegasWithSprites()[0];
    const holder = mega.dataKey.replace(/-mega.*$/, "");
    for (const [id, privateFields] of [["open", []], ["evs", ["evs"]], ["item", ["item"]], ["broken", "item"]] as const) {
      await seed([{ id, paste: `${holder} @ ${mega.megaStone}\nAbility: Pressure\n- Protect`, updatedAt: "2026-12-01" }]);
      await db.query("UPDATE shares SET data = data || jsonb_build_object('privateFields', $2::jsonb) WHERE id = $1", [id, JSON.stringify(privateFields)]);
    }
    for (const failBatch of [false, true]) {
      __resetFeaturedTeamsBatch();
      vi.mocked(getDb).mockReturnValue(sqlTag({ failBatch }));
      const ids = (await getFeaturedTeamsForMega(mega.dataKey, mega.megaStone)).map((r) => r.id).sort();
      expect(ids).toEqual(["evs", "open"]);
    }
  });
});
