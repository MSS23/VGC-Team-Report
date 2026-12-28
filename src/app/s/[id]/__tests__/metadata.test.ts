import { describe, it, expect, vi, beforeEach } from "vitest";

// generateMetadata's only external boundary is the DB — mock it and exercise
// the real metadata-shaping logic.
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/sharing/og-image", async (orig) => ({
  ...(await orig<typeof import("@/lib/sharing/og-image")>()),
  getShareOgCard: vi.fn(async () => null),
  scheduleOgImageBackfill: vi.fn(),
}));

import { getDb } from "@/lib/db";
import { getShareOgCard, scheduleOgImageBackfill, ogCardFingerprint } from "@/lib/sharing/og-image";
import { generateMetadata } from "@/app/s/[id]/page";

type Row = Record<string, unknown>;

/** Minimal tagged-template `sql` stand-in: one share row, no collaborators. */
function makeSql(row: Row | null) {
  return (strings: TemplateStringsArray) => {
    const q = strings.join(" ? ");
    if (/FROM shares WHERE id/.test(q)) return Promise.resolve(row ? [row] : []);
    if (/FROM collaborators/.test(q)) return Promise.resolve([]);
    return Promise.resolve([]);
  };
}

const VALID_ID = "abcd1234";

function args(id = VALID_ID, key?: string) {
  return {
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve(key ? { key } : {}),
  };
}

function shareRow(overrides: Row = {}): Row {
  return {
    data: { paste: "Garchomp @ Life Orb\n", creatorName: "Ash" },
    is_public: true,
    is_unlisted: false,
    ...overrides,
  };
}

/** The `types` map Next renders as <link rel="alternate" type=… href=… />. */
function oembedAlternate(meta: Awaited<ReturnType<typeof generateMetadata>>) {
  const types = meta.alternates?.types as
    | Record<string, Array<{ url: string; title?: string }> | undefined>
    | undefined;
  return types?.["application/json+oembed"];
}

beforeEach(() => {
  vi.mocked(getDb).mockReset();
  vi.mocked(scheduleOgImageBackfill).mockClear();
});

