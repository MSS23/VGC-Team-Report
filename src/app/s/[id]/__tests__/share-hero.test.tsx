/**
 * VGC-318 (first half): /s/[id] must server-render the team, and must not
 * server-render anything for a report the creator did not make public.
 *
 * `/s/[id]` was a client-redirect shell: ~5,000 sitemapped share URLs resolved
 * to a spinner with no crawlable content, and a recipient on a cold mobile
 * connection saw nothing until the bundle and a Neon round trip had landed.
 * These tests pin both halves of the fix — content for public reports, silence
 * for everything else — plus the redaction and degradation behaviour that make
 * it safe.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { Children, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
// The interactive report renders only in the browser.
vi.mock("@/components/home/HomePageClient", () => ({ default: () => null }));
vi.mock("@/lib/sharing/og-image", async (orig) => ({
  ...(await orig<typeof import("@/lib/sharing/og-image")>()),
  getShareOgCard: vi.fn(async () => null),
  scheduleOgImageBackfill: vi.fn(),
}));

import { getDb } from "@/lib/db";
import { JsonLd } from "@/components/seo/JsonLd";
import SharePage, { generateMetadata } from "@/app/s/[id]/page";
import { ShareHero, ShareLoading, buildShareHeroProps, type ShareHeroProps } from "@/app/s/[id]/hero";
import { SharedReportClient } from "@/app/s/[id]/shared-report";

type Row = Record<string, unknown>;

const VALID_ID = "abcd1234";

const PASTE = [
  "Incineroar @ Safety Goggles",
  "Ability: Intimidate",
  "Level: 50",
  "EVs: 252 HP / 4 Atk / 252 SpD",
  "Careful Nature",
  "- Fake Out",
  "",
  "Flutter Mane @ Booster Energy",
  "Ability: Protosynthesis",
  "Timid Nature",
  "- Moonblast",
].join("\n");

/** Minimal tagged-template `sql` stand-in: one share row, named collaborators. */
function makeSql(row: Row | null, collaborators: string[] = []) {
  return (strings: TemplateStringsArray) => {
    const q = strings.join(" ? ");
    if (/FROM shares WHERE id/.test(q)) return Promise.resolve(row ? [row] : []);
    if (/FROM collaborators/.test(q)) {
      return Promise.resolve(collaborators.map((user_name) => ({ user_name })));
    }
    return Promise.resolve([]);
  };
}

function shareRow(overrides: Row = {}): Row {
  return {
    data: {
      paste: PASTE,
      creatorName: "Ash",
      tournamentName: "Stockholm Regional",
      placement: "Top 8",
      record: "7-2",
      teamSummary: "Trick Room Incineroar balance built for the Flutter Mane matchup.",
      tags: { regulation: "Reg M-C" },
    },
    is_public: true,
    is_unlisted: false,
    created_at: new Date("2026-11-01T00:00:00Z"),
    updated_at: new Date("2026-11-02T00:00:00Z"),
    ...overrides,
  };
}

/** Every element in a returned server-component tree, depth first. */
function flatten(node: unknown): ReactElement[] {
  const out: ReactElement[] = [];
  for (const child of Children.toArray(node as never)) {
    if (!isValidElement(child)) continue;
    out.push(child);
    out.push(...flatten((child.props as { children?: unknown }).children));
  }
  return out;
}

function findByType(tree: unknown, type: unknown): ReactElement | undefined {
  return flatten(tree).find((el) => el.type === type);
}

async function renderPage(row: Row | null, collaborators: string[] = []) {
  vi.mocked(getDb).mockReturnValue(makeSql(row, collaborators) as never);
  const tree = await SharePage({ params: Promise.resolve({ id: VALID_ID }) });
  const heroElement = findByType(tree, ShareHero);
  const loadingElement = findByType(tree, ShareLoading);
  return {
    heroProps: (heroElement?.props ?? null) as ShareHeroProps | null,
    loadingProps: (loadingElement?.props ?? null) as { heading: string } | null,
    hasReport: !!findByType(tree, SharedReportClient),
    html: renderToStaticMarkup(tree),
  };
}

beforeEach(() => {
  vi.mocked(getDb).mockReset();
});

