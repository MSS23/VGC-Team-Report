import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const store = new Map<string, unknown>();
vi.mock("@/lib/cache", () => ({
  cacheGet: vi.fn(async (k: string) => store.get(k) ?? null),
  cacheSet: vi.fn(async (k: string, v: unknown) => { store.set(k, v); }),
  cacheDel: vi.fn(async (k: string) => { store.delete(k); }),
  cacheSetIfAbsent: vi.fn(async () => true),
}));
/** The header of a PNG that says it is `width` x `height`. */
const { pngHeader } = vi.hoisted(() => ({
  pngHeader: (width: number, height: number) => {
    const bytes = Buffer.alloc(24);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    bytes.writeUInt32BE(width, 16);
    bytes.writeUInt32BE(height, 20);
    return bytes;
  },
}));
vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (path: string) => ({ url: `https://blob.example/${path}` })),
  del: vi.fn(async () => {}),
}));
vi.mock("@/lib/sharing/team-graphic-image", async (orig) => ({
  ...(await orig<typeof import("@/lib/sharing/team-graphic-image")>()),
  renderTeamGraphic: vi.fn(async () => new Response(pngHeader(1200, 630))),
}));
vi.mock("next/server", () => ({ after: vi.fn() }));
/** The report as the database has it when the render is done. Null: private or deleted. */
const stored = vi.hoisted(() => ({ data: null as Record<string, unknown> | null }));
vi.mock("@/lib/db", () => ({ getDb: () => async () => (stored.data ? [{ data: stored.data }] : []) }));

import { put, del } from "@vercel/blob";
import { after } from "next/server";
import { renderTeamGraphic } from "@/lib/sharing/team-graphic-image";
import {
  publishShareOgImage,
  removeShareOgImage,
  removeShareOgImages,
  getShareOgCard,
  ogCardFingerprint,
  schedulePublishShareOgImage,
} from "@/lib/sharing/og-image";

const data = { paste: "Garchomp @ Life Orb\n", creatorName: "Ash" };
const PUBLIC = { isPublic: true, isUnlisted: false };

beforeEach(() => {
  store.clear();
  vi.clearAllMocks();
  process.env.BLOB_READ_WRITE_TOKEN = "test-token";
  stored.data = data;
});
afterEach(() => {
  delete process.env.BLOB_READ_WRITE_TOKEN;
});

