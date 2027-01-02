import { getDb } from "@/lib/db";
import { STRICT_SHARE_ID_RE } from "@/lib/api/ids";
import { isRateLimitedAsync } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/security/input-validation";
import { graphicCacheControl, renderTeamGraphic } from "@/lib/sharing/team-graphic-image";
import brandedImage from "@/app/opengraph-image";

// Node, not edge: sprite fetches from edge functions time out in production.
export const runtime = "nodejs";

/**
 * GET /s/{id}/opengraph-image: the link preview for a report whose card is not
 * in Blob storage yet (`generateMetadata` prefers the stored card).
 *
 * Always answers 200 with a PNG, because an unfurler that gets an error shows a
 * broken image. A missing report, a private one, a database error and a failed
 * render all return the same branded picture, so it cannot confirm that an id
 * exists.
 *
 * Every response gets the short cache window, public reports included. An old
 * `?v=` URL stays valid, so a day in the CDN would outlive making the report
 * private, deleting it or hiding a field.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    if (STRICT_SHARE_ID_RE.test(id) && !(await isRateLimitedAsync(`og:${getClientIp(request)}`, 60))) {
      const [row] = await getDb()`
        SELECT data, is_public, is_unlisted FROM shares WHERE id = ${id} AND deleted_at IS NULL
      `;
      if (row && (row.is_public === true || row.is_unlisted === true)) {
        const image = await renderTeamGraphic(
          row.data as Record<string, unknown>,
          "wide",
          graphicCacheControl(false),
        );
        // Read it here: ImageResponse draws while streaming, after the catch below.
        return new Response(await image.arrayBuffer(), { headers: image.headers });
      }
    }
  } catch (err) {
    console.error("[og] report card failed, sending the branded image", err);
  }
  return new Response(await (await brandedImage()).arrayBuffer(), {
    headers: { "Content-Type": "image/png", "Cache-Control": graphicCacheControl(false) },
  });
}
