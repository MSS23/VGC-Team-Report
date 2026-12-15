// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS } from "@/lib/utils/safe-storage";
import { isUntrackedSignUp, mergeAttribution, parseUtm, restoreLatestUtm, utmProperties } from "@/lib/utm";

type UtmModule = typeof import("@/lib/utm");
/** A fresh module is a fresh page load: module memory is gone, localStorage stays. */
async function pageLoad(search = ""): Promise<UtmModule> {
  vi.resetModules();
  const utm = await import("@/lib/utm");
  utm.rememberLanding(search);
  return utm;
}
const stored = () => localStorage.getItem(STORAGE_KEYS.utmAttribution);

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("parseUtm", () => {
  it("reads all five params from a search string or a full URL", () => {
    const query = "?utm_source=tt1&utm_medium=social&utm_campaign=launch&utm_content=clip&utm_term=vgc";
    const expected = { utm_source: "tt1", utm_medium: "social", utm_campaign: "launch", utm_content: "clip", utm_term: "vgc" };
    expect(parseUtm(query)).toEqual(expected);
    expect(parseUtm(`https://example.com/explore${query}#top`)).toEqual(expected);
  });

  it("accepts any key case and keeps value case", () => {
    expect(parseUtm("?UTM_Source=TT1")).toEqual({ utm_source: "TT1" });
  });

  it("trims, strips control characters and caps length", () => {
    expect(parseUtm("?utm_source=%20t%00t%0A1%20")).toEqual({ utm_source: "tt1" });
    expect(parseUtm(`?utm_source=${"a".repeat(500)}`)?.utm_source).toHaveLength(100);
  });

  it("returns null with no usable param", () => {
    for (const input of ["", "?", "?ref=x&fbclid=1", "?utm_source=&utm_medium=%20", "?utm_id=9", "https://example.com/"]) {
      expect(parseUtm(input)).toBeNull();
    }
  });

  it("survives malformed encoding and repeated params", () => {
    expect(parseUtm("?utm_source=%E0%A4%A&utm_medium=a&utm_medium=b")?.utm_medium).toBe("a");
  });
});

describe("first and last touch", () => {
  it("replaces the last touch whole, so values from two campaigns never mix", () => {
    const first = { utm_source: "tt1", utm_campaign: "launch" };
    expect(mergeAttribution({ first, last: first }, { utm_source: "ig1" })).toEqual({ first, last: { utm_source: "ig1" } });
  });

  it("keeps first touch across visits and ignores non-UTM landings", async () => {
    (await pageLoad("?utm_source=tt1")).getAttribution(true);
    (await pageLoad("?utm_source=ig1")).getAttribution(true);
    const organic = await pageLoad("?redirect_url=/");
    expect(organic.getAttribution(true)).toEqual({ first: { utm_source: "tt1" }, last: { utm_source: "ig1" } });
  });

  it("does not let an already-saved landing overwrite a newer one from another tab", async () => {
    const tabA = await pageLoad("?utm_source=tt1");
    tabA.getAttribution(true);
    (await pageLoad("?utm_source=ig1")).getAttribution(true);
    expect(tabA.getAttribution(true).last).toEqual({ utm_source: "ig1" });
  });

  it("falls back to memory when storage is blocked", async () => {
    const blocked = () => { throw new DOMException("blocked", "SecurityError"); };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    const utm = await pageLoad("?utm_source=tt1");
    utm.getAttribution(true);
    expect(utm.getAttribution(true).first).toEqual({ utm_source: "tt1" });
  });

  it("ignores corrupt stored data", async () => {
    for (const bad of ["{", "null", "[]", '{"first":"x","last":{"utm_source":5,"evil":"y"}}']) {
      localStorage.setItem(STORAGE_KEYS.utmAttribution, bad);
      expect(utmProperties((await pageLoad()).getAttribution(true))).toEqual({ initial: {}, latest: {} });
    }
  });
});

