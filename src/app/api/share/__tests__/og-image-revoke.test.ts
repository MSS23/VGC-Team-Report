/**
 * VGC-391 regression: the POST /api/share dedup-update branch (the "re-share
 * the same paste" path) never revoked or published the og:image card.
 *
 * Re-saving an already-shared paste with `isPublic: false` wrote
 * `is_public = FALSE` to the row but left the public Blob card live — the same
 * privacy leak as VGC-356 item 1, reached through a second route — and a
 * private -> public re-share never got a card rendered at all.
 *
 * These tests drive the real handler through to `@vercel/blob`: `next/server`'s
 * `after` runs inline so the scheduled `publishShareOgImage` executes, which
 * means a missing `schedulePublishShareOgImage` call in the dedup branch shows
 * up here as a missing `del`/`put`.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  afterTasks: [] as Promise<unknown>[],
  put: vi.fn(async () => ({ url: "https://blob.test/og/dup12345.png" })),
  del: vi.fn(async () => undefined),
  cacheGet: vi.fn(async () => null as unknown),
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (fn: () => unknown) => {
    hoisted.afterTasks.push(Promise.resolve().then(fn));
  },
}));
vi.mock("@vercel/blob", () => ({ put: hoisted.put, del: hoisted.del }));
vi.mock("@/lib/sharing/team-graphic-image", () => ({
  WIDE_GRAPHIC_SIZE: { width: 1200, height: 630 },
  renderTeamGraphic: vi.fn(async () => {
    // The header of a 1200x630 PNG: anything else is refused before upload.
    const png = Buffer.alloc(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    png.writeUInt32BE(1200, 16);
    png.writeUInt32BE(630, 20);
    return new Response(png);
  }),
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), currentUser: vi.fn(async () => null) }));
vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/lib/notifications", () => ({ notifyFollowers: vi.fn() }));
vi.mock("@/lib/utils/diff-state", () => ({ detectChangedSections: vi.fn(() => []) }));
vi.mock("@/lib/cache", () => ({
  cacheGet: hoisted.cacheGet,
  cacheSet: vi.fn(async () => undefined),
  cacheDel: vi.fn(async () => undefined),
  cacheSetIfAbsent: vi.fn(async () => true),
  cacheInvalidatePrefix: vi.fn(async () => undefined),
  CacheKeys: { share: (id: string) => `share:${id}` },
}));
vi.mock("@/lib/posthog-server", () => ({ captureServerEvent: vi.fn() }));

import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/lib/db";
import { POST } from "@/app/api/share/route";

const OWNER = "owner-1";
const DUP_ID = "dup12345";
const PASTE = "Pikachu @ Light Ball\nAbility: Static\n- Protect";

const STATE = { paste: PASTE, creatorName: "Trainer", matchupPlans: [], tags: { regulation: "Reg M-C" } };

/** A re-share body: no existingId/editToken, so the handler takes the dedup path. */
function request(isPublic: boolean) {
  return new Request("https://x.test/api/share", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      state: STATE,
      isPublic,
    }),
  });
}

/** Neon-shaped mock whose dedup SELECT finds an existing share in `stored` state. */
function makeSql(stored: { is_public: boolean; is_unlisted: boolean }) {
  return (strings: TemplateStringsArray) => {
    const query = strings.join(" ? ");
    if (/FROM shares\s+WHERE owner_id/.test(query)) {
      return Promise.resolve([
        { id: DUP_ID, edit_token: "t".repeat(64), version: 3, ...stored },
      ]);
    }
    if (/UPDATE shares/.test(query)) return Promise.resolve([{ version: 4 }]);
    // The check after the upload: the report is still public, with the data that was drawn.
    if (/SELECT data FROM shares/.test(query)) return Promise.resolve([{ data: STATE }]);
    return Promise.resolve([]);
  };
}

/** Let the scheduled `after` work (the og:image render/revoke) settle. */
async function flushAfter() {
  await Promise.all(hoisted.afterTasks);
  hoisted.afterTasks.length = 0;
}

beforeEach(() => {
  vi.clearAllMocks();
  hoisted.afterTasks.length = 0;
  hoisted.cacheGet.mockResolvedValue(null);
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_test_token");
  vi.mocked(auth).mockResolvedValue({ userId: OWNER } as never);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/share dedup re-share — og:image card (VGC-391)", () => {
  it("removes a card that a private report still has, and keeps the report private", async () => {
    hoisted.cacheGet.mockResolvedValue({ url: "https://blob.test/og/dup12345.png?v=abc", fp: "abc" });
    vi.mocked(getDb).mockReturnValue(makeSql({ is_public: false, is_unlisted: false }) as never);

    // A public share of the same paste: the stored visibility decides, not the request.
    const response = await POST(request(true));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ id: DUP_ID, isPublic: false });

    await flushAfter();
    // The Blob is the only thing a stranger can still fetch, so it must go.
    expect(hoisted.del).toHaveBeenCalledWith("https://blob.test/og/dup12345.png");
    expect(hoisted.put).not.toHaveBeenCalled();
  });

  it("publishes a card when a public report is shared again", async () => {
    vi.mocked(getDb).mockReturnValue(makeSql({ is_public: true, is_unlisted: false }) as never);

    const response = await POST(request(true));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ id: DUP_ID, isPublic: true });

    await flushAfter();
    expect(hoisted.put).toHaveBeenCalledWith(
      `og/${DUP_ID}.png`,
      expect.anything(),
      expect.objectContaining({ access: "public", contentType: "image/png" }),
    );
    expect(hoisted.del).not.toHaveBeenCalled();
  });
});
