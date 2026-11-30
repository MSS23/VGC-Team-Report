import type { MetadataRoute } from "next";
import { getDb } from "@/lib/db";
import { isDatabaseConfigured, warnDatabaseUnavailableOnce } from "@/lib/db-availability";
import { getRegMCMegasWithSprites } from "@/lib/data/mega-pokemon";
import { blogSitemapEntries } from "@/lib/data/blog-posts";
import { getSpeciesWithSpreadData } from "@/lib/spreads/species-spreads";

const BASE = "https://pokemonvgcteamreport.com";

// New public reports and creator pages should become discoverable without
// waiting for the next production deployment.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    { url: BASE, changeFrequency: "weekly", priority: 1.0 },
    { url: `${BASE}/explore`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/champions`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE}/faq`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/tools/ev-to-sp`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/tournaments`, changeFrequency: "weekly", priority: 0.7 },
    // /compare and /feedback are intentionally noindex (robots: { index:
    // false }) — do not re-add them here; sitemapping a noindex page sends
    // crawlers contradictory signals. (VGC-272, VGC-317)
    { url: `${BASE}/changelog`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${BASE}/support`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${BASE}/privacy`, changeFrequency: "yearly", priority: 0.1 },
    { url: `${BASE}/terms`, changeFrequency: "yearly", priority: 0.1 },
    // AI-facing reference documents (llms.txt convention). They are static
    // files under public/, so nothing else links to them from the app shell —
    // without these entries crawlers have no path to them at all.
    { url: `${BASE}/llms.txt`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${BASE}/llms-full.txt`, changeFrequency: "monthly", priority: 0.3 },
    // Reg M-C is the current Champions regulation and a superset of M-B/M-A,
    // so this covers every legal Mega with a usable sprite. Sprite-less Megas
    // are deliberately excluded — they have no landing page to point at.
    ...getRegMCMegasWithSprites().map((m) => ({
      url: `${BASE}/champions/${m.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    // Blog index plus every published post. Sourced from the post module so a
    // new post needs no sitemap edit. (VGC-227)
    ...blogSitemapEntries(),
  ];

  // Without a connection string there is nothing to add and `getDb()` would
  // throw once per build. The share/creator rows are unrelated to the Mega
  // guides' featured-teams batch, so there is no memo to share here — only the
  // same single, quiet "no database" warning.
  if (!isDatabaseConfigured()) {
    warnDatabaseUnavailableOnce("sitemap");
    return staticPages;
  }

  // VGC-217 — per-species EV-spread pages. Only species with enough public
  // reports to be worth indexing; the page serves noindex below that
  // threshold, so listing thin ones would contradict it. This self-catches to
  // [] on any DB failure, so it sits outside the try below and survives a
  // shares/creators failure.
  const spreadSlugs = await getSpeciesWithSpreadData();
  const spreadPages: MetadataRoute.Sitemap =
    spreadSlugs.length === 0
      ? // The /explore/spreads index serves noindex while it has nothing to
        // list, so it stays out of the sitemap in that state rather than
        // contradicting itself (same rule as /compare above). (VGC-346)
        []
      : [
          {
            url: `${BASE}/explore/spreads`,
            changeFrequency: "weekly" as const,
            priority: 0.7,
          },
          ...spreadSlugs.map((slug) => ({
            url: `${BASE}/explore/spreads/${slug}`,
            changeFrequency: "weekly" as const,
            priority: 0.7,
          })),
        ];

  try {
    const sql = getDb();
    const shares = await sql`
      SELECT id, updated_at FROM shares
      WHERE is_public = TRUE AND deleted_at IS NULL
      ORDER BY updated_at DESC
      LIMIT 5000
    `;
    const sharePages: MetadataRoute.Sitemap = shares.map((row) => ({
      url: `${BASE}/s/${row.id}`,
      lastModified: new Date(row.updated_at as string),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    }));
    const creators = await sql`
      SELECT data->>'creatorName' as name, MAX(updated_at) as last_modified
      FROM shares
      WHERE is_public = TRUE AND deleted_at IS NULL AND data->>'creatorName' IS NOT NULL AND data->>'creatorName' != ''
      GROUP BY data->>'creatorName'
      ORDER BY MAX(updated_at) DESC
      LIMIT 5000
    `;
    const creatorPages: MetadataRoute.Sitemap = creators.map((row) => ({
      url: `${BASE}/creator/${encodeURIComponent(row.name as string)}`,
      lastModified: new Date(row.last_modified as string),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    }));
    return [...staticPages, ...spreadPages, ...sharePages, ...creatorPages];
  } catch (e) {
    console.error("Sitemap generation error:", e);
    return [...staticPages, ...spreadPages];
  }
}
