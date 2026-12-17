import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(async () => ({ userId: null })), clerkClient: vi.fn() }));
vi.mock("@/lib/notifications", () => ({ createNotification: vi.fn() }));
vi.mock("@/lib/email", () => ({ sendCommentNotificationEmail: vi.fn() }));
vi.mock("@/lib/posthog-server", () => ({ captureServerEvent: vi.fn() }));

import { getDb } from "@/lib/db";
import { GET, POST } from "../route";

const params = { params: Promise.resolve({ shareId: "abc123XYZ" }) };
const req = (body: string) => new Request("https://x.test/api/comments/abc123XYZ", { method: "POST", body });

beforeEach(() => vi.mocked(getDb).mockReset());

describe("POST /api/comments/[shareId]", () => {
  it("returns 400 Invalid JSON body for malformed JSON without touching the DB", async () => {
    const res = await POST(req("{nope"), params);
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: "Invalid JSON body" });
    expect(getDb).not.toHaveBeenCalled();
  });

  it("returns 404 and inserts nothing when the share is not public", async () => {
    const sql = vi.fn(async () => []);
    vi.mocked(getDb).mockReturnValue(sql as never);
    const res = await POST(req(JSON.stringify({ body: "gg", sessionId: "s1" })), params);
    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({ error: "Report not found or not public" });
    expect(sql).toHaveBeenCalledTimes(1);
  });
});

describe("GET /api/comments/[shareId] — session id is a credential, not a query param", () => {
  // Bug: the caller's session id — the exact value the DELETE handler
  // authorizes against — was only readable from ?sessionId=, so the credential
  // was written into server logs, proxy logs and browser history.
  const oneComment = () =>
    vi.fn(async (strings: TemplateStringsArray) =>
      strings.join("").includes("FROM shares")
        ? [{ ok: 1 }]
        : [{ id: 7, display_name: "Ash", body: "gg", session_id: "sess-1", created_at: new Date(0) }],
    );

  it("accepts the session id from the x-session-id header with nothing in the URL", async () => {
    vi.mocked(getDb).mockReturnValue(oneComment() as never);
    const res = await GET(
      new Request("https://x.test/api/comments/abc123XYZ", { headers: { "x-session-id": "sess-1" } }),
      params,
    );
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.comments[0].isOwn).toBe(true);
    // The raw session_id is still never echoed back to the caller.
    expect(JSON.stringify(json)).not.toContain("sess-1");
  });

  it("does not mark a comment as own when no session id is supplied at all", async () => {
    vi.mocked(getDb).mockReturnValue(oneComment() as never);
    const res = await GET(new Request("https://x.test/api/comments/abc123XYZ"), params);
    expect((await res.json()).comments[0].isOwn).toBe(false);
  });

  it("still honours the legacy ?sessionId= query param (CommentSection.tsx not yet migrated)", async () => {
    vi.mocked(getDb).mockReturnValue(oneComment() as never);
    const res = await GET(new Request("https://x.test/api/comments/abc123XYZ?sessionId=sess-1"), params);
    expect((await res.json()).comments[0].isOwn).toBe(true);
  });
});
