import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn() }));

import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/lib/db";
import { DELETE, POST } from "../route";
import { CHAMPIONS_SAMPLE_TEAMS } from "@/data/champions-sample-teams";
import { RETIRED_SAMPLE_PASTES } from "@/data/retired-sample-pastes";

const [SAMPLE_PASTE] = RETIRED_SAMPLE_PASTES;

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
    vi.mocked(getDb).mockReturnValue(vi.fn(async (strings: TemplateStringsArray) =>
      /INSERT INTO shares/.test(strings.join("?")) ? [{ id: "abcd1234", updated: false }] : []) as never);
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

describe("POST /api/user/drafts: one draft for one team", () => {
  type Row = { data: string; owner: string; isDraft: boolean };
  let rows: Map<string, Row>;
  const KEY = "11111111-1111-4111-8111-111111111111";
  const pasteOf = (id: string) => JSON.parse(rows.get(id)!.data).paste;
  const save = async (body: Record<string, unknown>, paste = "Raichu\n- Protect") => {
    const response = await POST(req(JSON.stringify({ ...body, state: { paste, notes: {}, matchupPlans: [] } })));
    return { status: response.status, ...(await response.json()) };
  };

  /** The shares table, with the rules that the three queries of the route rely on. */
  beforeEach(() => {
    rows = new Map();
    vi.mocked(getDb).mockReturnValue((async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const query = strings.join("?");
      if (/^\s*SELECT data/.test(query)) {
        const [id, owner] = values as [string, string];
        const row = rows.get(id);
        return row?.owner === owner && row.isDraft ? [{ data: JSON.parse(row.data) }] : [];
      }
      if (/^\s*UPDATE shares/.test(query)) {
        const [data, id, owner] = values as [string, string, string];
        const row = rows.get(id);
        if (row?.owner !== owner || !row.isDraft) return [];
        row.data = data;
        return [{ id }];
      }
      const [id, , data, owner] = values as [string, string, string, string];
      const row = rows.get(id);
      if (row && (row.owner !== owner || !row.isDraft)) return [];
      rows.set(id, { data, owner, isDraft: true });
      return [{ id, updated: row !== undefined }];
    }) as never);
  });

  // Regression (critic pass 4): the app sends draftId: null until a draft exists, and the schema refused it with "Invalid body".
  it("creates one draft for a null id, and updates that draft by the returned id", async () => {
    const { id, ...first } = await save({ draftId: null });
    expect(first).toEqual({ status: 200, updated: false });
    expect(await save({ draftId: id }, "Raichu\n- Fake Out")).toEqual({ status: 200, id, updated: true });
    expect([...rows.keys()]).toEqual([id]);
    expect(pasteOf(id)).toContain("Fake Out");
  });

  // Regression (critic pass 4, review 2): a page that closed before the first answer made a second draft.
  it("creates one draft for one creation key, however often it is sent", async () => {
    const { id } = await save({ draftId: null, creationKey: KEY });
    expect(await save({ draftId: null, creationKey: KEY }, "Raichu\n- Fake Out")).toEqual({ status: 200, id, updated: true });
    expect(await save({ draftId: "deleted1", creationKey: KEY })).toMatchObject({ id });
    expect([...rows.keys()]).toEqual([id]);
  });

  it("creates one draft when both requests arrive at the same time", async () => {
    const [a, b] = await Promise.all([save({ creationKey: KEY }), save({ creationKey: KEY })]);
    expect(a.id).toBe(b.id);
    expect(rows.size).toBe(1);
  });

  it("creates another draft for another key, another owner and an older client without a key", async () => {
    const ids = [(await save({ creationKey: KEY })).id, (await save({ creationKey: KEY.replace("1", "2") })).id, (await save({})).id, (await save({ draftId: null })).id];
    vi.mocked(auth).mockResolvedValue({ userId: "user_2" } as never);
    ids.push((await save({ creationKey: KEY })).id);
    expect(new Set(ids).size).toBe(5);
    expect(ids.every((id) => /^[A-Za-z0-9]{8}$/.test(id))).toBe(true);
  });

  it("never writes into a report that is no longer an open draft of this owner", async () => {
    const { id } = await save({ creationKey: KEY });
    rows.get(id)!.isDraft = false;
    const next = await save({ creationKey: KEY }, "Raichu\n- Fake Out");
    expect(next.id).not.toBe(id);
    expect(pasteOf(id)).toContain("Protect");
  });

  // Same loss as in the share route: a draft has no history page, so the original stays as its own draft.
  it.each([
    ["team paste", { paste: "Raichu\n".padEnd(16_001, "x") }],
    ["opponent paste", { paste: "Raichu", matchupPlans: [{ opponentPaste: "x".repeat(16_001) }] }],
  ])("keeps a draft with a longer %s, and saves the shorter one as one new draft", async (_name, state) => {
    const original = JSON.stringify(state);
    rows.set("longone1", { data: original, owner: "user_1", isDraft: true });
    const { id } = await save({ draftId: "longone1", creationKey: KEY });
    expect(await save({ draftId: "longone1", creationKey: KEY })).toMatchObject({ id });
    expect(id).not.toBe("longone1");
    expect(rows.get("longone1")!.data).toBe(original);
    expect(rows.size).toBe(2);
  });

  it("still updates a long draft whose pastes are within the limit", async () => {
    rows.set("notes123", { data: JSON.stringify({ paste: "Raichu", notes: { a: "x".repeat(20_000) } }), owner: "user_1", isDraft: true });
    expect(await save({ draftId: "notes123" })).toEqual({ status: 200, id: "notes123", updated: true });
  });

  it.each([{ draftId: 5 }, { creationKey: 5 }, { creationKey: "not-a-uuid" }])("refuses %j", async (body) => {
    expect((await save(body)).status).toBe(400);
    expect(rows.size).toBe(0);
  });
});
