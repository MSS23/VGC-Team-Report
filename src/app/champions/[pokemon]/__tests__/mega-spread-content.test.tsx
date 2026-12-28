import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * VGC-430 — render-level cover for the Mega guide pages' spread payload.
 *
 * The bug: all 87 prerendered `/champions/[pokemon]` pages carried ~98
 * characters of unique prose (one `mega.description` sentence) and no spread,
 * moveset or usage data at all, while their own meta description promised
 * "best SP spreads, movesets, damage calcs". The join exists now, so what
 * this file pins is the pair of outcomes that actually matter:
 *
 *  1. a Mega WITH public reports prints its real SP spread, the real share of
 *     reports behind it and matching `Dataset` JSON-LD; and
 *  2. a Mega with NO reports prints an honest empty state, no percentages, no
 *     `Dataset` markup, and a meta description that promises nothing the page
 *     does not carry.
 *
 * The aggregation maths lives in `src/lib/spreads/__tests__/mega-spreads.test.ts`.
 * Featured teams are mocked out: they are a separate query with their own
 * tests, and `toExploreReport` wants real row timestamps.
 */

vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/data/featured-teams", () => ({
  getFeaturedTeamsForMega: vi.fn(async () => []),
}));

import { getDb } from "@/lib/db";
import { __resetMegaSpreadBatch } from "@/lib/spreads/mega-spreads";
import Page, { generateMetadata } from "@/app/champions/[pokemon]/page";

const SLUG = "mega-kangaskhan";

/** A Champions paste — the `EVs:` line is already in Stat Points. */
const KANGASKHAN_PASTE = [
  "Kangaskhan @ Kangaskhanite",
  "Ability: Scrappy",
  "EVs: 20 HP / 32 Atk / 14 Spe",
  "Adamant Nature",
  "- Fake Out",
  "- Double-Edge",
  "- Protect",
].join("\n");

function dbRow(id: string, paste = KANGASKHAN_PASTE) {
  return {
    mega_key: "kangaskhan-mega",
    id,
    paste,
    regulation: "Reg M-D",
    creator_name: "Ada",
    tournament_name: null,
    placement: null,
  };
}

function mockDbRows(rows: unknown[]) {
  vi.mocked(getDb).mockReturnValue((() => Promise.resolve(rows)) as never);
}

function mockDbDown() {
  vi.mocked(getDb).mockImplementation(() => {
    throw new Error("No database connection string was provided");
  });
}

async function renderPage(slug = SLUG) {
  const element = await Page({ params: Promise.resolve({ pokemon: slug }) });
  return renderToStaticMarkup(element);
}

function jsonLdPayloads(html: string): string[] {
  return [
    // `[\s\S]` rather than the `s` flag — tsconfig targets pre-ES2018.
    ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
  ].map((m) => m[1]);
}

let previousDatabaseUrl: string | undefined;

beforeEach(() => {
  previousDatabaseUrl = process.env.DATABASE_URL;
  // `getMegaSpreads` refuses to query at all without a connection string, so
  // the mocked client needs one to stand behind.
  process.env.DATABASE_URL = "postgres://test";
  vi.mocked(getDb).mockReset();
  __resetMegaSpreadBatch();
});

afterEach(() => {
  if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = previousDatabaseUrl;
  __resetMegaSpreadBatch();
});

describe("/champions/[pokemon] — with real spread data", () => {
  it("prints the reported SP spread, its share of reports and the derived stats", async () => {
    mockDbRows([dbRow("rep-aaa"), dbRow("rep-bbb"), dbRow("rep-ccc", KANGASKHAN_PASTE.replace("14 Spe", "14 Def"))]);

    const html = await renderPage();

    // The real spread, in SP, exactly as the contributing pastes wrote it.
    expect(html).toContain("20 HP / 32 Atk / 14 Spe");
    expect(html).toContain("66.7%");
    expect(html).toContain("2 of 3 reports");
    expect(html).toContain("Adamant");
    expect(html).toContain("Kangaskhanite");
    // Derived level-50 stats — the quotable numbers the pages lacked.
    expect(html).toContain("Level 50 with Adamant Nature");
    // Real moves off the real sets.
    expect(html).toContain("Fake Out");
    // A link to a report that actually runs it.
    expect(html).toContain("/s/rep-aaa");
    // Unit is labelled, never implied.
    expect(html).toContain("66 Stat Points");
  });

  it("emits Dataset JSON-LD whose percentages match the rendered rows", async () => {
    mockDbRows([dbRow("rep-aaa"), dbRow("rep-bbb")]);

    const html = await renderPage();
    const raw = jsonLdPayloads(html).find((p) => p.includes('"Dataset"'));
    expect(raw).toBeDefined();

    const dataset = JSON.parse(raw!.replace(/\\u003c/g, "<"));
    expect(dataset.url).toBe("https://pokemonvgcteamreport.com/champions/mega-kangaskhan");
    const measured = dataset.variableMeasured as { name: string; value: number }[];
    expect(measured[0]).toMatchObject({ name: "Public reports fielding this Mega", value: 2 });
    expect(measured[1]).toMatchObject({
      name: "20 HP / 32 Atk / 14 Spe (SP)",
      value: 100,
      unitText: "PERCENT",
    });
    expect(measured.some((m) => m.name === "Fake Out (move usage)")).toBe(true);
  });

  it("describes the spreads it actually carries in the meta description", async () => {
    mockDbRows([dbRow("rep-aaa")]);

    const meta = await generateMetadata({ params: Promise.resolve({ pokemon: SLUG }) });

    expect(meta.description).toContain("counted from 1 public team report");
    // The old copy promised damage calcs these pages do not contain.
    expect(meta.description).not.toContain("damage calc");
  });
});

describe("/champions/[pokemon] — with no spread data", () => {
  it("fabricates nothing when no sampled report fields the Mega", async () => {
    // Matches the SQL prefilter (the stone is named in the text) but is not
    // this Mega: a Kangaskhan holding something else.
    mockDbRows([dbRow("rep-aaa", "Kangaskhan @ Sitrus Berry\nAdamant Nature\n- Protect")]);

    const html = await renderPage();

    expect(html).toContain("no spread data to count");
    expect(html).toContain("nothing here is estimated");
    // No invented aggregate anywhere: no spread row, no share, no Dataset.
    expect(html).not.toContain("20 HP / 32 Atk");
    expect(html).not.toContain("of 0 reports");
    // No usage bar either — there is no share to draw one from.
    expect(html).not.toContain("h-full rounded-full bg-accent");
    expect(html).not.toMatch(/\d+(\.\d+)?%/);
    expect(html).not.toContain('"Dataset"');
    expect(html).not.toContain("Level 50 with");
  });

  it("renders an honest unavailable state and no Dataset when the database is down", async () => {
    mockDbDown();

    const html = await renderPage();

    expect(html).toContain("temporarily unavailable");
    expect(html).not.toContain('"Dataset"');
    expect(html).not.toContain("h-full rounded-full bg-accent");
  });

  it("promises no spreads in the meta description when there are none", async () => {
    mockDbRows([]);

    const meta = await generateMetadata({ params: Promise.resolve({ pokemon: SLUG }) });

    expect(meta.description).not.toContain("counted from");
    expect(meta.description).not.toContain("damage calc");
    expect(meta.description).toContain("as public reports featuring it are published");
  });
});
