import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));

import { GET } from "../route";

const LINK = "https://pokepast.es/abc123";
const TEAM = "Incineroar @ Sitrus Berry\nAbility: Intimidate\n- Fake Out";
const req = (url?: string) =>
  new NextRequest(`https://x.test/api/pokepaste${url === undefined ? "" : `?url=${encodeURIComponent(url)}`}`);

const fetchMock = vi.fn<typeof fetch>();
/** Answer the /raw request and the title-page request separately. */
const upstream = (raw: () => Response, page = () => new Response("<h1>Manny&#39;s Rain</h1>")) =>
  fetchMock.mockImplementation(async (url) => (String(url).endsWith("/raw") ? raw() : page()));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** AbortSignal.timeout on the fake clock. */
function fakeTimeouts() {
  vi.useFakeTimers();
  vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException("timed out", "TimeoutError")), ms);
    return controller.signal;
  });
}
/** Like real fetch: headers and some bytes arrive, then nothing until the signal aborts the body. */
const stalledBody = (init?: RequestInit) =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("{"));
        init!.signal!.addEventListener("abort", () => controller.error(init!.signal!.reason));
      },
    }),
  );

async function expectError(res: Response, status: number, message: RegExp) {
  expect(res.status).toBe(status);
  expect((await res.json()).error).toMatch(message);
}

describe("GET /api/pokepaste", () => {
  // Safety fact: the upstream URLs are always built from a validated id on an allowlisted host.
  it.each([LINK, "http://www.pokepast.es/abc123/raw/?next=https://evil.example#x"])(
    "returns the team for %j, fetching only the fixed PokePaste URLs",
    async (url) => {
      upstream(() => new Response(TEAM));
      const res = await GET(req(url));
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ paste: TEAM, title: "Manny's Rain" });
      expect(fetchMock.mock.calls.map(([u, init]) => [u, init?.redirect])).toEqual([
        [LINK, "manual"],
        [`${LINK}/raw`, "manual"],
      ]);
    },
  );

  it.each([
    ["no url", undefined],
    ["another host", "https://evil.example/abc123"],
    ["the allowed host as userinfo", "https://pokepast.es@evil.example/abc123"],
    ["another port", "https://pokepast.es:8443/abc123"],
    ["a PokeBin link", "https://pokebin.com/0123456789abcdef"],
    ["a bad id", "https://pokepast.es/abc-123"],
    ["a deeper path", "https://pokepast.es/abc123/../../x"],
  ])("rejects %s without any upstream request", async (_label, url) => {
    await expectError(await GET(req(url)), 400, /PokePaste link/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says a dead link was not found", async () => {
    upstream(() => new Response("nope", { status: 404 }));
    await expectError(await GET(req(LINK)), 404, /^PokePaste link not found/);
  });

  it.each([401, 403, 503, 200])("reports an HTML page (HTTP %i) as blocked or private", async (status) => {
    upstream(() => new Response("<!DOCTYPE html><title>Just a moment...</title>", { status }));
    await expectError(await GET(req(LINK)), 502, /blocked the request, or this paste is private/);
  });

  it("refuses an oversize paste", async () => {
    upstream(() => new Response("x".repeat(100 * 1024 + 1)));
    await expectError(await GET(req(LINK)), 502, /too large/);
  });

  it("still imports the team when only the title page is oversize", async () => {
    upstream(() => new Response(TEAM), () => new Response("<h1>Rain</h1>" + "x".repeat(100 * 1024)));
    const res = await GET(req(LINK));
    await expect(res.json()).resolves.toEqual({ paste: TEAM, title: null });
  });

  it("gives up after 5 seconds", async () => {
    fakeTimeouts();
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason));
        }),
    );
    const pending = GET(req(LINK));
    await vi.advanceTimersByTimeAsync(5000);
    await expectError(await pending, 504, /too long/);
  });

  it("gives up after 5 seconds when the paste body stalls after the headers", async () => {
    fakeTimeouts();
    fetchMock.mockImplementation(async (_url, init) => stalledBody(init));
    const pending = GET(req(LINK));
    await vi.advanceTimersByTimeAsync(5000);
    await expectError(await pending, 504, /too long/);
  });

  it("still imports the team after 5 seconds when only the title page stalls", async () => {
    fakeTimeouts();
    fetchMock.mockImplementation(async (url, init) =>
      String(url).endsWith("/raw") ? new Response(TEAM) : stalledBody(init),
    );
    const pending = GET(req(LINK));
    await vi.advanceTimersByTimeAsync(5000);
    await expect((await pending).json()).resolves.toEqual({ paste: TEAM, title: null });
  });

  it.each([
    ["keeps the title of a slow page", 4900, "Rain"],
    ["gives up on the title of a page past the limit", 9000, null],
  ])("%s, and a healthy paste still imports", async (_label, titleDelay, title) => {
    fakeTimeouts();
    fetchMock.mockImplementation(
      (url, init) =>
        new Promise((resolve, reject) => {
          const isRaw = String(url).endsWith("/raw");
          setTimeout(() => resolve(new Response(isRaw ? TEAM : "<h1>Rain</h1>")), isRaw ? 4000 : titleDelay);
          init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason));
        }),
    );
    const pending = GET(req(LINK));
    // Both fit in one 5s window only if the requests run side by side.
    await vi.advanceTimersByTimeAsync(5000);
    const res = await pending;
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ paste: TEAM, title });
    const [first, second] = fetchMock.mock.calls.map(([, init]) => init!.signal);
    expect(first).not.toBe(second);
  });
});
