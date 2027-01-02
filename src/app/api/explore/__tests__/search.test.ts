import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";

vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@/lib/cache", () => ({ cacheGet: vi.fn(async () => null), cacheSet: vi.fn(), CacheKeys: { explore: (key: string) => key }, CacheTTL: { EXPLORE_LIST: 60 } }));
vi.mock("@/lib/posthog-server", () => ({ captureServerEvent: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(async () => ({ userId: null })) }));

import { getDb } from "@/lib/db";
import { GET } from "../route";

// Real Postgres: its text search decides what matches.
const db = new PGlite();
type Fragment = { strings: TemplateStringsArray; values: unknown[] };
const compile = ({ strings, values }: Fragment, params: unknown[]): string =>
  strings.reduce((text, part, i) => {
    const value = values[i - 1];
    if (value && typeof value === "object" && "strings" in value) return text + compile(value as Fragment, params) + part;
    params.push(value);
    return `${text}$${params.length}${part}`;
  });
const sql = (strings: TemplateStringsArray, ...values: unknown[]) => ({
  strings,
  values,
  then(resolve: (rows: unknown[]) => unknown, reject: (error: unknown) => unknown) {
    const params: unknown[] = [];
    return db.query(compile({ strings, values }, params), params).then((result) => result.rows).then(resolve, reject);
  },
  catch() { return this; },
});

const PASTE = "Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 252 Atk / 252 Spe\nJolly Nature\n- Earthquake";
const REPORTS: Record<string, Record<string, unknown>> = {
  open: { paste: PASTE, creatorName: "Ash", tournamentName: "Worlds", rentalCode: "OPEN01" },
  hidden: { paste: PASTE, creatorName: "Müller", tournamentName: "東京オープン", teamSummary: "Sandstorm", privateFields: ["item", "evs", "nature"], rentalCode: "HIDE01" },
  malformed: { paste: PASTE, creatorName: "Brock", tournamentName: "Regional", privateFields: "item", rentalCode: "HIDE02" },
  noneHidden: { paste: "Pikachu @ Life Orb\n- Protect", creatorName: "Misty", tournamentName: "Cup", privateFields: [] },
};
const ALL = Object.keys(REPORTS).sort();

beforeAll(async () => {
  vi.mocked(getDb).mockReturnValue(sql as never);
  await db.exec(`
    CREATE TABLE shares (id TEXT PRIMARY KEY, data JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW(), view_count INTEGER, is_public BOOLEAN, deleted_at TIMESTAMPTZ, forked_from_id TEXT, search_vector TSVECTOR);
    CREATE TABLE reactions (share_id TEXT, session_id TEXT);
    CREATE TABLE comments (share_id TEXT);
    CREATE TABLE collaborators (share_id TEXT, user_name TEXT, status TEXT);
    CREATE TABLE verified_creators (name TEXT);
  `);
  for (const [id, data] of Object.entries(REPORTS)) {
    // The stored vector holds the raw paste, as in production.
    await db.query("INSERT INTO shares (id, data, is_public, search_vector) VALUES ($1, $2, TRUE, to_tsvector('english', $3))",
      [id, JSON.stringify(data), [data.creatorName, data.tournamentName, data.paste, data.teamSummary].join(" ")]);
  }
}, 120_000);
afterAll(() => db.close());

async function search(params: Record<string, string>) {
  const res = await GET(new Request(`https://x.test/api/explore?${new URLSearchParams(params)}`));
  expect(res.status).toBe(200);
  return ((await res.json()).reports as { id: string }[]).map((report) => report.id).sort();
}

it.each<[Record<string, string>, string[]]>([
  // \w dropped every Japanese letter, so this query was no filter at all.
  [{ q: "東京オープン" }, ["hidden"]],
  [{ q: "大阪オープン" }, []],
  [{ q: "Müller" }, ["hidden"]],
  [{ q: "Mu\u0308ller", searchType: "creator" }, ["hidden"]],
  [{ q: "???" }, []],
  [{ q: "%" }, []],
  [{ q: "___" }, []],
  [{}, ALL],
])("a search for %o finds %o", async (params, ids) => {
  expect(await search(params)).toEqual(ids);
});

// The results told a reader which item the author had hidden.
it.each(["popular", "views", "newest", "updated"])("sorted by %s, no search matches a hidden value", async (sort) => {
  for (const q of ["Life Orb", "Jolly", "252", "Or"]) {
    for (const searchType of ["all", "pokemon"]) {
      const ids = await search({ q, searchType, sort });
      expect(ids, `${q} in ${searchType}`).toContain("open");
      expect(ids, `${q} in ${searchType}`).not.toContain("hidden");
      if (q !== "252" && q !== "Jolly") expect(ids).toContain("noneHidden");
      expect(ids, `${q} in ${searchType}`).not.toContain("malformed");
    }
  }
  expect(await search({ species: "Life Orb", sort })).toEqual(["noneHidden", "open"]);
  // An exclusion must not reveal it either.
  expect(await search({ excludeSpecies: "Life Orb", sort })).toEqual(["hidden", "malformed"]);
});

it("offers a rental code only for a report that shows it", async () => {
  expect(await search({ hasRental: "1" })).toEqual(["open"]);
  const res = await GET(new Request("https://x.test/api/explore"));
  const { reports } = (await res.json()) as { reports: { id: string; hasRental: boolean }[] };
  expect(reports.filter((report) => report.hasRental).map((report) => report.id)).toEqual(["open"]);
});

it("searches the restored report even when the stored vector still contains a previously hidden item", async () => {
  await db.query("UPDATE shares SET search_vector = to_tsvector('english', 'Leftovers') WHERE id = 'open'");
  expect(await search({ q: "Leftovers" })).toEqual([]);
  expect(await search({ q: "Worlds" })).toEqual(["open"]);
});

it("still finds a report with hidden fields by species, title, author and summary", async () => {
  const garchomp = ["hidden", "malformed", "open"];
  expect(await search({ q: "Garchomp" })).toEqual(garchomp);
  expect(await search({ q: "Ga", searchType: "pokemon" })).toEqual(garchomp);
  expect(await search({ q: "garch", searchType: "pokemon" })).toEqual(garchomp);
  expect(await search({ species: "Garchomp" })).toEqual(garchomp);
  expect(await search({ excludeSpecies: "Garchomp" })).toEqual(["noneHidden"]);
  expect(await search({ q: "東京オープン", searchType: "tournament" })).toEqual(["hidden"]);
  expect(await search({ q: "Sandstorm" })).toEqual(["hidden"]);
  expect(await search({ q: "Brock Garchomp" })).toEqual(["malformed"]);
});