describe("/s/[id] — public reports render real content on the server", () => {
  it("renders a content hero instead of only a loading screen", async () => {
    const { heroProps, hasReport } = await renderPage(shareRow(), ["Brock"]);

    expect(heroProps).not.toBeNull();
    expect(heroProps!.species).toEqual(["Incineroar", "Flutter Mane"]);
    expect(heroProps!.heading).toBe("Stockholm Regional");
    expect(heroProps!.collaborators).toEqual(["Brock"]);
    // The interactive report must still be mounted.
    expect(hasReport).toBe(true);
  });

  // Regression (critic pass 4): a report saved before the paste limit was redacted and parsed in full.
  it("reads only the Pokemon that end within the first 16,000 characters of a longer paste", async () => {
    const row = shareRow();
    const data = { ...(row.data as Row), tournamentName: "", paste: `${PASTE}\n\nPichu\n${"- Protect\n".repeat(50_000)}\nGarchomp` };
    const { heroProps } = await renderPage({ ...row, data });
    expect(heroProps).toMatchObject({ species: ["Incineroar", "Flutter Mane"], heading: "Incineroar / Flutter Mane" });
    const meta = await generateMetadata({ params: Promise.resolve({ id: VALID_ID }), searchParams: Promise.resolve({}) });
    expect(meta.title).toBe("Incineroar / Flutter Mane — VGC Team by Ash");
  });

  it("lists no team for a longer paste with hidden fields, and still renders the page", async () => {
    const row = shareRow();
    const data = { ...(row.data as Row), privateFields: ["item"], paste: `${PASTE}\n${"- Protect\n".repeat(2_000)}` };
    const { heroProps } = await renderPage({ ...row, data });
    expect(heroProps).toMatchObject({ species: [], heading: "Stockholm Regional" });
    expect(renderToStaticMarkup(<ShareHero {...heroProps!} />)).not.toMatch(/Safety Goggles|Booster Energy/);
  });

  it("sends the hero in the HTML, with no loading screen beside it", async () => {
    const { loadingProps, html } = await renderPage(shareRow());

    expect(loadingProps).toBeNull();
    expect(html).toContain("Stockholm Regional");
    expect(html).not.toContain("Loading shared team");
  });

  // Regression (post-release): a redirect to "/?s=<id>" added the homepage's canonical and social tags to the report's own.
  it("stays on its own route and names that URL in every tag that has one", async () => {
    vi.mocked(getDb).mockReturnValue(makeSql(shareRow()) as never);
    const props = { params: Promise.resolve({ id: VALID_ID }), searchParams: Promise.resolve({}) };
    const meta = await generateMetadata(props);
    const url = `https://pokemonvgcteamreport.com/s/${VALID_ID}`;

    expect(meta.alternates?.canonical).toBe(url);
    expect(meta.openGraph?.url).toBe(url);
    expect(meta.openGraph?.title).toBe(meta.twitter?.title);
    expect((await renderPage(shareRow())).html).not.toContain("?s=");
  });

  it("puts the team in the HTML: one h1, sprites, byline, summary and a link to the report", async () => {
    const { heroProps } = await renderPage(shareRow(), ["Brock"]);
    const html = renderToStaticMarkup(<ShareHero {...heroProps!} />);

    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("Stockholm Regional");
    expect(html).toContain("Incineroar");
    expect(html).toContain("Flutter Mane");
    expect(html).toContain("sprites/home/incineroar.png");
    expect(html).toContain("sprites/home/fluttermane.png");
    expect(html).toContain("Top 8");
    expect(html).toContain("7-2");
    expect(html).toContain("by Ash with Brock");
    expect(html).toContain("Reg M-C");
    expect(html).toContain("Trick Room Incineroar balance");
    expect(html).toContain(`href="/s/${VALID_ID}"`);
    expect(html).not.toContain("undefined");
  });

  it("keeps the CTA keyboard-reachable at a 44px target", async () => {
    const { heroProps } = await renderPage(shareRow());
    const html = renderToStaticMarkup(<ShareHero {...heroProps!} />);

    // Global focus styling is applied via globals.css :focus-visible; the
    // touch target is the part that has to live on the element.
    expect(html).toContain("min-h-11");
    expect(html).toContain("page-container");
  });

  it("truncates a long creator summary rather than dumping it into the page", async () => {
    const summary = `${"Sun teams fold to this lead ".repeat(20)}end`;
    const { heroProps } = await renderPage(shareRow({ data: { paste: PASTE, teamSummary: summary } }));

    expect(heroProps!.summary.length).toBeLessThanOrEqual(221);
    expect(heroProps!.summary.endsWith("…")).toBe(true);
  });
});