describe("og image pre-render", () => {
  it("renders once, stores the Blob URL with a cache-busting version, and skips unchanged cards", async () => {
    await publishShareOgImage("abc", data, PUBLIC);
    expect(put).toHaveBeenCalledTimes(1);
    expect(vi.mocked(put).mock.calls[0][0]).toBe("og/abc.png");
    const card = await getShareOgCard("abc");
    expect(card?.url).toBe(`https://blob.example/og/abc.png?v=${ogCardFingerprint(data)}`);

    // An autosave that doesn't change what the card shows does no work.
    await publishShareOgImage("abc", { ...data, notes: { x: 1 } }, PUBLIC);
    expect(put).toHaveBeenCalledTimes(1);

    // A change the card shows re-renders it.
    stored.data = { ...data, placement: "1st" };
    await publishShareOgImage("abc", { ...data, placement: "1st" }, PUBLIC);
    expect(put).toHaveBeenCalledTimes(2);
  });

  // Regression: the render takes seconds. A card that landed after "make private" had
  // removed the old one stayed on its public address.
  it.each([
    ["became private or was deleted", null],
    ["hid its items", { ...data, privateFields: ["item"] }],
  ])("removes the card again when the report %s during the render", async (_name, now) => {
    stored.data = now;
    await publishShareOgImage("abc", data, PUBLIC);
    expect(put).toHaveBeenCalledTimes(1);
    expect(del).toHaveBeenCalledTimes(1);
    expect(await getShareOgCard("abc")).toBeNull();
  });

  it("gives the same version for every value of a hidden field", () => {
    const hash = (item: string) => ogCardFingerprint({ paste: `Garchomp @ ${item}\n- Earthquake`, privateFields: ["item"] });
    expect(hash("Life Orb")).toBe(hash("Choice Scarf"));
  });

  it("deletes the public Blob when a report goes private", async () => {
    await publishShareOgImage("abc", data, PUBLIC);
    await publishShareOgImage("abc", data, { isPublic: false, isUnlisted: false });
    expect(del).toHaveBeenCalledWith("https://blob.example/og/abc.png");
    expect(await getShareOgCard("abc")).toBeNull();
  });

  // Regression (VGC-356): removeShareOgImage read the Blob URL from the 90-day
  // Redis pointer and early-returned when it was absent, so a card whose
  // pointer had expired (or was never written, Upstash unconfigured) could not
  // be deleted by any code path — a public PNG left live for good. The path is
  // derived from the share id, so it must stay deletable without the pointer.
  it("deletes the card by the derived path when the Redis pointer has expired", async () => {
    await publishShareOgImage("abc", data, PUBLIC);
    expect(await getShareOgCard("abc")).not.toBeNull();

    store.clear(); // the OG_TTL_SECONDS pointer lapsed; the Blob did not
    await removeShareOgImage("abc");

    expect(del).toHaveBeenCalledWith("og/abc.png");
  });

  it("revokes many cards, pointer or no pointer", async () => {
    const ids = Array.from({ length: 150 }, (_, i) => `id${i}`);
    store.set("og:id0", { url: "https://blob.example/og/id0.png?v=x", fp: "x" });

    await expect(removeShareOgImages(ids)).resolves.toEqual({ purged: 150, failed: 0 });

    const sent = vi.mocked(del).mock.calls.map(([path]) => path);
    expect(sent).toHaveLength(150);
    // the stored card URL when the pointer is alive, the derived path otherwise
    expect(sent).toContain("https://blob.example/og/id0.png");
    expect(sent).toContain("og/id149.png");
    expect(store.has("og:id0")).toBe(false);
  });

  it("removeShareOgImages is a no-op for an account that owned no shares", async () => {
    await removeShareOgImages([]);
    expect(del).not.toHaveBeenCalled();
  });

  it("renders unlisted reports, since they are link-viewable", async () => {
    await publishShareOgImage("abc", data, { isPublic: false, isUnlisted: true });
    expect(put).toHaveBeenCalledTimes(1);
  });

  it("is a no-op without a Blob token (text-only unfurl fallback)", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    await publishShareOgImage("abc", data, PUBLIC);
    schedulePublishShareOgImage("abc", data, PUBLIC);
    await removeShareOgImage("abc");
    await removeShareOgImages(["abc"]);
    expect(put).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
    expect(after).not.toHaveBeenCalled();
    expect(await getShareOgCard("abc")).toBeNull();
  });

  describe("cards stored at the old 1200x400 size (VGC-416)", () => {
    // What ogCardFingerprint(data) returned before the size became an input.
    const old = { url: "https://blob.example/og/abc.png?v=1k43t6b", fp: "1k43t6b" };

    it("re-renders to the same Blob path, so the old og:image URL keeps working", async () => {
      store.set("og:abc", old);
      await publishShareOgImage("abc", data, PUBLIC);

      expect(put).toHaveBeenCalledTimes(1);
      expect(del).not.toHaveBeenCalled();
      const card = await getShareOgCard("abc");
      expect(card?.url).not.toBe(old.url); // new ?v= gets past unfurler caches
      expect(card?.url.split("?")[0]).toBe(old.url.split("?")[0]);

      // Once only: the next view finds the card up to date.
      await publishShareOgImage("abc", data, PUBLIC);
      expect(put).toHaveBeenCalledTimes(1);
    });

    it("leaves the old card marked as stale if the re-render fails, so metadata skips it", async () => {
      store.set("og:abc", old);
      vi.mocked(put).mockRejectedValueOnce(new Error("blob down"));
      const spy = vi.spyOn(console, "error").mockImplementation(() => {});
      await publishShareOgImage("abc", data, PUBLIC);
      expect(await getShareOgCard("abc")).toEqual(old);
      expect(old.fp).not.toBe(ogCardFingerprint(data));
      expect(del).not.toHaveBeenCalled();
      spy.mockRestore();
    });
  });

  it.each([
    ["an empty body", new Uint8Array()],
    ["an error page", new TextEncoder().encode("<!doctype html><title>500 Internal Server Error</title>")],
    ["a PNG of the wrong size", pngHeader(1200, 400)],
  ])("never stores %s as a card", async (_name, bytes) => {
    vi.mocked(renderTeamGraphic).mockResolvedValueOnce(new Response(bytes as BodyInit) as never);
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await publishShareOgImage("abc", data, PUBLIC);
    expect(put).not.toHaveBeenCalled();
    expect(await getShareOgCard("abc")).toBeNull();
    spy.mockRestore();
  });

  it("redraws cards stored before OG_CARD_VERSION, which can have blank sprites", () => {
    // ogCardFingerprint(data) before the version became an input.
    expect(ogCardFingerprint(data)).not.toBe("1o6dqau");
  });

  it("never lets a Blob failure escape", async () => {
    vi.mocked(put).mockRejectedValueOnce(new Error("blob down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(publishShareOgImage("abc", data, PUBLIC)).resolves.toBeUndefined();
    expect(await getShareOgCard("abc")).toBeNull();
    spy.mockRestore();
  });
});
