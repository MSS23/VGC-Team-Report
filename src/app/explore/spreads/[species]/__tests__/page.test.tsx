import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// Hoisted mock + static page import: the page's cold module graph (the full
// POKEMON_DATA table, next/navigation, the paste parser) loads ONCE at file
// collection, which no test timeout covers. Re-importing it inside each test
// after vi.resetModules() put that load on the first test's 5s clock, which
// the full parallel suite's CPU contention pushed past.
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));

import { getDb } from "@/lib/db";
import Page from "@/app/explore/spreads/[species]/page";

beforeEach(() => {
  vi.mocked(getDb).mockReset();
});

/**
 * Render-level cover for the two states the landing page can be in. The
 * aggregation maths lives in `src/lib/spreads/__tests__/species-spreads.test.ts`;
 * what matters here is that the populated page actually prints the
 * percentages and `Dataset` JSON-LD, and that the no-database path renders an
 * honest empty state with NO Dataset markup — an empty Dataset node, or one
 * built from placeholder numbers, would be structured-data spam.
 *
 * No live database: `@/lib/db` is mocked in every case.
 */

const INCINEROAR_PASTE = [
  "Incineroar @ Safety Goggles",
  "Ability: Intimidate",
  "EVs: 252 HP / 4 Atk / 252 Def",
  "Impish Nature",
  "- Fake Out",
  "- Knock Off",
].join("\n");

async function renderPage(slug: string) {
  const element = await Page({ params: Promise.resolve({ species: slug }) });
  return renderToStaticMarkup(element);
}

function mockDbRows(rows: unknown[]) {
  vi.mocked(getDb).mockReturnValue((() => Promise.resolve(rows)) as never);
}

function mockDbDown() {
  vi.mocked(getDb).mockImplementation(() => {
    throw new Error("No database connection string was provided");
  });
}

describe("/explore/spreads/[species] — metadata", () => {
  async function metaFor(slug: string) {
    const { generateMetadata } = await import("@/app/explore/spreads/[species]/page");
    return generateMetadata({ params: Promise.resolve({ species: slug }) });
  }

  it("serves an og:image instead of dropping the root one (VGC-364)", async () => {
    vi.resetModules();
    mockDbRows([{ id: "rep-aaa", data: { paste: INCINEROAR_PASTE } }]);

    const meta = await metaFor("incineroar");

    // The route declares its own `openGraph`, and Next does not deep-merge that
    // with the root layout's — without `images` here the page served no
    // og:image at all, and the summary_large_image card had nothing to show.
    expect(JSON.stringify(meta.openGraph)).toContain("/explore/opengraph-image");
    expect(JSON.stringify(meta.twitter)).toContain("/explore/opengraph-image");

    vi.doUnmock("@/lib/db");
    vi.resetModules();
  });

  it("keeps even the longest species title inside 60 chars (VGC-365)", async () => {
    vi.resetModules();
    mockDbRows([]);

    const { POKEMON_DATA } = await import("@/lib/data/pokemon");
    // The title suffix used to be 36 chars on its own, so the longest species
    // names landed at 74 once the template suffix was added.
    const worstSlug = Object.keys(POKEMON_DATA).reduce((a, b) =>
      POKEMON_DATA[b].name.length > POKEMON_DATA[a].name.length ? b : a,
    );
    const meta = await metaFor(worstSlug);

    const SUFFIX = " | VGC Team Report".length;
    expect(String(meta.title).length + SUFFIX).toBeLessThanOrEqual(60);

    vi.doUnmock("@/lib/db");
    vi.resetModules();
  });
});

describe("/explore/spreads/[species] — populated", () => {
  it("prints the spread, its share of reports and an example report link", async () => {
    mockDbRows([
      { id: "rep-aaa", data: { paste: INCINEROAR_PASTE, creatorName: "Ada" } },
      { id: "rep-bbb", data: { paste: INCINEROAR_PASTE, creatorName: "Bo" } },
      {
        id: "rep-ccc",
        data: { paste: INCINEROAR_PASTE.replace("252 Def", "252 SpD"), creatorName: "Cy" },
      },
    ]);

    const html = await renderPage("incineroar");

    expect(html).toContain("Incineroar EV Spreads");
    expect(html).toContain("252 HP / 4 Atk / 252 Def");
    expect(html).toContain("66.7%");
    expect(html).toContain("2 of 3 reports");
    expect(html).toContain("Impish");
    expect(html).toContain("Safety Goggles");
    expect(html).toContain("/s/rep-aaa");
    // Aggregated from 3 public reports — the honest denominator.
    expect(html).toContain("Aggregated from 3 public reports");
    // Exactly one h1.
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it("emits Dataset JSON-LD whose percentages match the rendered rows", async () => {
    mockDbRows([
      { id: "rep-aaa", data: { paste: INCINEROAR_PASTE } },
      { id: "rep-bbb", data: { paste: INCINEROAR_PASTE } },
    ]);

    const html = await renderPage("incineroar");
    const payloads = [
      // `[\s\S]` rather than the `s` flag — tsconfig targets pre-ES2018.
      ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    ].map((m) => m[1]);
    const raw = payloads.find((p) => p.includes('"Dataset"'));
    expect(raw).toBeDefined();

    const dataset = JSON.parse(raw!.replace(/\\u003c/g, "<"));
    expect(dataset["@type"]).toBe("Dataset");
    expect(dataset.url).toBe(
      "https://pokemonvgcteamreport.com/explore/spreads/incineroar",
    );
    const measured = dataset.variableMeasured as { name: string; value: number }[];
    expect(measured[0]).toMatchObject({ name: "Reports fielding this species", value: 2 });
    expect(measured[1]).toMatchObject({
      name: "252 HP / 4 Atk / 252 Def (EVs)",
      value: 100,
      unitText: "PERCENT",
    });
  });
});

describe("/explore/spreads/[species] — no data", () => {
  it("renders an honest unavailable state and no Dataset markup when the database is down", async () => {
    mockDbDown();

    const html = await renderPage("incineroar");

    expect(html).toContain("temporarily unavailable");
    expect(html).not.toContain('"Dataset"');
    // No invented aggregate: no report count, and no spread rows at all.
    expect(html).not.toContain("Aggregated from");
    expect(html).not.toContain("<ol");
    // No usage bars either — nothing to draw a bar from.
    expect(html).not.toContain("h-full rounded-full bg-accent");
  });

  it("says plainly that no reports field the species when the query returns nothing", async () => {
    mockDbRows([]);

    const html = await renderPage("incineroar");

    expect(html).toContain("No public team reports");
    expect(html).not.toContain('"Dataset"');
  });
});

describe("/explore/spreads/[species] — untrusted segment", () => {
  it("404s on a slug outside the species catalogue without touching the database", async () => {
    await expect(renderPage("'; DROP TABLE shares; --")).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    expect(getDb).not.toHaveBeenCalled();
  });
});