describe("generateMetadata /s/[id] — oEmbed discovery link", () => {
  it("advertises /api/oembed with the share URL as the `url` query param", async () => {
    vi.mocked(getDb).mockReturnValue(makeSql(shareRow()) as never);
    const meta = await generateMetadata(args());

    const alternate = oembedAlternate(meta);
    expect(alternate).toHaveLength(1);
    expect(alternate![0].url).toBe(
      `https://pokemonvgcteamreport.com/api/oembed?url=${encodeURIComponent(
        `https://pokemonvgcteamreport.com/s/${VALID_ID}`,
      )}`,
    );
    // Titled so unfurlers can label the endpoint; matches the page title.
    expect(alternate![0].title).toBe(meta.title);
  });

  it("emits a href whose `url` param is a share URL /api/oembed accepts", async () => {
    vi.mocked(getDb).mockReturnValue(makeSql(shareRow()) as never);
    const meta = await generateMetadata(args());

    const href = new URL(oembedAlternate(meta)![0].url);
    expect(href.pathname).toBe("/api/oembed");
    const target = href.searchParams.get("url");
    expect(target).not.toBeNull();
    // The route rejects anything its /\/s\/([A-Za-z0-9]{6,12})/ probe misses.
    expect(target).toMatch(/\/s\/([A-Za-z0-9]{6,12})/);
  });

  it("omits the discovery link for unlisted shares (/api/oembed is public-only)", async () => {
    vi.mocked(getDb).mockReturnValue(
      makeSql(shareRow({ is_public: false, is_unlisted: true })) as never,
    );
    const meta = await generateMetadata(args());

    expect(oembedAlternate(meta)).toBeUndefined();
    // The canonical is unaffected.
    expect(meta.alternates?.canonical).toBe(
      `https://pokemonvgcteamreport.com/s/${VALID_ID}`,
    );
  });

  it("uses the on-demand card, as a large image, when none has been pre-rendered", async () => {
    const row = shareRow();
    vi.mocked(getDb).mockReturnValue(makeSql(row) as never);
    const meta = await generateMetadata(args());

    const fp = ogCardFingerprint(row.data as Record<string, unknown>);
    const image = {
      url: `https://pokemonvgcteamreport.com/s/${VALID_ID}/opengraph-image?v=${fp}`,
      width: 1200,
      height: 630,
    };
    expect(meta.openGraph?.images).toEqual([expect.objectContaining(image)]);
    expect(meta.twitter?.images).toEqual([expect.objectContaining(image)]);
    expect((meta.twitter as { card?: string }).card).toBe("summary_large_image");
  });

  it.each(["does-not-exist-xyz", "short", "zzzz9999"])("404s for the missing id %s", async (id) => {
    vi.mocked(getDb).mockReturnValue(makeSql(null) as never);
    await expect(generateMetadata(args(id))).rejects.toMatchObject({
      digest: expect.stringContaining("404"),
    });
  });

  it("points og:image at the pre-rendered Blob card when one exists", async () => {
    const row = shareRow();
    const fp = ogCardFingerprint(row.data as Record<string, unknown>);
    vi.mocked(getShareOgCard).mockResolvedValueOnce({ url: `https://blob.example/og/${VALID_ID}.png?v=${fp}`, fp });
    vi.mocked(getDb).mockReturnValue(makeSql(row) as never);
    const meta = await generateMetadata(args());

    const images = meta.openGraph?.images as Array<{ url: string; width: number }>;
    expect(images[0].url).toBe(`https://blob.example/og/${VALID_ID}.png?v=${fp}`);
    expect(images[0].width).toBe(1200);
    expect((meta.twitter as { card?: string }).card).toBe("summary_large_image");
    expect(scheduleOgImageBackfill).not.toHaveBeenCalled();
  });

  it("skips a stored card drawn before the creator hid the items, on every view until the redraw lands", async () => {
    const before = { paste: "Garchomp @ Life Orb\n", creatorName: "Ash" };
    const stale = { url: `https://blob.example/og/${VALID_ID}.png?v=old`, fp: ogCardFingerprint(before) };
    const now = { ...before, privateFields: ["item"] };
    vi.mocked(getDb).mockReturnValue(makeSql(shareRow({ data: now })) as never);

    // The second view is a failed backfill: the stale card is still stored.
    for (let view = 1; view <= 2; view++) {
      vi.mocked(getShareOgCard).mockResolvedValueOnce(stale);
      const meta = await generateMetadata(args());
      const live = `https://pokemonvgcteamreport.com/s/${VALID_ID}/opengraph-image?v=${ogCardFingerprint(now)}`;
      expect(meta.openGraph?.images).toEqual([expect.objectContaining({ url: live })]);
      expect(meta.twitter?.images).toEqual([expect.objectContaining({ url: live })]);
      expect(JSON.stringify(meta)).not.toContain("blob.example");
      expect(scheduleOgImageBackfill).toHaveBeenCalledTimes(view);
    }
  });

  const STRAY = "Pikachu\n\nEVs: 252 Spe\n- Protect\n\nTimid Nature\n\nRaichu @ Life Orb\n- Protect";
  const SPLIT = "Pikachu\nEVs:\u2028\u2028252 Spe\nTimid\u2028\u2028Nature\n- Protect\n\nRaichu @\u2028\u2028Life Orb\n- Protect";
  const NICKNAMES = "252 HP (Pikachu) @ Light Ball\nEVs: 252 Spe\n- Protect\n\n- Ace (Raichu) @\u2028\u2028Life Orb\n- Protect";
  it.each([
    ["hidden", ["evs", "ivs", "nature", "item"], STRAY],
    ["not hidden", [], STRAY],
    ["hidden and split by Unicode separators", ["evs", "ivs", "nature", "item"], SPLIT],
    ["not hidden and split by Unicode separators", [], SPLIT],
    ["hidden below nicknames that look like set lines", ["evs", "ivs", "nature", "item"], NICKNAMES],
    ["not hidden below nicknames that look like set lines", [], NICKNAMES],
  ])("never lists a set line as a species when the spread is %s", async (_name, privateFields, paste) => {
    vi.mocked(getDb).mockReturnValue(makeSql(shareRow({ data: { paste, privateFields } })) as never);
    const meta = await generateMetadata(args());
    expect(meta.title).toBe("Pikachu / Raichu — VGC Team");
    expect(JSON.stringify(meta)).not.toMatch(/252|Timid|Life Orb|Protect/);
  });

  it("leaks nothing into <head> for a private report", async () => {
    vi.mocked(getDb).mockReturnValue(
      makeSql(shareRow({ is_public: false, is_unlisted: false, data: { paste: "Garchomp @ Life Orb\n", tournamentName: "Secret Regional" } })) as never,
    );
    const meta = await generateMetadata(args());

    expect(meta.title).toEqual({ absolute: "VGC Team Report" });
    expect(meta.robots).toEqual({ index: false, follow: false });
    expect(meta.description).toBeUndefined();
    expect(meta.openGraph).toBeUndefined();
    expect(JSON.stringify(meta)).not.toContain("Secret Regional");
  });

  it("queues a backfill render when the share has no card yet", async () => {
    vi.mocked(getDb).mockReturnValue(makeSql(shareRow()) as never);
    await generateMetadata(args());
    expect(scheduleOgImageBackfill).toHaveBeenCalledWith(VALID_ID, expect.any(Object), { isPublic: true, isUnlisted: false });
  });
});
