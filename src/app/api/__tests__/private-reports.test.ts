/**
 * Who can read a report, and what it still hides, across the routes that write
 * or list reports. Each test names a leak found in the audit of 2026-12-31.
 *
 * Real Postgres (PGlite) with the schema of `ensureTable()`, because most of these
 * rules are SQL.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";

vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@/lib/posthog-server", () => ({ captureServerEvent: vi.fn() }));
vi.mock("@/lib/notifications", () => ({ notifyFollowers: vi.fn(), createNotification: vi.fn() }));
vi.mock("@/lib/sharing/og-image", () => ({ schedulePublishShareOgImage: vi.fn() }));
vi.mock("@/lib/cache", async (original) => ({
  ...(await original<typeof import("@/lib/cache")>()),
  cacheGet: vi.fn(async () => null), cacheSet: vi.fn(), cacheDel: vi.fn(), cacheInvalidatePrefix: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), currentUser: vi.fn(async () => ({ username: "someone" })) }));

import { auth, currentUser } from "@clerk/nextjs/server";
import { cacheDel } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { pgliteSql } from "@/test-utils/pglite-sql";
import { POST as share } from "@/app/api/share/route";
import { POST as restore } from "@/app/api/share/[id]/versions/route";
import { GET as explore } from "@/app/api/explore/route";
import { GET as reactions, POST as react } from "@/app/api/reactions/[shareId]/route";
import { GET as collaborations } from "@/app/api/user/collaborations/route";
import { GET as collections } from "@/app/api/user/collections/route";
import { GET as collection } from "@/app/api/user/collections/[id]/route";
import { GET as exportData } from "@/app/api/user/export/route";
import { GET as saved } from "@/app/api/user/saved/route";

const db = new PGlite();
const PASTE = "Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 252 Atk / 4 Def / 252 Spe\nJolly Nature\n- Earthquake";
const TAGS = { regulation: "Reg M-D" };
const as = (userId: string | null) => vi.mocked(auth).mockResolvedValue({ userId } as never);
const post = (body: unknown) => new Request("https://x.test/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const get = (query = "") => new Request(`https://x.test/api${query}`);
const state = (more: Record<string, unknown> = {}) => ({ paste: PASTE, creatorName: "Trainer", matchupPlans: [], tags: TAGS, ...more });

async function add(id: string, { data = {}, visibility = "private" }: { data?: Record<string, unknown>; visibility?: "private" | "link" | "public" } = {}) {
  const full = state(data);
  await db.query(
    `INSERT INTO shares (id, edit_token, owner_id, data, version, is_public, is_unlisted, search_vector)
     VALUES ($1, $2, 'owner', $3, 1, $4, $5, to_tsvector('english', $6))`,
    [id, `token-${id}`, JSON.stringify(full), visibility === "public", visibility === "link", `Trainer ${full.paste}`],
  );
}
const row = async (id: string) =>
  (await db.query<{ data: Record<string, unknown>; is_public: boolean; is_unlisted: boolean }>("SELECT data, is_public, is_unlisted FROM shares WHERE id = $1", [id])).rows[0];
/** Another tab writes after the route read the report, and before the route saves it. */
const meanwhile = (sql: string) =>
  vi.mocked(currentUser).mockImplementationOnce(async () => { await db.exec(sql); return { username: "someone" } as never; });
const collaborator = (shareId: string, userId: string, status: string) =>
  db.query("INSERT INTO collaborators (share_id, user_id, user_name, added_by, status) VALUES ($1, $2, $2, 'owner', $3)", [shareId, userId, status]);

beforeAll(async () => {
  const sql = pgliteSql(db) as never;
  vi.mocked(getDb).mockReturnValue(sql);
  const { ensureTable } = await vi.importActual<typeof import("@/lib/db")>("@/lib/db");
  await ensureTable(sql);
}, 120_000);
afterAll(async () => { await db.close(); });
beforeEach(async () => {
  await db.exec("TRUNCATE shares, collaborators, share_versions, saved_reports, collections, collection_items, reactions CASCADE");
  vi.mocked(cacheDel).mockClear();
  as("owner");
});

