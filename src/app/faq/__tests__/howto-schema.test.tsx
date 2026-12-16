import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * VGC-317 set the rule for this codebase: structured data may only describe
 * content that is actually visible on the page emitting it. The FAQ emits a
 * `HowTo` whose steps mirror the visible answer to "How do I share a VGC team
 * using VGC Team Report?" — step 5 ("Embed in Discord or any website") had no
 * visible counterpart until that answer gained its embed sentence (VGC-401).
 *
 * The schema itself IS rendered (an earlier audit claimed otherwise); this
 * pins both facts so neither regresses.
 */
async function renderFaq(): Promise<string> {
  const { default: FAQPage } = await import("@/app/faq/page");
  return renderToStaticMarkup(FAQPage());
}

function jsonLdPayloads(html: string): string[] {
  return [
    ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
  ].map((m) => m[1].replace(/\\u003c/g, "<"));
}

/** Visible text only — every <script> payload stripped out. */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<[^>]+>/g, " ");
}

describe("/faq — HowTo structured data", () => {
  it("renders the HowTo schema it defines", async () => {
    const steps = jsonLdPayloads(await renderFaq())
      .map((p) => JSON.parse(p) as { "@type"?: string; step?: unknown[] })
      .filter((d) => d["@type"] === "HowTo");

    expect(steps).toHaveLength(1);
    expect(steps[0].step).toHaveLength(5);
  });

  it("backs the embed step with visible page content (VGC-401)", async () => {
    const html = await renderFaq();
    const text = visibleText(html).toLowerCase();

    const howTo = jsonLdPayloads(html)
      .map((p) => JSON.parse(p) as { "@type"?: string; step?: { name: string }[] })
      .find((d) => d["@type"] === "HowTo");
    expect(howTo?.step?.some((s) => /embed/i.test(s.name))).toBe(true);

    // The claim the step makes must be answerable from the page itself.
    expect(text).toContain("embed");
    expect(text).toContain("iframe");
  });
});