describe("client-side landings", () => {
  it("keeps the first of several landings seen before consent", async () => {
    const utm = await pageLoad("?utm_source=tt1");
    utm.rememberLanding("utm_source=ig1");
    utm.rememberLanding("page=2");
    expect(localStorage.length).toBe(0);
    expect(utm.getAttribution(true)).toEqual({ first: { utm_source: "tt1" }, last: { utm_source: "ig1" } });
  });

  it("never overwrites a first touch saved on an earlier visit", async () => {
    (await pageLoad("?utm_source=tt1")).getAttribution(true);
    const utm = await pageLoad();
    utm.rememberLanding("utm_source=ig1");
    expect(utm.getAttribution(true)).toEqual({ first: { utm_source: "tt1" }, last: { utm_source: "ig1" } });
  });
});

describe("consent", () => {
  it("stores nothing until consent, then saves the landing", async () => {
    const utm = await pageLoad("?utm_source=tt1");
    expect(utm.getAttribution(false)).toEqual({});
    expect(localStorage.length).toBe(0);
    expect(utm.getAttribution(true).first).toEqual({ utm_source: "tt1" });
    expect(stored()).toContain("tt1");
  });

  it("deletes stored data on withdrawal and recovers this landing on re-consent", async () => {
    const utm = await pageLoad("?utm_source=tt1");
    utm.getAttribution(true);
    utm.claimSignUp({ id: "u1", createdAt: new Date() });
    utm.clearAttribution();
    expect(localStorage.length).toBe(0);
    expect(utm.getAttribution(true).last).toEqual({ utm_source: "tt1" });
  });
});

describe("PostHog properties", () => {
  it("maps both touches and nulls missing params so stale values are cleared", () => {
    const { initial, latest } = utmProperties({ first: { utm_source: "tt1", utm_campaign: "launch" }, last: { utm_source: "ig1" } });
    expect(initial).toEqual({
      initial_utm_source: "tt1", initial_utm_medium: null, initial_utm_campaign: "launch", initial_utm_content: null, initial_utm_term: null,
    });
    expect(latest).toEqual({ utm_source: "ig1", utm_medium: null, utm_campaign: null, utm_content: null, utm_term: null });
  });

  it("restores the last touch only when every utm_* is empty", () => {
    const { latest } = utmProperties({ last: { utm_source: "tt1" } });
    const nulled: Record<string, unknown> = { utm_source: null, fbclid: "x" };
    restoreLatestUtm(nulled, latest);
    expect(nulled).toMatchObject({ utm_source: "tt1", fbclid: "x" });
    const live = { utm_source: "ig1" };
    restoreLatestUtm(live, latest);
    expect(live.utm_source).toBe("ig1");
  });
});

describe("sign-up dedupe", () => {
  const now = Date.UTC(2026, 11, 15, 12);
  const minutesAgo = (m: number) => ({ id: "u1", createdAt: new Date(now - m * 60_000) });

  it("accepts only new, untracked accounts", () => {
    expect(isUntrackedSignUp(minutesAgo(1), null, now)).toBe(true);
    expect(isUntrackedSignUp(minutesAgo(0), null, now)).toBe(true);
    expect(isUntrackedSignUp(minutesAgo(11), null, now)).toBe(false);
    expect(isUntrackedSignUp(minutesAgo(1), "u1", now)).toBe(false);
    expect(isUntrackedSignUp({ id: "u1", createdAt: null }, null, now)).toBe(false);
  });

  it("allows at most two minutes of clock skew into the future", () => {
    expect(isUntrackedSignUp(minutesAgo(-2), null, now)).toBe(true);
    expect(isUntrackedSignUp(minutesAgo(-2.1), null, now)).toBe(false);
    expect(isUntrackedSignUp(minutesAgo(-9), null, now)).toBe(false);
  });

  it("claims once per user, across re-renders and reloads", async () => {
    const utm = await pageLoad();
    expect(utm.claimSignUp(minutesAgo(1), now)).toBe(true);
    expect(utm.claimSignUp(minutesAgo(1), now)).toBe(false);
    const reloaded = await pageLoad();
    expect(reloaded.claimSignUp(minutesAgo(2), now)).toBe(false);
    expect(reloaded.claimSignUp({ ...minutesAgo(1), id: "u2" }, now)).toBe(true);
  });

  it("still claims once per page when storage is blocked", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
    const utm = await pageLoad();
    expect(utm.claimSignUp(minutesAgo(1), now)).toBe(true);
    expect(utm.claimSignUp(minutesAgo(1), now)).toBe(false);
  });
});