describe("sharing a team that the account already has", () => {
  const send = async (body: Record<string, unknown>) => (await share(post(body))).json();

  it("never opens the private report, and says that it is private", async () => {
    await add("private1");
    const answer = await send({ state: state(), isPublic: false, isUnlisted: true });
    expect(answer).toMatchObject({ id: "private1", isPublic: false, isUnlisted: false });
    expect(await row("private1")).toMatchObject({ is_public: false, is_unlisted: false });
  });

  it("does not put a link-only or private version into the public report", async () => {
    await add("public01", { visibility: "public" });
    for (const isUnlisted of [true, false]) {
      const answer = await send({ state: state({ teamSummary: "not for Explore" }), isPublic: false, isUnlisted });
      expect(answer.id).not.toBe("public01");
      expect(answer).toMatchObject({ isPublic: false, isUnlisted });
    }
    expect((await row("public01")).data.teamSummary).toBeUndefined();
    expect((await row("public01")).is_public).toBe(true);
  });

  it("takes a share that names no visibility as private, so it is not the public report", async () => {
    await add("public01", { visibility: "public" });
    const answer = await send({ state: state({ teamSummary: "not for Explore" }) });
    expect(answer).toMatchObject({ isPublic: false, isUnlisted: false });
    expect(answer.id).not.toBe("public01");
  });

  it("makes a new report when the existing one changes during the save", async () => {
    for (const change of ["is_public = TRUE", "version = 2, data = data || '{\"teamSummary\":\"newer\"}'"]) {
      await db.exec("TRUNCATE shares CASCADE; TRUNCATE share_versions");
      await add("busy0001", { visibility: "link" });
      meanwhile(`UPDATE shares SET ${change} WHERE id = 'busy0001'`);
      const answer = await send({ state: state({ teamSummary: "mine" }), isPublic: false, isUnlisted: true });
      expect(answer.id).not.toBe("busy0001");
      expect((await row("busy0001")).data.teamSummary).not.toBe("mine");
      expect((await row(answer.id)).data.teamSummary).toBe("mine");
    }
  });

  it("does not show the fields that the existing report hides", async () => {
    await add("hidden01", { visibility: "link", data: { privateFields: ["evs", "item"] } });
    const hidesMore = await send({ state: state({ privateFields: ["item", "evs", "nature"] }), isPublic: false, isUnlisted: true });
    expect(hidesMore.id).toBe("hidden01");
    const hidesLess = await send({ state: state({ privateFields: ["evs"] }), isPublic: false, isUnlisted: true });
    expect(hidesLess.id).not.toBe("hidden01");
    expect((await row("hidden01")).data.privateFields).toEqual(["item", "evs", "nature"]);
  });
});

it("an edit does not undo a visibility change from the dashboard during the save", async () => {
  await add("raced001", { visibility: "public" });
  meanwhile("UPDATE shares SET is_public = FALSE WHERE id = 'raced001'");
  const response = await share(post({ state: state({ teamSummary: "edited" }), existingId: "raced001", editToken: "token-raced001" }));
  expect(await response.json()).toMatchObject({ id: "raced001", isPublic: false, isUnlisted: false });
  expect(await row("raced001")).toMatchObject({ is_public: false, data: { teamSummary: "edited" } });
});

it("a collaborator who sends back the old visibility does not undo that change either", async () => {
  await add("raced002", { visibility: "public" });
  await collaborator("raced002", "friend", "accepted");
  as("friend");
  meanwhile("UPDATE shares SET is_public = FALSE WHERE id = 'raced002'");
  const response = await share(post({ state: state({ teamSummary: "edited" }), existingId: "raced002", editToken: "token-raced002", isPublic: true, isUnlisted: false }));
  expect(response.status).toBe(200);
  expect(await row("raced002")).toMatchObject({ is_public: false, data: { teamSummary: "edited" } });
});

it("a collaborator's save keeps the owner's hidden fields and comment setting", async () => {
  await add("shared01", { visibility: "link", data: { privateFields: ["item"], allowComments: false } });
  await collaborator("shared01", "friend", "accepted");
  as("friend");
  const response = await share(post({ state: state({ privateFields: [], allowComments: true, teamSummary: "Lead Garchomp" }), existingId: "shared01", editToken: "token-shared01" }));
  expect(response.status).toBe(200);
  expect((await row("shared01")).data).toMatchObject({ privateFields: ["item"], allowComments: false, teamSummary: "Lead Garchomp" });
});

it("restoring an old version keeps the fields hidden and clears the cached report", async () => {
  await add("restore1", { visibility: "public", data: { privateFields: ["item"], allowComments: false } });
  await db.query("INSERT INTO share_versions (share_id, version, data) VALUES ('restore1', 9, $1)", [JSON.stringify(state({ allowComments: true, teamSummary: "older" }))]);
  const response = await restore(post({ version: 9 }) as never, { params: Promise.resolve({ id: "restore1" }) });
  expect(response.status).toBe(200);
  expect((await row("restore1")).data).toMatchObject({ teamSummary: "older", privateFields: ["item"], allowComments: false });
  expect(cacheDel).toHaveBeenCalledWith(expect.stringContaining("restore1"));
});

it("a restore stops when the owner hides a field meanwhile", async () => {
  await add("restore2", { visibility: "public" });
  await db.query("INSERT INTO share_versions (share_id, version, data) VALUES ('restore2', 9, $1)", [JSON.stringify(state({ teamSummary: "older" }))]);
  meanwhile(`UPDATE shares SET version = 2, data = data || '{"privateFields":["item"]}' WHERE id = 'restore2'`);
  const response = await restore(post({ version: 9 }) as never, { params: Promise.resolve({ id: "restore2" }) });
  expect(response.status).toBe(409);
  expect((await row("restore2")).data).toMatchObject({ privateFields: ["item"] });
  expect((await row("restore2")).data.teamSummary).toBeUndefined();
});

