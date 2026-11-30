import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Regression guard (VGC-346): /blog and /explore/spreads/[species] shipped in
 * the sitemap with nothing on the site linking to them, and /explore/spreads
 * itself did not exist — so the sitemap advertised a cluster no reader (and no
 * crawler following internal links) could reach.
 *
 * These tests pin the three halves of the fix: the sitewide footer link, the
 * spreads index rendering real links into the species pages, and the sitemap
 * agreeing with both.
 */

/** Slugs the stubbed loader hands back. Mutated per test. */
let speciesStub: string[] = [];

vi.mock("@/lib/spreads/species-spreads", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/spreads/species-spreads")>();
  return {
    ...actual,
    // The only database read on either surface. Everything else (display
    // names, the indexable threshold) stays real.
    getSpeciesWithSpreadData: async () => speciesStub,
  };
});

// PageFooter is a client component; usePathname has no provider under vitest.
vi.mock("next/navigation", () => ({
  usePathname: () => "/explore/spreads",
}));

// The sitemap's other sources are irrelevant here and one of them needs a
// database connection it will not get.
vi.mock("@/lib/db", () => ({
  getDb: () => {
    throw new Error("no database in tests");
  },
}));
vi.mock("@/lib/db-availability", () => ({
  isDatabaseConfigured: () => true,
  warnDatabaseUnavailableOnce: () => {},
}));
vi.mock("@/lib/data/mega-pokemon", () => ({
  getRegMCMegasWithSprites: () => [],
}));

import { PageFooter } from "@/components/layout/PageFooter";
import SpreadsIndexPage, { generateMetadata } from "@/app/explore/spreads/page";
import sitemap from "@/app/sitemap";

const BASE = "https://pokemonvgcteamreport.com";

/** Internal hrefs in the markup, ignoring Next's asset paths. */
function internalLinks(html: string): string[] {
  const hrefs = html.match(/href="\/[^"]*"/g) ?? [];
  return [
    ...new Set(hrefs.map((h) => h.slice(6, -1))),
  ].filter((h) => !h.startsWith("/_next"));
}

async function renderIndex(): Promise<string> {
  // An async server component: resolve it, then render the element tree.
  const element = await SpreadsIndexPage();
  return renderToString(element);
}

beforeEach(() => {
  speciesStub = [];
});

describe("sitewide footer links (VGC-346)", () => {
  it("links /blog and /explore/spreads so neither is sitemap-only", () => {
    const links = internalLinks(renderToString(createElement(PageFooter)));
    expect(links).toContain("/blog");
    expect(links).toContain("/explore/spreads");
  });

  it("renders them as real anchors with a 44px-tall target", () => {
    const html = renderToString(createElement(PageFooter));
    for (const href of ["/blog", "/explore/spreads"]) {
      const anchor = html.match(new RegExp(`<a[^>]*href="${href}"[^>]*>`))?.[0];
      expect(anchor, href).toBeTruthy();
      expect(anchor, href).toContain("min-h-11");
    }
  });
});

describe("/explore/spreads index", () => {
  it("links every species that has spread data", async () => {
    speciesStub = ["incineroar", "calyrex-shadow"];
    const html = await renderIndex();

    expect(html).toContain("Incineroar");
    expect(html).toContain("Calyrex-Shadow");
    const links = internalLinks(html);
    expect(links).toContain("/explore/spreads/incineroar");
    expect(links).toContain("/explore/spreads/calyrex-shadow");
    // Exactly one <h1>, and the species list is a real list.
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("<ul");
  });

  it("stays indexable only while it has something to list", async () => {
    speciesStub = ["incineroar"];
    expect((await generateMetadata()).robots).toBeUndefined();

    speciesStub = [];
    expect((await generateMetadata()).robots).toEqual({
      index: false,
      follow: true,
    });
  });

  it("renders an honest empty state instead of inventing species", async () => {
    speciesStub = [];
    const html = await renderIndex();

    expect(html).toContain("temporarily unavailable");
    expect(internalLinks(html)).not.toContain("/explore/spreads/incineroar");
    // Still a usable page: the footer and a route back to the builder.
    expect(internalLinks(html)).toContain("/");
  });

  it("is reachable from the footer it renders", async () => {
    speciesStub = ["incineroar"];
    expect(internalLinks(await renderIndex())).toContain("/blog");
  });
});

describe("sitemap agrees with the internal links", () => {
  it("lists the spreads index alongside the species pages", async () => {
    speciesStub = ["incineroar", "calyrex-shadow"];
    const urls = (await sitemap()).map((entry) => entry.url);

    expect(urls).toContain(`${BASE}/explore/spreads`);
    expect(urls).toContain(`${BASE}/explore/spreads/incineroar`);
    expect(urls).toContain(`${BASE}/explore/spreads/calyrex-shadow`);
    // The other surface this ticket unorphaned.
    expect(urls).toContain(`${BASE}/blog`);
  });

  it("omits the index while it would be noindex", async () => {
    speciesStub = [];
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls).not.toContain(`${BASE}/explore/spreads`);
  });
});
