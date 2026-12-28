import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn() }));

import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/lib/db";
import { DELETE, POST } from "../route";
import { CHAMPIONS_SAMPLE_TEAMS, SAMPLE_PASTE } from "@/data/champions-sample-teams";

const req = (body: string) => new NextRequest("https://x.test/api/user/drafts", { method: "POST", body });

beforeEach(() => {
  vi.mocked(getDb).mockReset();
  vi.mocked(auth).mockReset().mockResolvedValue({ userId: "user_1" } as never);
});

describe("POST /api/user/drafts", () => {
  it("returns 401 when signed out", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as never);
    const res = await POST(req("{}"));
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: "Unauthorized" });
  });

  it("returns 400 Invalid JSON body for malformed JSON without touching the DB", async () => {
    const res = await POST(req("{nope"));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: "Invalid JSON body" });
    expect(getDb).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/user/drafts (regression: unvalidated draftId reached SQL)", () => {
  const del = (body: unknown) =>
    new NextRequest("https://x.test/api/user/drafts", { method: "DELETE", body: JSON.stringify(body) });

  it.each([
    ["an object", { draftId: { $ne: null } }],
    ["an array", { draftId: ["abcd1234"] }],
    ["a number", { draftId: 12345678 }],
    ["the wrong length", { draftId: "abc" }],
    ["illegal characters", { draftId: "abcd-123" }],
  ])("rejects a draftId that is %s without touching the DB", async (_label, body) => {
    const res = await DELETE(del(body));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: "Invalid draftId" });
    expect(getDb).not.toHaveBeenCalled();
  });

  it("keeps the Missing draftId response", async () => {
    const res = await DELETE(del({}));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: "Missing draftId" });
  });

  it("deletes a well-formed draft id, scoped to the owner", async () => {
    const sql = vi.fn(async () => []);
    vi.mocked(getDb).mockReturnValue(sql as never);
    const res = await DELETE(del({ draftId: "abcd1234" }));
    expect(res.status).toBe(200);
    expect(sql).toHaveBeenCalledTimes(1);
    expect(sql.mock.calls[0].slice(1)).toEqual(["abcd1234", "user_1"]);
  });
});

/** Regressions (critic pass 3). */
describe("POST /api/user/drafts: samples and long pastes", () => {
  const KANGASKHAN = "Kangaskhan-Mega @ Kangaskhanite\nAbility: Parental Bond\nLevel: 50\nEVs: 252 HP / 252 Atk / 4 SpD\nAdamant Nature\n- Fake Out\n- Double-Edge\n- Sucker Punch\n- Protect";
  const save = (paste: string) => POST(req(JSON.stringify({ state: { paste, notes: {}, matchupPlans: [] } })));

  beforeEach(() => {
    vi.mocked(getDb).mockReturnValue(vi.fn(async () => []) as never);
  });

  it.each([
    ["a real team led by Mega Kangaskhan", KANGASKHAN],
    ["an edited sample", SAMPLE_PASTE.replace("Jolly Nature", "Adamant Nature")],
    ["a paste of exactly 16,000 characters", KANGASKHAN.padEnd(16_000, "\n")],
  ])("saves %s", async (_name, paste) => {
    expect((await save(paste)).status).toBe(200);
  });

  it.each([
    ["the original sample", SAMPLE_PASTE],
    ["the sample with Windows line endings", SAMPLE_PASTE.replace(/\n/g, "\r\n")],
    ["the sample with extra spaces and blank lines", `\n${SAMPLE_PASTE.replace(/\n/g, "  \n").replace(/\n  \n/g, "\n\n\n")}\n\n`],
    ...CHAMPIONS_SAMPLE_TEAMS.map((team) => [team.name, team.paste]),
  ])("refuses %s", async (_name, paste) => {
    const response = await save(paste);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/^Sample teams cannot be saved/);
  });

  it("refuses 16,001 characters and says why", async () => {
    const response = await save(KANGASKHAN.padEnd(16_001, "\n"));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("This team paste is too long to save. The limit is 16,000 characters. Shorten it and try again.");
  });
});
