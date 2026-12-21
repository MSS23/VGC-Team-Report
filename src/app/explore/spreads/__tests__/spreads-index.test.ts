import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * Regression guard (VGC-346): /blog and /explore/spreads were in the sitemap
 * with no sitewide link. Pins the footer links and that the sitemap lists each
 * page exactly once. The hub page itself is covered by `page.test.tsx`.
 */

vi.mock("@/lib/spreads/species-spreads", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/spreads/species-spreads")>()),
  getSpeciesWithSpreadData: async () => ["incineroar", "calyrex-shadow"],
}));

// PageFooter is a client component; usePathname has no provider under vitest.
vi.mock("next/navigation", () => ({ usePathname: () => "/explore/spreads" }));

vi.mock("@/lib/db", () => ({
  getDb: () => {
    throw new Error("no database in tests");
  },
}));
vi.mock("@/lib/db-availability", () => ({
  isDatabaseConfigured: () => true,
  warnDatabaseUnavailableOnce: () => {},
}));

import { PageFooter } from "@/components/layout/PageFooter";
import sitemap from "@/app/sitemap";

const BASE = "https://pokemonvgcteamreport.com";

describe("sitewide footer links (VGC-346)", () => {
  it.each(["/blog", "/explore/spreads", "/tournaments"])("links %s once, with a 44px-tall target", (href) => {
    const html = renderToString(createElement(PageFooter));
    const anchors = html.match(new RegExp(`<a[^>]*href="${href}"[^>]*>`, "g")) ?? [];
    expect(anchors).toHaveLength(1);
    expect(anchors[0]).toContain("min-h-11");
  });
});

describe("sitemap agrees with the internal links", () => {
  it("lists the hub, the species pages and the blog exactly once each", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    for (const path of [
      "/explore/spreads",
      "/explore/spreads/incineroar",
      "/explore/spreads/calyrex-shadow",
      "/blog",
    ]) {
      expect(urls.filter((url) => url === `${BASE}${path}`), path).toHaveLength(1);
    }
  });
});
