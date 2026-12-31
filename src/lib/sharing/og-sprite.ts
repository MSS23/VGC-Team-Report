import { homeSpriteUrl, resolveSlug } from "@/lib/utils/sprite-slug";

const BASE = "https://play.pokemonshowdown.com/sprites";
// One slow sprite must not stall an OG render: each fetch gets PER_FETCH_MS and
// the whole chain for one species gets DEADLINE_MS.
const PER_FETCH_MS = 1500;
const DEADLINE_MS = 3000;
// Static Showdown PNGs are well under 100 KB.
export const MAX_SPRITE_BYTES = 512 * 1024;
// Memoised data URLs, capped by total size (base64 chars), oldest evicted first.
export const MEMO_MAX_BYTES = 8 * 1024 * 1024;

/**
 * Sprite URLs to try for an OG image / team graphic, best first.
 *
 * Showdown's HOME set lacks the newer (Champions / Legends Z-A) Megas; the
 * static `dex` and `gen5` sets have some of them (e.g. greninja-mega). Animated
 * GIFs are deliberately absent: the OG renderer accepts a GIF data URL but
 * resvg draws nothing for it, so they only cost a fetch. No base-form fallback
 * for Megas either — showing the base sprite as the Mega is the dishonest UX
 * `getSpriteUrls` already rules out — so a GIF-only Mega renders without one.
 */
export function ogSpriteCandidates(species: string): string[] {
  const slug = resolveSlug(species);
  return [...new Set([homeSpriteUrl(species), `${BASE}/dex/${slug}.png`, `${BASE}/gen5/${slug}.png`])];
}

/**
 * True when the bytes are a PNG — the one format verified to draw in an OG
 * render. Satori sniffs magic bytes too and throws "Unsupported image type" on
 * unknown ones (e.g. the HTML body of a Showdown 404), failing the whole image.
 */
export function isPng(bytes: Uint8Array): boolean {
  return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b);
}

/** Read a body, giving up (null) as soon as it exceeds `max` bytes. */
async function readCapped(res: Response, max: number): Promise<Uint8Array | null> {
  if (Number(res.headers.get("content-length")) > max) return null;
  if (!res.body) return new Uint8Array();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function fetchSprite(url: string, timeoutMs: number): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "VGC-Team-Report/1.0" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const bytes = await readCapped(res, MAX_SPRITE_BYTES);
    if (!bytes || !isPng(bytes)) return null;
    return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null; // timeout, network error
  }
}

const inflight = new Map<string, Promise<string | null>>();
const memo = new Map<string, string>();
let memoBytes = 0;

function remember(key: string, dataUrl: string): void {
  if (memo.has(key)) return;
  memo.set(key, dataUrl);
  memoBytes += dataUrl.length;
  for (const [oldKey, old] of memo) {
    if (memoBytes <= MEMO_MAX_BYTES) break;
    memo.delete(oldKey);
    memoBytes -= old.length;
  }
}

/**
 * A sprite as a PNG data URL the OG renderer is guaranteed to draw, or null
 * when no candidate yields one in time — callers then draw no sprite and still
 * render the rest of the image. Passing bytes (not a URL) also spares the
 * renderer a second fetch. Only successes are memoised, so a timeout or outage
 * is retried on the next render.
 */
export function resolveOgSprite(species: string): Promise<string | null> {
  return resolvePng(resolveSlug(species), ogSpriteCandidates(species));
}

/** One picture of Showdown, such as the sheet of item icons, under the same rules. */
export const resolveOgPng = (url: string): Promise<string | null> => resolvePng(url, [url]);

function resolvePng(key: string, urls: string[]): Promise<string | null> {
  const hit = memo.get(key);
  if (hit) return Promise.resolve(hit);
  const pending = inflight.get(key);
  if (pending) return pending;

  const promise = (async () => {
    const deadline = Date.now() + DEADLINE_MS;
    for (const url of urls) {
      const left = deadline - Date.now();
      if (left <= 0) break;
      const dataUrl = await fetchSprite(url, Math.min(PER_FETCH_MS, left));
      if (dataUrl) {
        remember(key, dataUrl);
        return dataUrl;
      }
    }
    return null;
  })().finally(() => inflight.delete(key));

  inflight.set(key, promise);
  return promise;
}

/** Test hook: forget memoised sprites. */
export function clearOgSpriteMemo(): void {
  memo.clear();
  inflight.clear();
  memoBytes = 0;
}

/** Test hook: total base64 chars currently memoised. */
export function ogSpriteMemoBytes(): number {
  return memoBytes;
}
