import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchJson, readJsonResponse } from "@/lib/api/fetch-json";

const ok = (body: string) => new Response(body, { status: 200, headers: { "Content-Type": "application/json" } });

/** Accepts only `{ n: number }`. */
const validateN = (raw: unknown) => {
  if (!raw || typeof raw !== "object") return null;
  const { n } = raw as { n?: unknown };
  return typeof n === "number" ? { n } : null;
};

afterEach(() => vi.unstubAllGlobals());

describe("readJsonResponse", () => {
  it("returns the parsed body as unknown", async () => {
    expect(await readJsonResponse(ok('{"a":1}'))).toEqual({ body: { a: 1 } });
    expect(await readJsonResponse(ok("null"))).toEqual({ body: null });
  });

  it.each([["malformed", "{nope"], ["empty", ""]])("returns an error for %s JSON", async (_label, body) => {
    const parsed = await readJsonResponse(new Response(body, { status: 409 }));
    expect("error" in parsed).toBe(true);
    if (!("error" in parsed)) return;
    expect(parsed.error).toEqual({ reason: "invalid-json", message: "Invalid JSON response", status: 409 });
  });
});

describe("fetchJson", () => {
  it("returns the validated body", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ok('{"n":7,"extra":"dropped by the validator"}')));
    expect(await fetchJson("/x", validateN)).toEqual({ data: { n: 7 } });
  });

  it("passes the init through to fetch", async () => {
    const spy = vi.fn(async () => ok('{"n":1}'));
    vi.stubGlobal("fetch", spy);
    await fetchJson("/x", validateN, { method: "POST" });
    expect(spy).toHaveBeenCalledWith("/x", { method: "POST" });
  });

  it("reports a rejected shape instead of handing back an unvalidated value", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ok('{"n":"not a number"}')));
    const result = await fetchJson("/x", validateN);
    expect(result).toEqual({
      error: { reason: "invalid-shape", message: "Unexpected response shape", status: 200 },
    });
    expect("data" in result).toBe(false);
  });

  it("treats a thrown validator as a rejection, not an exception", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ok('{"n":1}')));
    const result = await fetchJson("/x", () => {
      throw new Error("schema chunk failed to load");
    });
    expect(result).toEqual({
      error: { reason: "invalid-shape", message: "Unexpected response shape", status: 200 },
    });
  });

  it("rejects a nullish validator result", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ok('{"n":1}')));
    expect(await fetchJson("/x", () => undefined)).toEqual({
      error: { reason: "invalid-shape", message: "Unexpected response shape", status: 200 },
    });
  });

  it("reports a non-OK status without calling the validator", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"n":1}', { status: 404 })));
    const validate = vi.fn(validateN);
    expect(await fetchJson("/x", validate)).toEqual({
      error: { reason: "http", message: "Request failed (404)", status: 404 },
    });
    expect(validate).not.toHaveBeenCalled();
  });

  it("reports a malformed body", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ok("{nope")));
    expect(await fetchJson("/x", validateN)).toEqual({
      error: { reason: "invalid-json", message: "Invalid JSON response", status: 200 },
    });
  });

  it("never throws on a failed request", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await fetchJson("/x", validateN)).toEqual({
      error: { reason: "network", message: "offline", status: null },
    });
  });
});
