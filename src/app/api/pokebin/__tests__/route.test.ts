import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));

import { apiGuard } from "@/lib/security/api-guard";
import { GET } from "../route";

const ID = "0123456789abcdef";
const LINK = `https://pokebin.com/${ID}`;
const TEAM = "Incineroar @ Sitrus Berry\nAbility: Intimidate\n- Fake Out";
const req = (url?: string) =>
  new NextRequest(`https://x.test/api/pokebin${url === undefined ? "" : `?url=${encodeURIComponent(url)}`}`);
const open = (data: object = {}) =>
  Response.json({
    encrypted: false,
    data: { title: "Rain", author: "a", notes: "", format: "", rental: "", content: TEAM, ...data },
  });
const challenge = (status: number) =>
  new Response("<!DOCTYPE html><title>Just a moment...</title>", { status, headers: { "content-type": "text/html" } });

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.mocked(apiGuard).mockReset().mockResolvedValue(null);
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

describe("GET /api/pokebin", () => {
  it("returns the team text and title", async () => {
    fetchMock.mockResolvedValue(open());
    const res = await GET(req(LINK));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ paste: TEAM, title: "Rain" });
  });

  it.each(["", "  ", "Untitled", "Untitled 12", null])("drops the placeholder title %j", async (title) => {
    fetchMock.mockResolvedValue(open({ title }));
    expect((await (await GET(req(LINK))).json()).title).toBeNull();
  });

  // Safety fact: the upstream URL is always built from a validated id on an allowlisted host.
  it.each([LINK, `http://pokebin.malaow3.com/${ID}/?next=https://evil.example#x`, `POKEBIN.COM/${ID.toUpperCase()}`])(
    "fetches only the fixed PokeBin URL for %j, and never follows a redirect",
    async (url) => {
      fetchMock.mockResolvedValue(open());
      await GET(req(url));
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith(
        `https://pokebin.com/${ID}/json`,
        expect.objectContaining({ redirect: "manual" }),
      );
    },
  );

  it.each([
    ["no url", undefined],
    ["another host", `https://evil.example/${ID}`],
    ["an internal address", `http://169.254.169.254/${ID}`],
    ["the allowed host as userinfo", `https://pokebin.com@evil.example/${ID}`],
    ["the allowed host as a prefix", `https://pokebin.com.evil.example/${ID}`],
    ["another port", `https://pokebin.com:8443/${ID}`],
    ["a PokePaste link", "https://pokepast.es/abc123"],
    ["a short id", "https://pokebin.com/abc123"],
    ["a non-hex id", "https://pokebin.com/0123456789abcdeg"],
    ["a path traversal", `https://pokebin.com/${ID}/../../admin`],
    ["an encoded traversal", `https://pokebin.com/${ID}%2F..%2Fadmin`],
  ])("rejects %s without any upstream request", async (_label, url) => {
    await expectError(await GET(req(url)), 400, /PokeBin link/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a redirect from PokeBin", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 302, headers: { location: "https://evil.example/" } }));
    await expectError(await GET(req(LINK)), 502, /paste the team text/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("says a password-protected paste can't be imported", async () => {
    fetchMock.mockResolvedValue(Response.json({ encrypted: true, data: "ciphertext" }));
    await expectError(
      await GET(req(LINK)),
      422,
      /^This PokeBin paste is password-protected and can't be imported\. Open it on PokeBin, then copy the team text here\.$/,
    );
  });

  it("says a dead link was not found", async () => {
    fetchMock.mockResolvedValue(new Response("Not found", { status: 404 }));
    await expectError(await GET(req(LINK)), 404, /link not found/);
  });

  it.each([403, 503, 200])("reports a Cloudflare page (HTTP %i) as blocked, not as missing", async (status) => {
    fetchMock.mockResolvedValue(challenge(status));
    await expectError(await GET(req(LINK)), 502, /blocked the request.*paste the team text/);
  });

  it("refuses an oversize response", async () => {
    fetchMock.mockResolvedValue(open({ content: "x".repeat(100 * 1024) }));
    await expectError(await GET(req(LINK)), 502, /too large/);
  });

  it.each([{ encrypted: false, data: { title: "x" } }, { encrypted: false, data: { content: "" } }, [], null])(
    "refuses JSON that holds no team: %j",
    async (body) => {
      fetchMock.mockResolvedValue(Response.json(body));
      await expectError(await GET(req(LINK)), 502, /Couldn't read a team/);
    },
  );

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

  it("gives up after 5 seconds when the body stalls after the headers", async () => {
    fakeTimeouts();
    fetchMock.mockImplementation(async (_url, init) => stalledBody(init));
    const pending = GET(req(LINK));
    await vi.advanceTimersByTimeAsync(5000);
    await expectError(await pending, 504, /too long/);
  });

  it("reports a network failure", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expectError(await GET(req(LINK)), 502, /Couldn't reach PokeBin/);
  });

  it("is rate limited before any upstream request", async () => {
    vi.mocked(apiGuard).mockResolvedValue(NextResponse.json({ error: "Too many requests" }, { status: 429 }));
    expect((await GET(req(LINK))).status).toBe(429);
    expect(apiGuard).toHaveBeenCalledWith(expect.anything(), { rateLimit: { key: "pokebin", max: 20 } });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
