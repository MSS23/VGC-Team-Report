import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/sharing/team-graphic-image", async (orig) => ({
  ...(await orig<typeof import("@/lib/sharing/team-graphic-image")>()),
  renderTeamGraphic: vi.fn(async (_data: unknown, _style: string, cache: string) =>
    new Response("team card", { headers: { "Content-Type": "image/png", "Cache-Control": cache } })),
}));
vi.mock("@/app/opengraph-image", () => ({ default: async () => new Response("branded") }));

import { getDb } from "@/lib/db";
import { renderTeamGraphic } from "@/lib/sharing/team-graphic-image";
import { GET } from "@/app/s/[id]/opengraph-image/route";

const row = { data: { paste: "Garchomp @ Life Orb" }, is_public: true, is_unlisted: false };
const withRow = (found: object | null) =>
  vi.mocked(getDb).mockReturnValue((async () => (found ? [found] : [])) as never);

let ip = 0;
async function get(id = "abcd1234") {
  const request = new Request(`https://x.test/s/${id}/opengraph-image`, { headers: { "x-forwarded-for": `10.0.0.${++ip}` } });
  const response = await GET(request, { params: Promise.resolve({ id }) });
  return { status: response.status, type: response.headers.get("content-type"), cache: response.headers.get("cache-control"), body: await response.text() };
}

beforeEach(() => {
  vi.mocked(getDb).mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.mocked(console.error).mockRestore());

describe("GET /s/[id]/opengraph-image", () => {
  it("draws the team card for a public report", async () => {
    withRow(row);
    expect(await get()).toMatchObject({ status: 200, type: "image/png", body: "team card" });
  });

  it("stops serving a public card soon after the report goes private or is deleted", async () => {
    // Same URL throughout: changing `?v=` in the page cannot recall a link already posted.
    withRow(row);
    const shared = await get();
    expect(shared.body).toBe("team card");
    expect(shared.cache).toBe("public, max-age=0, s-maxage=30, must-revalidate");

    withRow({ ...row, is_public: false });
    expect(await get()).toMatchObject({ status: 200, body: "branded", cache: shared.cache });
    withRow(null);
    expect(await get()).toMatchObject({ status: 200, body: "branded", cache: shared.cache });
  });

  it("caches an unlisted card only briefly, so making it private takes effect", async () => {
    withRow({ ...row, is_public: false, is_unlisted: true });
    expect(await get()).toMatchObject({ body: "team card", cache: expect.stringContaining("s-maxage=30") });
  });

  it("sends the same branded image for private, missing and malformed ids", async () => {
    withRow({ ...row, is_public: false });
    const privateReport = await get();
    withRow(null);
    expect(privateReport).toMatchObject({ status: 200, type: "image/png", body: "branded", cache: expect.stringContaining("s-maxage=30") });
    expect(await get()).toEqual(privateReport);
    expect(await get("does-not-exist-xyz")).toEqual(privateReport);
  });

  it("sends the branded image when the database or the render fails", async () => {
    vi.mocked(getDb).mockImplementation(() => { throw new Error("db down"); });
    expect(await get()).toMatchObject({ status: 200, body: "branded" });

    withRow(row);
    // A render error surfaces while the body streams, not when the image is made.
    const failing = new ReadableStream({ start: (c) => c.error(new Error("bad sprite")) });
    vi.mocked(renderTeamGraphic).mockResolvedValueOnce(new Response(failing) as never);
    expect(await get()).toMatchObject({ status: 200, body: "branded" });
  });
});