describe("a report that was public when somebody saved it", () => {
  const savedIds = async () => ((await (await saved(get())).json()).reports as Array<{ id: string }>).map((r) => r.id);
  const collectedIds = async () =>
    [
      JSON.stringify(await (await collection(get(), { params: Promise.resolve({ id: "col1" }) })).json()).includes("savedrep"),
      (await (await collections(get())).json()).collections[0].itemCount,
    ];

  it("leaves the saved list and collections when it becomes private, but not for its collaborators", async () => {
    await add("savedrep", { visibility: "public" });
    await db.exec(`INSERT INTO saved_reports (user_id, share_id) VALUES ('reader', 'savedrep');
      INSERT INTO collections (id, user_id, name) VALUES ('col1', 'reader', 'Ideas');
      INSERT INTO collection_items (collection_id, share_id) VALUES ('col1', 'savedrep');`);
    as("reader");
    expect([await savedIds(), await collectedIds()]).toEqual([["savedrep"], [true, 1]]);

    await db.exec("UPDATE shares SET is_public = FALSE");
    expect([await savedIds(), await collectedIds()]).toEqual([[], [false, 0]]);

    await collaborator("savedrep", "reader", "pending");
    expect(await savedIds()).toEqual([]);
    await db.exec("UPDATE collaborators SET status = 'accepted'");
    expect([await savedIds(), await collectedIds()]).toEqual([["savedrep"], [true, 1]]);
  });

  it("gives and takes no reactions while it is private", async () => {
    await add("savedrep", { visibility: "public" });
    await db.exec("INSERT INTO reactions (share_id, reaction_type, session_id) VALUES ('savedrep', 'heart', 's1')");
    const params = { params: Promise.resolve({ shareId: "savedrep" }) };
    const counts = async () => (await (await reactions(get(), params)).json()).counts;
    expect(await counts()).toEqual({ heart: 1 });
    await db.exec("UPDATE shares SET is_public = FALSE");
    expect(await counts()).toEqual({});
    expect((await react(post({ reactionType: "heart", sessionId: "s2" }), params)).status).toBe(404);
  });
});

it("an invite shows no team until it is accepted", async () => {
  await add("invited1", { data: { teamSummary: "secret plan", tournamentName: "Worlds" } });
  await collaborator("invited1", "friend", "pending");
  as("friend");
  const list = async () => (await (await collaborations(get())).json()).reports[0];
  const pending = await list();
  expect(pending).toMatchObject({ id: "invited1", tournamentName: "Worlds", species: [], collabStatus: "pending" });
  expect(JSON.stringify(pending)).not.toMatch(/Garchomp|secret plan|Reg M-D/);
  await db.exec("UPDATE collaborators SET status = 'accepted'");
  expect(await list()).toMatchObject({ species: ["Garchomp"], teamSummary: "secret plan" });
});

it("a data export leaves out versions of reports that the account can no longer open", async () => {
  await add("export01", { data: { teamSummary: "team secret" } });
  await db.query("INSERT INTO share_versions (share_id, version, data, editor_id) VALUES ('export01', 1, $1, 'friend')", [JSON.stringify(state({ teamSummary: "team secret" }))]);
  await collaborator("export01", "friend", "accepted");
  as("friend");
  expect(await (await exportData(get() as never)).text()).toContain("team secret");
  await db.exec("DELETE FROM collaborators");
  expect(await (await exportData(get() as never)).text()).not.toContain("team secret");
});

describe("Explore search on a report with hidden fields", () => {
  const ids = async (query: string) => ((await (await explore(get(`?sort=newest&${query}`))).json()).reports as Array<{ id: string }>).map((r) => r.id).sort();

  beforeEach(async () => {
    await add("open0001", { visibility: "public" });
    await add("hides001", { visibility: "public", data: { privateFields: ["item", "nature", "evs"], teamSummary: "Sand offense", tournamentName: "Worlds" } });
  });

  it.each(["q=Life+Orb", "q=Jolly", "q=252", "q=li", "q=Orb&searchType=pokemon", "species=Life+Orb", "species=252+Atk", "species=Natu", "q=Garchomp+Jolly"])(
    "never says what is hidden: %s", async (query) => {
      expect(await ids(query)).not.toContain("hides001");
    });

  it("never says it by leaving the report out either", async () => {
    expect(await ids("excludeSpecies=Life+Orb")).toEqual(["hides001"]);
    expect(await ids("excludeSpecies=Garchomp")).toEqual([]);
  });

  it("still finds it by everything that viewers can see", async () => {
    for (const query of ["q=garch", "q=ga", "q=Garchomp&searchType=pokemon", "species=Garchomp", "q=Trainer", "q=Trainer+garchomp"]) {
      expect([query, await ids(query)]).toEqual([query, ["hides001", "open0001"]]);
    }
    for (const query of ["q=sand", "q=worlds", "q=worlds&searchType=tournament"]) expect([query, await ids(query)]).toEqual([query, ["hides001"]]);
    expect(await ids("q=Life+Orb")).toEqual(["open0001"]);
  });
});
