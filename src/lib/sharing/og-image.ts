import { put, del } from "@vercel/blob";
import { after } from "next/server";
import { z } from "zod";
import { cacheGet, cacheSet, cacheDel, cacheSetIfAbsent } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { isPng } from "@/lib/sharing/og-sprite";
import { publicPaste } from "@/lib/sharing/redact-paste";
import { WIDE_GRAPHIC_SIZE } from "@/lib/sharing/link-preview-image";
import { renderTeamGraphic } from "@/lib/sharing/team-graphic-image";

/**
 * Pre-rendered og:image cards for shared reports.
 *
 * Rendering the card on demand (an opengraph-image route, or pointing og:image
 * at /api/team-graphic) has made Discord/X unfurls time out, so the card is
 * rendered once when a report is saved and stored in Vercel Blob. The share
 * page then points og:image at a static Blob URL that unfurlers can fetch fast.
 *
 * The Blob URL lives in Redis (no Neon writes), keyed by share id, together
 * with a fingerprint of the fields the card shows so autosaves that don't
 * change the card skip the render.
 *
 * Until a card matching the current data is stored, and always without BLOB_READ_WRITE_TOKEN (every
 * function here is then a no-op), share links use /s/{id}/opengraph-image.
 */

/** The card is the "wide" team graphic (`link-preview-image.tsx`). */
export const OG_IMAGE_STYLE = "wide";
export const OG_IMAGE_SIZE = WIDE_GRAPHIC_SIZE;

// shortcut: the Redis entry expires after 90 days; the next save or share-page
// view re-renders it. Move to a DB column if the card ever needs to be permanent.
const OG_TTL_SECONDS = 60 * 60 * 24 * 90;
const RENDER_LOCK_SECONDS = 300;

const ogCardSchema = z.object({ url: z.string().url(), fp: z.string() });
type OgCard = z.infer<typeof ogCardSchema>;

const cardKey = (shareId: string) => `og:${shareId}`;
const blobPath = (shareId: string) => `og/${shareId}.png`;

export function ogImageEnabled(): boolean {
  return !!process.env.BLOB_READ_WRITE_TOKEN;
}

// Bump when stored cards must be redrawn for a reason the data does not show.
// 2: cards stored before the sprite fix can have blank boxes instead of a team.
// 3: the card has the look of the saved team card, with item icons, Megas and abilities.
const OG_CARD_VERSION = 3;

/** A PNG header with the size the metadata promises. */
function isOgCard(bytes: Buffer): boolean {
  return isPng(bytes) && bytes.readUInt32BE(16) === OG_IMAGE_SIZE.width && bytes.readUInt32BE(20) === OG_IMAGE_SIZE.height;
}

/**
 * FNV-1a over the fields the card draws, so equal cards hash equal.
 * The size is included so cards stored at an older size re-render (VGC-416).
 * It is public (`?v=`), so it reads only what viewers can see: a hash of a
 * hidden nature can be reversed by trying them all.
 */
