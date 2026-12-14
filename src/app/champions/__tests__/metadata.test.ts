import { describe, expect, it } from "vitest";

/**
 * `/champions` is the primary Champions-format landing surface, so its social
 * card and title budget are worth pinning. The page declares its own
 * `openGraph` block and Next does NOT deep-merge that with the root layout's —
 * so omitting `images` here dropped og:image entirely rather than inheriting
 * the root one, and the page shared with no preview card at all (VGC-364).
 */
describe("/champions — metadata", () => {
  it("points og:image and the Twitter card at the segment's own OG route (VGC-364)", async () => {
    const { metadata } = await import("@/app/champions/page");

    expect(JSON.stringify(metadata.openGraph)).toContain("/champions/opengraph-image");
    expect(JSON.stringify(metadata.twitter)).toContain("/champions/opengraph-image");
  });

  it("leaves room for the title template suffix", async () => {
    const { metadata } = await import("@/app/champions/page");

    const SUFFIX = " | VGC Team Report".length;
    expect(String(metadata.title).length + SUFFIX).toBeLessThanOrEqual(60);
    expect(metadata.alternates?.canonical).toBe(
      "https://pokemonvgcteamreport.com/champions",
    );
  });
});
