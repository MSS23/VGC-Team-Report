import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { ImageResponse } from "next/og";
import {
  clearOgSpriteMemo,
  isPng,
  MAX_SPRITE_BYTES,
  MEMO_MAX_BYTES,
  ogSpriteCandidates,
  ogSpriteMemoBytes,
  resolveOgSprite,
} from "@/lib/sharing/og-sprite";

const S = "https://play.pokemonshowdown.com/sprites";
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG = new Uint8Array([...PNG_SIG, 1, 2, 3]);
// Real, decodable 1x1 images.
const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);
const GIF_1PX = Buffer.from("R0lGODdhAQABAPAAAP8AAAAAACwAAAAAAQABAAACAkQBADs=", "base64");

type Route = { status?: number; body: Uint8Array | string | ReadableStream<Uint8Array>; type?: string };

/** Stub fetch with a URL → response table; unknown URLs 404 with an HTML body, like Showdown. */
function stubFetch(routes: Record<string, Route | "hang">) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const r = routes[url];
    if (r === "hang") {
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("timeout", "TimeoutError")));
      });
    }
    const route = r ?? { status: 404, body: "<!DOCTYPE html><title>404</title>", type: "text/html" };
    return new Response(route.body as BodyInit, {
      status: route.status ?? 200,
      headers: { "content-type": route.type ?? "image/png" },
    });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

beforeEach(() => clearOgSpriteMemo());
afterEach(() => vi.unstubAllGlobals());

describe("ogSpriteCandidates", () => {
  it("tries the static HOME, dex and gen5 PNG sets, with Showdown slugs", () => {
    expect(ogSpriteCandidates("Raichu-Mega-X")).toEqual([
      `${S}/home/raichu-megax.png`,
      `${S}/dex/raichu-megax.png`,
      `${S}/gen5/raichu-megax.png`,
    ]);
  });

  it("never asks for an animated GIF the renderer cannot draw", () => {
    expect(ogSpriteCandidates("Scrafty-Mega").some((u) => u.endsWith(".gif"))).toBe(false);
  });

  it("never substitutes the base form for a Mega", () => {
    expect(ogSpriteCandidates("Scrafty-Mega").some((u) => /\/scrafty\.png$/.test(u))).toBe(false);
  });
});

describe("isPng", () => {
  it("accepts PNG magic bytes only", () => {
    expect(isPng(PNG)).toBe(true);
    expect(isPng(GIF_1PX)).toBe(false);
    expect(isPng(new TextEncoder().encode("<!DOCTYPE html>"))).toBe(false);
    expect(isPng(new Uint8Array())).toBe(false);
  });
});

