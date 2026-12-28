import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(async () => ({ userId: "user-1" })), currentUser: vi.fn(async () => null) }));
vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@/lib/auth/verify-bearer", () => ({ verifyBearer: () => true }));
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/notifications", () => ({ notifyFollowers: vi.fn() }));
vi.mock("@/lib/cache", () => ({ cacheInvalidatePrefix: vi.fn(async () => undefined), cacheDel: vi.fn(async () => undefined), CacheKeys: { share: (id: string) => id } }));
vi.mock("@/lib/posthog-server", () => ({ captureServerEvent: vi.fn() }));

import { getDb } from "@/lib/db";
import { PASTE_TOO_LONG } from "@/lib/sharing/paste-limit";
import { POST as fork } from "@/app/api/share/[id]/fork/route";
import { POST as restore } from "@/app/api/share/[id]/versions/route";
import { POST as share } from "@/app/api/share/route";
import { POST as draft } from "@/app/api/user/drafts/route";
import { POST as claim } from "@/app/api/quick-share/[id]/claim/route";
import { POST as migrate } from "@/app/api/migrate/route";
import { hashQuickToken } from "@/lib/sharing/quick-share";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Report = Record<string, unknown>;
const TOKEN = "a".repeat(64);
const report = (paste: string, extra: Report = {}): Report => ({ paste, matchupPlans: [], creatorName: "Trainer", ...extra });

/** Pastes sent to `shares` and `share_versions` by the route under test. */
let written: { table: string; paste: string }[];

function useDb({ stored, version, owner = "user-1" }: { stored: Report; version?: Report; owner?: string }) {
  written = [];
  const sql = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = strings.join(" ? ").replace(/\s+/g, " ");
    const table = /INSERT INTO share_versions/.test(query) ? "share_versions" : /INSERT INTO shares|UPDATE shares/.test(query) ? "shares" : null;
    if (table) {
      const json = values.find((value) => typeof value === "string" && value.startsWith("{")) as string;
      written.push({ table, paste: JSON.parse(json).paste });
      return Promise.resolve([{ id: "abcd1234", version: 3, is_public: true, is_unlisted: false }]);
    }
    if (/SELECT data FROM share_versions/.test(query)) return Promise.resolve(version ? [{ data: version }] : []);
    if (/FROM shares/.test(query)) return Promise.resolve([{ data: stored, owner_id: owner, is_public: true, is_unlisted: false, version: 2, current_version: 2 }]);
    return Promise.resolve([]);
  };
  vi.mocked(getDb).mockReturnValue(Object.assign(sql, { transaction: (all: Promise<unknown>[]) => Promise.all(all) }) as never);
}