export function ogCardFingerprint(data: Record<string, unknown>): string {
  const input = JSON.stringify([
    OG_CARD_VERSION,
    OG_IMAGE_SIZE,
    publicPaste(data),
    data.teamName ?? "",
    data.tournamentName ?? "",
    data.placement ?? "",
    data.creatorName ?? "",
    (data.tags as { regulation?: unknown } | null | undefined)?.regulation ?? "",
    data.privateFields ?? null,
  ]);
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** Stored card for a share, or null when none has been rendered yet. */
export async function getShareOgCard(shareId: string): Promise<OgCard | null> {
  if (!ogImageEnabled()) return null;
  return cacheGet(cardKey(shareId), ogCardSchema);
}

/** Remove a share's card (report made private or deleted). */
export async function removeShareOgImage(shareId: string): Promise<void> {
  if (!ogImageEnabled()) return;
  const card = await getShareOgCard(shareId);
  // The Blob is the source of truth for exposure, so delete it by constructed
  // path when the Redis pointer is missing (expired OG_TTL_SECONDS, Upstash
  // unconfigured, or a cacheSet that never landed) instead of returning early
  // and leaving a public PNG behind.
  try {
    await del(card ? card.url.split("?")[0] : blobPath(shareId));
  } catch (err) {
    console.error("og image delete failed:", err);
  }
  await cacheDel(cardKey(shareId));
}

/** og:image Blob deletes run in small parallel batches, not 500 at a time. */
const OG_REMOVE_CONCURRENCY = 10;

/**
 * Remove the cards for many shares at once — the shape every bulk delete path
 * needs (the cleanup cron, account deletion).
 *
 * Deliberately resilient: a Blob or Upstash outage must never throw out of a
 * caller that has ALREADY committed its database deletes, or the run aborts
 * half-done and the rows are gone with no second chance to find the blobs.
 * Failures are counted and logged rather than swallowed, so a bad run is
 * visible in the response and the logs instead of silent.
 */
export async function removeShareOgImages(
  shareIds: string[],
): Promise<{ purged: number; failed: number }> {
  let purged = 0;
  let failed = 0;
  for (let i = 0; i < shareIds.length; i += OG_REMOVE_CONCURRENCY) {
    const batch = shareIds.slice(i, i + OG_REMOVE_CONCURRENCY);
    const results = await Promise.allSettled(batch.map((id) => removeShareOgImage(id)));
    results.forEach((result, j) => {
      if (result.status === "fulfilled") {
        purged++;
      } else {
        failed++;
        console.error(`og:image removal failed for share ${batch[j]}:`, result.reason);
      }
    });
  }
  return { purged, failed };
}

/**
 * Render and store the card for a share in its current state. Private reports
 * lose any card they had, since the Blob URL is public.
 */
export async function publishShareOgImage(
  shareId: string,
  data: Record<string, unknown>,
  visibility: { isPublic: boolean; isUnlisted: boolean },
): Promise<void> {
  if (!ogImageEnabled()) return;
  if (!visibility.isPublic && !visibility.isUnlisted) {
    await removeShareOgImage(shareId);
    return;
  }
  const fp = ogCardFingerprint(data);
  const existing = await getShareOgCard(shareId);
  if (existing?.fp === fp) return;

  try {
    const image = await renderTeamGraphic(data, OG_IMAGE_STYLE, "no-store");
    const png = Buffer.from(await image.arrayBuffer());
    if (!isOgCard(png)) throw new Error(`render is not a ${OG_IMAGE_SIZE.width}x${OG_IMAGE_SIZE.height} PNG`);
    const { url } = await put(blobPath(shareId), png, {
      access: "public",
      contentType: "image/png",
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 60, // the path is reused on re-render
    });
    // ?v= changes whenever the card does, so unfurler caches pick up edits.
    await cacheSet(cardKey(shareId), { url: `${url}?v=${fp}`, fp }, OG_TTL_SECONDS);
  } catch (err) {
    console.error("og image render/upload failed:", err);
    return;
  }
  // The render takes seconds. When the report became private, was deleted or hid a
  // field meanwhile, this card came after the removal and must go too.
  if (!(await isCurrentCard(shareId, fp))) await removeShareOgImage(shareId);
}

/** Fails closed: without an answer the card is removed, and links use /s/{id}/opengraph-image. */
async function isCurrentCard(shareId: string, fp: string): Promise<boolean> {
  try {
    const [row] = await getDb()`
      SELECT data FROM shares
      WHERE id = ${shareId} AND deleted_at IS NULL AND (is_public = TRUE OR is_unlisted = TRUE)
    `;
    return !!row && ogCardFingerprint(row.data as Record<string, unknown>) === fp;
  } catch (err) {
    console.error("og image visibility check failed:", err);
    return false;
  }
}

/** Queue publishShareOgImage to run after the response is sent. */
export function schedulePublishShareOgImage(
  shareId: string,
  data: Record<string, unknown>,
  visibility: { isPublic: boolean; isUnlisted: boolean },
): void {
  if (!ogImageEnabled()) return;
  after(() => publishShareOgImage(shareId, data, visibility));
}

/**
 * Backfill from the share page: reports saved before this existed (or whose
 * card expired or went stale) get a card rendered after the page responds.
 * The lock keeps a burst of crawler hits from rendering it more than once.
 */
export function scheduleOgImageBackfill(
  shareId: string,
  data: Record<string, unknown>,
  visibility: { isPublic: boolean; isUnlisted: boolean },
): void {
  if (!ogImageEnabled()) return;
  after(async () => {
    if (!(await cacheSetIfAbsent(`og-lock:${shareId}`, RENDER_LOCK_SECONDS))) return;
    await publishShareOgImage(shareId, data, visibility);
  });
}
