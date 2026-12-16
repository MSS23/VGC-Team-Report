import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(async () => ({ userId: null })) }));
vi.mock("@/lib/notifications", () => ({ createNotification: vi.fn() }));
vi.mock("@/lib/posthog-server", () => ({ captureServerEvent: vi.fn() }));

import { getDb } from "@/lib/db";
import { GET, POST } from "../route";

const params = { params: Promise.resolve({ shareId: "abc123XYZ" }) };
const req = (body: string) => new Request("https://x.test/api/reactions/abc123XYZ", { method: "POST", body });

beforeEach(() => vi.mocked(getDb).mockReset());

describe("POST /api/reactions/[shareId]", () => {
  it("returns 400 Invalid JSON body for malformed JSON without touching the DB", async () => {
    const res = await POST(req("{nope"), params);
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: "Invalid JSON body" });
    expect(getDb).not.toHaveBeenCalled();
  });

  it("returns 404 when the share does not exist, without inserting a reaction", async () => {
    const sql = vi.fn(async () => []);
    vi.mocked(getDb).mockReturnValue(sql as never);
    const res = await POST(req(JSON.stringify({ reactionType: "fire", sessionId: "s1" })), params);
    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({ error: "Report not found" });
    expect(sql).toHaveBeenCalledTimes(1);
  });
});

describe("GET /api/reactions/[shareId] — session id is a credential, not a query param", () => {
  // Bug: the viewer's session id — the same value the reaction toggle and the
  // comment DELETE authorize against — was only readable from ?sessionId=, so
  // the credential was written into server logs, proxy logs and browser history.
  const withHeartFor = (expectedSession: string) =>
    vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      if (strings.join("").includes("GROUP BY")) return [{ reaction_type: "heart", count: 3 }];
      return values.includes(expectedSession) ? [{ reaction_type: "heart" }] : [];
    });

  it("accepts the session id from the x-session-id header with nothing in the URL", async () => {
    vi.mocked(getDb).mockReturnValue(withHeartFor("sess-1") as never);
    const res = await GET(
      new Request("https://x.test/api/reactions/abc123XYZ", { headers: { "x-session-id": "sess-1" } }),
      params,
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ counts: { heart: 3 }, userReactions: ["heart"] });
  });

  it("returns no user reactions when no session id is supplied at all", async () => {
    vi.mocked(getDb).mockReturnValue(withHeartFor("sess-1") as never);
    const res = await GET(new Request("https://x.test/api/reactions/abc123XYZ"), params);
    await expect(res.json()).resolves.toEqual({ counts: { heart: 3 }, userReactions: [] });
  });

  it("still honours the legacy ?sessionId= query param", async () => {
    vi.mocked(getDb).mockReturnValue(withHeartFor("sess-1") as never);
    const res = await GET(new Request("https://x.test/api/reactions/abc123XYZ?sessionId=sess-1"), params);
    expect((await res.json()).userReactions).toEqual(["heart"]);
  });
});
