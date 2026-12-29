import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";

vi.mock("@/lib/db", async (orig) => ({ ...(await orig<typeof import("@/lib/db")>()), getDb: vi.fn() }));
vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), currentUser: vi.fn(async () => null) }));
vi.mock("@/lib/notifications", () => ({ notifyFollowers: vi.fn() }));
vi.mock("@/lib/cache", () => ({ cacheDel: vi.fn(), cacheInvalidatePrefix: vi.fn(), CacheKeys: { share: (id: string) => id } }));
vi.mock("@/lib/posthog-server", () => ({ captureServerEvent: vi.fn() }));
vi.mock("@/lib/sharing/og-image", () => ({ schedulePublishShareOgImage: vi.fn() }));

import { auth } from "@clerk/nextjs/server";
import { ensureTable, getDb } from "@/lib/db";
import { POST as share } from "@/app/api/share/route";
import { POST as saveDraft } from "@/app/api/user/drafts/route";

/**
 * Regressions (critic pass 4, review 3): Postgres counts an emoji as one
 * character, the paste limit counts two. An original between the two counts
 * looked short enough to overwrite. Real Postgres, because a fake one counts as
 * its author does.
 */
const db = new PGlite();
type Fragment = { strings: TemplateStringsArray; values: unknown[] };
const compile = ({ strings, values }: Fragment, params: unknown[]): string =>
  strings.reduce((sql, text, i) => {
    const value = values[i - 1];
    if (value && typeof value === "object" && "strings" in value) return sql + compile(value as Fragment, params) + text;
    params.push(value);
    return `${sql}$${params.length}${text}`;
  });
/** Runs a query when it is awaited, like the Neon client, so a fragment can go into another query. */
const sql = (strings: TemplateStringsArray, ...values: unknown[]) => ({
  strings,
  values,
  then(resolve: (rows: unknown[]) => unknown, reject: (error: unknown) => unknown) {
    const params: unknown[] = [];
    return db.query(compile({ strings, values }, params), params).then((result) => result.rows).then(resolve, reject);
  },
});

const EMOJI = "\u{1F600}";
const SHORT = { paste: "Pikachu\n- Protect", creatorName: "Trainer", notes: {}, matchupPlans: [] as object[] };
const LONG_TEAM = { ...SHORT, paste: `Pikachu\n- Protect\n${EMOJI.repeat(8_000)}` };
const LONG_OPPONENT = { ...SHORT, matchupPlans: [{ opponentLabel: "Rain", opponentPaste: `Raichu\n\n${EMOJI.repeat(8_000)}`, gamePlans: [] }] };

const post = (body: unknown) => new Request("https://x.test/api", { method: "POST", body: JSON.stringify(body) }) as never;

/** Each test has its own owner and its own original. */
let count = 0;
let owner: string;
let id: string;
const insert = (data: unknown, isDraft: boolean) =>
  db.query("INSERT INTO shares (id, edit_token, data, version, is_draft, owner_id) VALUES ($1, 'token', $2::jsonb, 2, $3, $4)", [id, JSON.stringify(data), isDraft, owner]);
const stored = async (isDraft: boolean) =>
  (await db.query<{ id: string; data: unknown }>("SELECT id, data FROM shares WHERE owner_id = $1 AND is_draft = $2 ORDER BY created_at", [owner, isDraft])).rows;

beforeAll(async () => { await ensureTable(sql as never); }, 60_000);
beforeEach(() => {
  count += 1;
  owner = `owner-${count}`;
  id = `Legacy${String(count).padStart(2, "0")}`;
  vi.mocked(auth).mockResolvedValue({ userId: owner } as never);
  vi.mocked(getDb).mockReturnValue(sql as never);
});
afterAll(async () => { await db.close(); });

describe.each([
  ["team paste", LONG_TEAM],
  ["opponent paste", LONG_OPPONENT],
])("a draft over the limit by the emoji in its %s", (_name, original) => {
  it("stays as it is when a shorter version is saved, which becomes one new draft", async () => {
    await insert(original, true);
    const save = async () => (await saveDraft(post({ state: SHORT, draftId: id, creationKey: "11111111-1111-4111-8111-111111111111" }))).json();
    const first = await save();
    expect(first.id).not.toBe(id);
    expect((await save()).id).toBe(first.id);
    expect(await stored(true)).toEqual([{ id, data: original }, { id: first.id, data: SHORT }]);
  });

  it("stays when a shorter version is published, as a new report and as one shared before", async () => {
    await insert(original, true);
    for (const updated of [false, true]) {
      const response = await share(post({ state: SHORT, draftId: id }));
      expect(await response.json()).toMatchObject({ updated });
      expect(await stored(true)).toEqual([{ id, data: original }]);
    }
  });
});

describe("a report over the limit by its emoji", () => {
  it.each([
    ["team paste", "with its edit token", LONG_TEAM, true],
    ["opponent paste", "with its edit token", LONG_OPPONENT, true],
    ["opponent paste", "found by its team paste", LONG_OPPONENT, false],
  ])("is kept in the history when its %s is shortened, %s", async (_name, _how, original, withToken) => {
    await insert(original, false);
    // A copy from a moment ago, so only the limit can ask for another one.
    await db.query("INSERT INTO share_versions (share_id, version, data) VALUES ($1, 1, '{}')", [id]);
    const response = await share(post({ state: SHORT, ...(withToken && { existingId: id, editToken: "token" }) }));
    expect(response.status).toBe(200);
    expect(await stored(false)).toEqual([{ id, data: SHORT }]);
    const history = await db.query<{ data: unknown }>("SELECT data FROM share_versions WHERE share_id = $1 ORDER BY version", [id]);
    expect(history.rows.map((row) => row.data)).toEqual([{}, original]);
  });
});

describe.each([
  ["an emoji paste of exactly 16,000", { ...SHORT, paste: `Pikachu\n${EMOJI.repeat(7_996)}` }],
  ["long emoji notes, which have no limit", { ...SHORT, notes: { Pikachu: EMOJI.repeat(20_000) } }],
])("a draft with %s", (_name, draft) => {
  it("is still updated by a save", async () => {
    await insert(draft, true);
    expect(await (await saveDraft(post({ state: SHORT, draftId: id }))).json()).toEqual({ id, updated: true });
    expect(await stored(true)).toEqual([{ id, data: SHORT }]);
  });

  it("is still removed when it is published", async () => {
    await insert(draft, true);
    expect((await share(post({ state: SHORT, draftId: id }))).status).toBe(200);
    expect(await stored(true)).toEqual([]);
  });
});