describe("/s/[id] — privacy gate on the server-rendered hero", () => {
  it("renders no hero for a private report, and shows the loading screen", async () => {
    const { heroProps, loadingProps } = await renderPage(
      shareRow({ is_public: false, is_unlisted: false }),
    );

    expect(heroProps).toBeNull();
    // Not even the team name leaks into the fallback heading.
    expect(loadingProps?.heading).toBe("VGC Team Report");
  });

  it("renders no hero for an unlisted report (link-only by design, and noindex)", async () => {
    const { heroProps, loadingProps } = await renderPage(
      shareRow({ is_public: false, is_unlisted: true }),
    );

    expect(heroProps).toBeNull();
    expect(loadingProps).not.toBeNull();
  });

  it("never renders fields the creator marked private", () => {
    const props = buildShareHeroProps({
      shareId: VALID_ID,
      row: {
        is_public: true,
        data: { paste: PASTE, privateFields: ["item", "evs", "nature"] },
      },
      collaborators: [],
      heading: "Incineroar / Flutter Mane",
    });
    const html = renderToStaticMarkup(<ShareHero {...props!} />);

    expect(props!.species).toEqual(["Incineroar", "Flutter Mane"]);
    for (const hidden of ["Safety Goggles", "Booster Energy", "252", "Careful", "Timid"]) {
      expect(html).not.toContain(hidden);
    }
  });

  it.each([
    ["below a stray blank line", "Pikachu\n\nEVs: 252 Spe\n- Protect\n\nRaichu @ Life Orb\n- Protect"],
    ["split by Unicode separators", "Pikachu\nEVs:\u2028\u2028252 Spe\n- Protect\n\nRaichu @\u2028\u2028Life Orb\n- Protect"],
    ["below nicknames that look like set lines", "252 HP (Pikachu) @ Light Ball\nEVs: 252 Spe\n- Protect\n\n- Ace (Raichu) @\u2028\u2028Life Orb\n- Protect"],
  ])("keeps a hidden spread out of the JSON-LD, the heading and the hero: %s", async (_name, paste) => {
    vi.mocked(getDb).mockReturnValue(makeSql(shareRow({ data: { paste, privateFields: ["evs", "item"] } })) as never);
    const tree = await SharePage({ params: Promise.resolve({ id: VALID_ID }) });
    const jsonLd = (findByType(tree, JsonLd)?.props as { data: Row }).data;

    expect(jsonLd.name).toBe("Pikachu / Raichu - VGC Team Report");
    expect(jsonLd.description).toBe("VGC team: Pikachu, Raichu");
    expect(renderToStaticMarkup(tree)).not.toMatch(/252|Life Orb|Protect/);
  });

  it("keeps a hidden nature with a note out of the page and its metadata", async () => {
    const paste = "Pikachu\u2028Timid Nature (fast)\n- Protect\n\nRaichu\n\nNature: Timid\n- Protect";
    vi.mocked(getDb).mockReturnValue(makeSql(shareRow({ data: { paste, privateFields: ["nature"] } })) as never);
    const props = { params: Promise.resolve({ id: VALID_ID }), searchParams: Promise.resolve({}) };
    const tree = await SharePage(props);

    expect((findByType(tree, JsonLd)?.props as { data: Row }).data.description).toBe("VGC team: Pikachu, Raichu");
    expect(JSON.stringify(await generateMetadata(props)) + renderToStaticMarkup(tree)).not.toMatch(/timid|nature|fast/i);
  });

  it("refuses to build props for any row that is not explicitly public", () => {
    for (const is_public of [false, undefined, null, "true", 1]) {
      expect(
        buildShareHeroProps({
          shareId: VALID_ID,
          row: { is_public, is_unlisted: true, data: { paste: PASTE } },
          collaborators: [],
          heading: "Leaked",
        }),
      ).toBeNull();
    }
  });
});

describe("/s/[id] — degradation", () => {
  it("still renders the loading screen when the database is unreachable", async () => {
    vi.mocked(getDb).mockImplementation(() => {
      throw new Error("DATABASE_URL is not set");
    });
    const tree = await SharePage({ params: Promise.resolve({ id: VALID_ID }) });
    expect(findByType(tree, ShareHero)).toBeUndefined();
    expect(findByType(tree, ShareLoading)).toBeDefined();
  });

  it("renders a hero with no sprites when the share has no parseable paste", async () => {
    const { heroProps } = await renderPage(shareRow({ data: { paste: "", creatorName: "Ash" } }));

    expect(heroProps!.species).toEqual([]);
    const html = renderToStaticMarkup(<ShareHero {...heroProps!} />);
    expect(html).toContain("by Ash");
    expect(html).not.toContain("sprites/home");
  });
});
