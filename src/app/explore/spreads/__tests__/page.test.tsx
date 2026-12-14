import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// Hoisted mock + static page import: the page's cold module graph (its CTA
// pulls in @clerk/nextjs through PostHogProvider, ~1s+ cold) loads ONCE at
// file collection, which no test timeout covers. Re-importing it inside each
// test after vi.resetModules() put that load on the first test's 5s clock,
// which the full parallel suite's CPU contention pushed past.
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));

import { getDb } from "@/lib/db";
import Page, { metadata } from "@/app/explore/spreads/page";

beforeEach(() => {
  vi.mocked(getDb).mockReset();
});

/**
 * Render-level cover for the `/explore/spreads` usage hub. The ranking maths
 * lives in `src/lib/spreads/__tests__/species-spreads.test.ts`; here we check
 * the populated page links each species with its count and emits a matching
 * `ItemList`, and that the no-database path renders an honest empty state with
 * no ItemList markup. `@/lib/db` is mocked in every case.
 */

const team = (...mons: string[]) => ({
  paste: mons.map((m) => `${m} @ Sitrus Berry\nEVs: 252 HP`).join("\n\n"),
});

async function renderPage() {
  return renderToStaticMarkup(await Page());
}

function mockDbRows(rows: unknown[]) {
  vi.mocked(getDb).mockReturnValue((() => Promise.resolve(rows)) as never);
}

function ldPayloads(html: string): string[] {
  return [
    ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
  ].map((m) => m[1]);
}

describe("/explore/spreads — metadata", () => {
  it("has a canonical, a short title and reuses the /explore OG image", async () => {
    expect(metadata.alternates?.canonical).toBe(
      "https://pokemonvgcteamreport.com/explore/spreads",
    );
    // Room for the 18-char " | VGC Team Report" template suffix.
    expect(String(metadata.title).length).toBeLessThanOrEqual(42);
    expect(JSON.stringify(metadata.openGraph)).toContain("/explore/opengraph-image");
  });
});

describe("/explore/spreads — populated", () => {
  it("ranks species by report count, links their spread pages and emits a matching ItemList", async () => {
    const rows = [
      team("Incineroar", "Rillaboom"),
      team("Incineroar", "Rillaboom"),
      team("Incineroar", "Rillaboom"),
      team("Incineroar", "Pelipper"),
    ];
    mockDbRows(rows);

    const html = await renderPage();

    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('href="/explore/spreads/incineroar"');
    expect(html).toContain("4 reports");
    expect(html).toContain('href="/explore/spreads/rillaboom"');
    // Pelipper is below the 3-report threshold, so it is not listed.
    expect(html).not.toContain("/explore/spreads/pelipper");
    expect(html.indexOf("incineroar")).toBeLessThan(html.indexOf("rillaboom"));
    expect(html).toContain("Counted from the 4 most recent public reports");
    expect(html).toContain("Make your own team report");

    const raw = ldPayloads(html).find((p) => p.includes('"ItemList"'));
    expect(raw).toBeDefined();
    const list = JSON.parse(raw!.replace(/\\u003c/g, "<"));
    expect(list.numberOfItems).toBe(2);
    expect(list.itemListElement[0]).toMatchObject({
      position: 1,
      url: "https://pokemonvgcteamreport.com/explore/spreads/incineroar",
    });
  });
});

describe("/explore/spreads — no data", () => {
  it("renders an unavailable state and no ItemList when the database is down", async () => {
    vi.mocked(getDb).mockImplementation(() => {
      throw new Error("No database connection string was provided");
    });

    const html = await renderPage();

    expect(html).toContain("temporarily unavailable");
    expect(html).not.toContain('"ItemList"');
    expect(html).not.toContain("<ol");
    // The CTA still shows — the page is still useful without data.
    expect(html).toContain("Make your own team report");
  });

  it("says there is not enough data yet when no species meets the threshold", async () => {
    mockDbRows([]);

    const html = await renderPage();

    expect(html).toContain("Not enough public team reports yet");
    expect(html).not.toContain('"ItemList"');
  });
});
