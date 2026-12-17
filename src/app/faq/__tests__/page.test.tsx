import { describe, expect, it, vi } from "vitest";

/**
 * Structured-data cover for /faq.
 *
 * VGC-365 reported the page's `HowToSchema` as orphaned — defined but never
 * rendered, so no HowTo markup reached the HTML. The render call was in fact
 * present; this test pins it there, because the schema is invisible in the UI
 * and a regression would be silent (nothing on screen changes when the only
 * `<HowToSchema />` call site is dropped).
 *
 * The same reasoning covers the FAQPage node: per VGC-317 the Q&A it
 * advertises must also be visible on the page, so the questions in the markup
 * are checked against the headings actually rendered.
 */

// PageFooter is a client component that reads usePathname().
vi.mock("next/navigation", () => ({ usePathname: () => "/faq" }));

async function renderPage(): Promise<string> {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { default: Page } = await import("@/app/faq/page");
  return renderToStaticMarkup(Page());
}

function ldPayloads(html: string): Record<string, unknown>[] {
  return [
    ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
  ].map((m) => JSON.parse(m[1]) as Record<string, unknown>);
}

function nodeOfType(html: string, type: string): Record<string, unknown> | undefined {
  return ldPayloads(html).find((node) => node["@type"] === type);
}

/** React escapes &, <, >, " and ' in text nodes; undo that to compare copy. */
function decodeEntities(text: string): string {
  return text
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&eacute;/g, "é")
    .replace(/&amp;/g, "&");
}

describe("/faq — HowTo structured data", () => {
  it("renders the HowTo JSON-LD into the page (VGC-365: it was reported defined-but-never-rendered)", async () => {
    const html = await renderPage();

    const howTo = nodeOfType(html, "HowTo");
    expect(howTo, "no HowTo node reached the rendered markup").toBeDefined();
    expect(howTo!["@context"]).toBe("https://schema.org");
    expect(howTo!.name).toBe("How to Create a VGC Team Report");

    const steps = howTo!.step as { "@type": string; position: number; name: string; text: string }[];
    expect(steps).toHaveLength(5);
    expect(steps.map((s) => s.position)).toEqual([1, 2, 3, 4, 5]);
    expect(steps.every((s) => s["@type"] === "HowToStep")).toBe(true);
    expect(steps.every((s) => s.name.length > 0 && s.text.length > 0)).toBe(true);
    expect(steps[0].name).toContain("Export your team");
    expect(steps[3].name).toContain("Share");
  });
});

describe("/faq — FAQPage structured data", () => {
  it("emits a FAQPage node whose questions are all rendered as visible headings", async () => {
    const html = await renderPage();

    const faqPage = nodeOfType(html, "FAQPage");
    expect(faqPage).toBeDefined();

    const questions = faqPage!.mainEntity as {
      "@type": string;
      name: string;
      acceptedAnswer: { "@type": string; text: string };
    }[];
    expect(questions.length).toBeGreaterThan(0);

    const headings = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) =>
      decodeEntities(m[1]),
    );
    const body = decodeEntities(html);
    for (const question of questions) {
      expect(question["@type"]).toBe("Question");
      expect(question.acceptedAnswer.text.length).toBeGreaterThan(0);
      expect(
        headings,
        `question not rendered as an <h2>: ${question.name}`,
      ).toContain(question.name);
      // ...and the answer body is on the page too, not schema-only.
      expect(body).toContain(question.acceptedAnswer.text);
    }
  });

  it("includes a BreadcrumbList alongside the FAQPage and HowTo nodes", async () => {
    const html = await renderPage();
    const types = ldPayloads(html).map((n) => n["@type"]);
    expect(types).toContain("BreadcrumbList");
    expect(types).toContain("FAQPage");
    expect(types).toContain("HowTo");
  });
});