describe("resolveOgSprite (regression: 'Unsupported image type: unknown' on OG renders)", () => {
  it("mega sprite missing from HOME set falls back instead of throwing", async () => {
    const fetchMock = stubFetch({ [`${S}/dex/greninja-mega.png`]: { body: PNG } });
    const sprite = await resolveOgSprite("Greninja-Mega");
    expect(sprite).toBe(`data:image/png;base64,${Buffer.from(PNG).toString("base64")}`);
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      `${S}/home/greninja-mega.png`,
      `${S}/dex/greninja-mega.png`,
    ]);
  });

  it("returns null (no sprite) for a GIF-only Mega such as scrafty-mega", async () => {
    const fetchMock = stubFetch({ [`${S}/ani/scrafty-mega.gif`]: { body: GIF_1PX, type: "image/gif" } });
    await expect(resolveOgSprite("Scrafty-Mega")).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("skips a 200 response whose body is not a PNG", async () => {
    stubFetch({
      [`${S}/home/greninja-mega.png`]: { body: "<html>oops</html>" },
      [`${S}/dex/greninja-mega.png`]: { body: GIF_1PX },
      [`${S}/gen5/greninja-mega.png`]: { body: PNG },
    });
    await expect(resolveOgSprite("Greninja-Mega")).resolves.toMatch(/^data:image\/png;base64,/);
  });

  it("returns null when fetch rejects", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("network down"); }));
    await expect(resolveOgSprite("Garchomp")).resolves.toBeNull();
  });

  it("bounds total time with per-fetch timeouts", async () => {
    stubFetch({
      [`${S}/home/slowpoke.png`]: "hang",
      [`${S}/dex/slowpoke.png`]: "hang",
      [`${S}/gen5/slowpoke.png`]: "hang",
    });
    const started = Date.now();
    await expect(resolveOgSprite("Slowpoke")).resolves.toBeNull();
    expect(Date.now() - started).toBeLessThan(4000);
  }, 6000);

  it("memoises successes, dedupes concurrent calls, and retries after a failure", async () => {
    const fetchMock = stubFetch({ [`${S}/home/incineroar.png`]: { body: PNG } });
    await Promise.all([resolveOgSprite("Incineroar"), resolveOgSprite("Incineroar")]);
    await resolveOgSprite("Incineroar");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const failing = stubFetch({});
    await resolveOgSprite("Amoonguss");
    await resolveOgSprite("Amoonguss");
    expect(failing).toHaveBeenCalledTimes(6);
  });

  it("rejects a body over the cap when Content-Length says so", async () => {
    const big = new Uint8Array(MAX_SPRITE_BYTES + 1);
    big.set(PNG_SIG);
    stubFetch({ [`${S}/home/wailord.png`]: { body: big } });
    await expect(resolveOgSprite("Wailord")).resolves.toBeNull();
  });

  it("aborts a streamed body once it passes the cap, without Content-Length", async () => {
    let pulled = 0;
    const cancel = vi.fn();
    const chunk = new Uint8Array(64 * 1024);
    chunk.set(PNG_SIG);
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled++;
        controller.enqueue(chunk.slice());
      },
      cancel,
    });
    stubFetch({ [`${S}/home/wailord.png`]: { body: endless } });
    await expect(resolveOgSprite("Wailord")).resolves.toBeNull();
    expect(cancel).toHaveBeenCalled();
    expect(pulled).toBeLessThan(MAX_SPRITE_BYTES / chunk.byteLength + 4);
  });

  it("caps the memo by total bytes, evicting the oldest sprites", async () => {
    const body = new Uint8Array(400 * 1024);
    body.set(PNG_SIG);
    const routes: Record<string, Route> = {};
    const names = Array.from({ length: 30 }, (_, i) => `mon${i}`);
    for (const n of names) routes[`${S}/home/${n}.png`] = { body };
    const fetchMock = stubFetch(routes);

    for (const n of names) await resolveOgSprite(n);
    expect(ogSpriteMemoBytes()).toBeLessThanOrEqual(MEMO_MAX_BYTES);
    expect(ogSpriteMemoBytes()).toBeGreaterThan(0);

    fetchMock.mockClear();
    await resolveOgSprite(names[names.length - 1]); // newest: still cached
    expect(fetchMock).not.toHaveBeenCalled();
    await resolveOgSprite(names[0]); // oldest: evicted, fetched again
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("real OG decode (next/og, no network)", () => {
  async function renderBytes(src: string | null): Promise<Buffer> {
    const el = createElement(
      "div",
      { style: { display: "flex", width: "100%", height: "100%", background: "#000" } },
      src ? createElement("img", { src, width: 64, height: 64 }) : null,
    );
    return Buffer.from(await new ImageResponse(el, { width: 64, height: 64 }).arrayBuffer());
  }

  it("a resolved PNG sprite is actually drawn into the image", async () => {
    stubFetch({ [`${S}/home/pikachu.png`]: { body: PNG_1PX } });
    const sprite = await resolveOgSprite("Pikachu");
    expect(sprite).not.toBeNull();
    const [empty, withSprite] = [await renderBytes(null), await renderBytes(sprite)];
    expect(withSprite.equals(empty)).toBe(false);
  });

  it("a GIF data URL renders as if there were no image (why GIFs are not candidates)", async () => {
    const gif = `data:image/gif;base64,${GIF_1PX.toString("base64")}`;
    const [empty, withGif] = [await renderBytes(null), await renderBytes(gif)];
    expect(withGif.equals(empty)).toBe(true);
  });
});