const post = (body: unknown = {}) => new Request("https://x.test/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) as never;
const params = { params: Promise.resolve({ id: "abcd1234" }) };
const refused = async (response: Response) => {
  expect(written).toEqual([]);
  expect(response.status).toBe(400);
  expect((await response.json()).error).toBe(PASTE_TOO_LONG);
};

beforeEach(() => vi.clearAllMocks());

/** Regressions (critic pass 3, review 1): only share and draft saves checked the length. */
describe("no route stores a paste over 16,000 characters", () => {
  const GROWS = "Pikachu\nEVs: 4 HP\n252 Atk\n- Protect\nAbility: ".padEnd(16_000, "x");

  it("fork: refuses a paste that hiding fields made too long", async () => {
    useDb({ stored: report(GROWS, { privateFields: ["nature"] }), owner: "someone-else" });
    await refused(await fork(post(), params));
  });

  it("fork: refuses an older report over the limit, and copies one at the limit", async () => {
    useDb({ stored: report("x".repeat(16_001)), owner: "someone-else" });
    await refused(await fork(post(), params));
    useDb({ stored: report("x".repeat(16_000)), owner: "someone-else" });
    expect((await fork(post(), params)).status).toBe(200);
    expect(written).toEqual([{ table: "shares", paste: "x".repeat(16_000) }]);
  });

  it("restore: refuses an older version over the limit, and restores one at the limit", async () => {
    useDb({ stored: report("Pikachu"), version: report("x".repeat(16_001)) });
    await refused(await restore(post({ version: 1 }), params));
    useDb({ stored: report("Pikachu"), version: report("x".repeat(16_000)) });
    expect((await restore(post({ version: 1 }), params)).status).toBe(200);
    expect(written.map((w) => [w.table, w.paste.length])).toEqual([["share_versions", 7], ["shares", 16_000]]);
  });

  it("restore: refuses when the current paste is too long to keep in the history", async () => {
    useDb({ stored: report("x".repeat(16_001)), version: report("Pikachu") });
    await refused(await restore(post({ version: 1 }), params));
  });

  it("save: an older report over the limit can be shortened, without a copy of the long paste", async () => {
    useDb({ stored: report("x".repeat(16_001)) });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await share(post({ state: report("Pikachu\n- Protect"), existingId: "abcd1234", editToken: TOKEN }));
    expect(response.status).toBe(200);
    expect(written).toEqual([{ table: "shares", paste: "Pikachu\n- Protect" }]);
  });

  // Regressions (critic pass 3, review 2): only the main paste was checked.
  describe("the opponent paste of a matchup", () => {
    const opponent = (length: number) => report("Pikachu", {
      notes: {},
      matchupPlans: [
        { opponentLabel: "Rain", opponentPaste: "Raichu" },
        { opponentLabel: "Sun", opponentPaste: "Raichu\n- Protect\nAbility: ".padEnd(length, "x") },
      ],
    });
    const routes: [string, (data: Report) => Promise<Response>][] = [
      ["draft create", (data) => { useDb({ stored: {} }); return draft(post({ state: data })); }],
      ["draft update", (data) => { useDb({ stored: {} }); return draft(post({ state: data, draftId: "abcd1234" })); }],
      ["share create", (data) => { useDb({ stored: {} }); return share(post({ state: data })); }],
      ["share update", (data) => { useDb({ stored: report("Raichu") }); return share(post({ state: data, existingId: "abcd1234", editToken: TOKEN })); }],
      ["fork", (data) => { useDb({ stored: data, owner: "someone-else" }); return fork(post(), params); }],
      ["restore of it", (data) => { useDb({ stored: report("Pikachu"), version: data }); return restore(post({ version: 1 }), params); }],
      ["restore over it", (data) => { useDb({ stored: data, version: report("Pikachu") }); return restore(post({ version: 1 }), params); }],
    ];
    it.each(routes)("%s: is refused over the limit, with the matchup named, and stored at the limit", async (_name, run) => {
      for (const length of [16_001, 100_000]) {
        const response = await run(opponent(length));
        expect(written).toEqual([]);
        expect(response.status).toBe(400);
        expect((await response.json()).error).toBe(
          "The opponent paste of matchup 2 (Sun) is too long to save. The limit is 16,000 characters. Shorten it and try again.",
        );
      }
      expect((await run(opponent(16_000))).status).toBe(200);
      expect(written.length).toBeGreaterThan(0);
    });

    it("an older report can be shortened, without a copy of the long opponent paste", async () => {
      useDb({ stored: opponent(16_001) });
      const response = await share(post({ state: opponent(100), existingId: "abcd1234", editToken: TOKEN }));
      expect(response.status).toBe(200);
      expect(written.map((w) => w.table)).toEqual(["shares"]);
    });
  });

  it("claim: refuses a guest link over the limit", async () => {
    written = [];
    const sql = vi.fn(async (strings: TemplateStringsArray) => {
      if (/INSERT INTO shares/.test(strings.join("?"))) written.push({ table: "shares", paste: "" });
      return [{ paste: "x".repeat(16_001), owner_hash: hashQuickToken(TOKEN), expires_at: new Date(Date.now() + 60_000) }];
    });
    vi.mocked(getDb).mockReturnValue(sql as never);
    const request = new Request("https://x.test/api", { method: "POST", headers: { cookie: `vgc-quick-owner=${TOKEN}` } });
    await refused(await claim(request, { params: Promise.resolve({ id: "a".repeat(32) }) }));
  });

  it("migrate: leaves an older report over the limit as it is, and updates the others", async () => {
    const updates: string[] = [];
    let page = 0;
    vi.mocked(getDb).mockReturnValue((async (strings: TemplateStringsArray, ...values: unknown[]) => {
      if (/SELECT id, data/.test(strings.join("?"))) {
        return page++ ? [] : [{ id: "long", data: { paste: "x".repeat(16_001) } }, { id: "short", data: { paste: "Pikachu" } }];
      }
      updates.push(values.at(-1) as string);
      return [];
    }) as never);
    const response = await migrate(post());
    expect(updates).toEqual(["short"]);
    expect((await response.json()).stats).toMatchObject({ total: 2, migrated: 1, errors: 0 });
  });

  it("every SQL statement that stores a report gets its JSON from reportJson", () => {
    const api = join(process.cwd(), "src/app/api");
    const files = (readdirSync(api, { recursive: true }) as string[]).filter((file) => file.endsWith("route.ts"));
    const writes = files.flatMap((file) =>
      [...readFileSync(join(api, file), "utf8").matchAll(/sql`([^`]*)`/g)]
        .map((match) => match[1])
        .filter((query) => /INSERT INTO (shares|share_versions)\b|UPDATE shares\s+SET data\b/.test(query))
        .map((query) => [file, /\$\{(\w+(?:\.\w+)?|JSON\.stringify[^}]*)\}::jsonb/.exec(query)?.[1]]),
    );
    expect(writes.length).toBeGreaterThanOrEqual(12);
    expect(writes.filter(([, value]) => !value || !/^(\w+\.)?json$/.test(value))).toEqual([]);
  });
});
