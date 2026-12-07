import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

/**
 * Regression guard for VGC-369.
 *
 * `/` used to prerender a 796-byte body with zero `<h1>` and one anchor (the
 * root layout's skip link). `useHomePage` calls `useSearchParams()`, which
 * throws `BailoutToCSRError` during a static prerender and unwinds to the
 * Suspense boundary in `HomePageServer` — so that boundary's fallback IS the
 * homepage's server HTML, and it was a single 85-character paragraph.
 *
 * Two things therefore have to hold, and neither is visible on screen once the
 * page hydrates (the fallback is thrown away), so a regression would be
 * silent:
 *
 *  1. the fallback renders `HomeLandingShell`, not a bare paragraph;
 *  2. `HomeLandingShell` contains an `<h1>` and the site's nav anchors.
 */

// PageFooter is a client component that reads usePathname().
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

async function renderShell(): Promise<string> {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { HomeLandingShell } = await import("@/components/home/HomeLandingShell");
  return renderToStaticMarkup(
    <HomeLandingShell sprites={<div data-testid="sprites" />} steps={<div data-testid="steps" />} />,
  );
}

/** Internal hrefs in the markup, ignoring build assets. */
function internalLinks(html: string): string[] {
  const hrefs = html.match(/href="\/[^"]*"/g) ?? [];
  return [...new Set(hrefs)].filter((h) => !h.startsWith('href="/_next'));
}

describe("homepage server HTML (VGC-369)", () => {
  it("renders the landing shell as the Suspense fallback, not a loading paragraph", () => {
    const source = readFileSync(
      path.resolve(__dirname, "../HomePageServer.tsx"),
      "utf-8",
    ).replace(/\r\n/g, "\n");
    const fallback = source.slice(source.indexOf("<Suspense fallback="));
    expect(fallback.slice(0, fallback.indexOf(">") + 1)).toContain("HomeLandingShell");
  });

  it("prerenders exactly one h1", async () => {
    const html = await renderShell();
    expect(html.match(/<h1\b/g) ?? []).toHaveLength(1);
    // Same wording as the hydrated hero in PasteInput (t.appTitle +
    // t.appTitleAccent), so the static and rendered documents agree.
    expect(html).toMatch(/<h1[\s\S]*?VGC Team[\s\S]*?Report[\s\S]*?<\/h1>/);
  });

  it("prerenders the site's navigation anchors", async () => {
    const links = internalLinks(await renderShell());
    for (const href of [
      "/",
      "/explore",
      "/champions",
      "/compare",
      "/faq",
      "/tools/ev-to-sp",
      "/changelog",
      "/support",
      "/privacy",
      "/terms",
    ]) {
      expect(links, href).toContain(`href="${href}"`);
    }
  });

  it("prerenders a document, not a loading line", async () => {
    const html = await renderShell();
    expect(html.length).toBeGreaterThan(2000);
    // The announcement the old fallback made survives, for assistive tech.
    expect(html).toContain('role="status"');
  });

  it("renders no second header — the navbar is deliberately absent from / ", async () => {
    // PersistentNavbar prerenders null on "/" so ?s= share links, which land
    // on "/", do not flash a header before hydration (SEO-NAVBAR-SSR). The
    // shell must not reintroduce one.
    const html = await renderShell();
    expect(html).not.toContain("<header");
    expect(html).not.toContain('aria-label="Primary navigation"');
  });
});
