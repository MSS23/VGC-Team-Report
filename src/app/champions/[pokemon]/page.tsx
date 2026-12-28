import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { MEGA_BY_SLUG, megaSlugForSpecies, getMegaRegulation, getMegaLegalInLabel, getRegMDMegasWithSprites, CHAMPIONS_REG_ORDER } from "@/lib/data/mega-pokemon";
import { lookupPokemon } from "@/lib/data/pokemon";
import { getFeaturedTeamsForMega } from "@/lib/data/featured-teams";
import {
  emptyMegaSpreads,
  getMegaSpreads,
  type MegaSpreadsSummary,
  type MegaSpreadUsage,
} from "@/lib/spreads/mega-spreads";
import { JsonLd } from "@/components/seo/JsonLd";
import { MegaLandingContent } from "./MegaLandingContent";

// Revalidate every hour. New public teams for any given mega don't appear
// fast enough to justify a 10-minute window, and each revalidation runs
// DB queries + SSR for every mega in MEGA_POKEMON_LIST — roughly 6x
// cheaper at 3600s vs 600s for users who won't notice the difference.
export const revalidate = 3600;

export function generateStaticParams() {
  // Only build landing pages for Megas that BOTH (a) are legal in the current
  // Champions regulation AND (b) have a confirmed Showdown sprite. Sprite-less
  // Megas would render as a broken-image page, so they're surfaced only as
  // "Coming Soon" non-clickable cards on the /champions index until Showdown
  // ships the sprite.
  //
  // This MUST track the widest live regulation, not M-A. When it was pinned to
  // getRegMAMegasWithSprites() the 14 sprited Reg M-B Megas were never
  // prerendered, never sitemapped and never linked (VGC-258) — they only
  // resolved on demand via dynamicParams, i.e. invisible to crawlers.
  return getRegMDMegasWithSprites().map((m) => ({ pokemon: m.slug }));
}

/**
 * Regulation phrasing for a single Mega, derived from its actual legality.
 *
 * Regs are nested (M-A ⊂ M-B ⊂ M-C ⊂ M-D), so a Mega is legal from the rotation that
 * introduced it onward. These pages are statically generated, so hard-coding
 * "Regulation M-A" (as this file used to) would publish a false legality claim
 * on every later-rotation Mega.
 */
function regulationCopy(dataKey: string) {
  const since = getMegaRegulation(dataKey);
  const regs = CHAMPIONS_REG_ORDER.filter((r) => r >= since);
  return {
    /** Rotation that introduced this Mega. */
    since,
    /** Prose form, e.g. "Regulation M-A, M-B, M-C and M-D". */
    legalIn: getMegaLegalInLabel(dataKey),
    /** Narrowest set of regulation keywords that is actually true. */
    keywords: regs.map((r) => `Regulation ${r}`),
    /** Explore deep-link filter value — the regulation this Mega debuted in. */
    exploreRegulation: `Reg ${since}`,
  };
}

/** Human-readable unit for a spread group. `SP` for Champions, `EVs` otherwise. */
function unitLabel(unit: MegaSpreadUsage["unit"]): string {
  return unit === "sp" ? "SP" : "EVs";
}

/**
 * The spread/moveset aggregate for one Mega, shared by `generateMetadata` and
 * the page body. `cache()` dedupes the two within a single render pass; the
 * batch memo inside `getMegaSpreads` is what keeps all 87 pages to one query.
 *
 * Keyed on the slug alone so both callers hit the same cache entry.
 */
const loadMegaSpreads = cache(async (slug: string): Promise<MegaSpreadsSummary> => {
  const mega = MEGA_BY_SLUG.get(slug);
  if (!mega) return emptyMegaSpreads(slug);
  // Base stats only feed the derived level-50 stat line; a Mega we cannot
  // look up still gets its real counts, just without that line.
  const baseStats = lookupPokemon(mega.dataKey)?.baseStats ?? null;
  return getMegaSpreads(mega, baseStats, getRegMDMegasWithSprites());
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ pokemon: string }>;
}): Promise<Metadata> {
  const { pokemon } = await params;
  const mega = MEGA_BY_SLUG.get(pokemon);
  if (!mega) return {};

  // Title targets the highest-volume long-tail queries: "{Pokemon} VGC",
  // "{Pokemon} SP spread". Budget is ~60 chars INCLUDING the 18-char
  // " | VGC Team Report" template suffix from layout.tsx, so the string below
  // must stay <= ~42 chars for the longest displayName (Mega Crabominable).
  // It used to read "— SP Spreads, Movesets & Teams", which rendered at 78.
  const title = `${mega.displayName} VGC Guide — SP Spreads`;
  const reg = regulationCopy(mega.dataKey);
  const spreads = await loadMegaSpreads(pokemon);
  // The description must describe what the page actually carries (VGC-430). It
  // used to promise "best SP spreads, movesets, damage calcs" on a page whose
  // only unique prose was one sentence of `mega.description` — a false promise
  // on all 87 prerendered pages. There is still no damage calculation here, so
  // it is not advertised, and the spread sentence is only used when there are
  // real spreads behind it.
  const description =
    spreads.spreads.length > 0
      ? `${mega.displayName} in Pokemon Champions ${reg.legalIn}: the ${spreads.spreads.length} most-used spreads counted from ${spreads.totalReports} public team reports, with exact Stat Points, natures, items and the moves each set runs.`
      : `${mega.displayName} in Pokemon Champions ${reg.legalIn}: ${mega.ability} with ${mega.megaStone}, full base stats and legality. Its most-used SP spreads and moves appear here as public reports featuring it are published.`;

  return {
    title,
    description,
    alternates: {
      canonical: `https://pokemonvgcteamreport.com/champions/${mega.slug}`,
    },
    openGraph: {
      title,
      description,
      type: "website",
      siteName: "VGC Team Report",
      url: `https://pokemonvgcteamreport.com/champions/${mega.slug}`,
      images: [{ url: `/champions/${mega.slug}/opengraph-image`, width: 1200, height: 630, alt: `${mega.displayName} VGC guide` }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: `/champions/${mega.slug}/opengraph-image`, width: 1200, height: 630, alt: `${mega.displayName} VGC guide` }],
    },
    keywords: [
      mega.displayName,
      `${mega.displayName} VGC`,
      `${mega.displayName} SP spread`,
      `${mega.displayName} moveset`,
      `${mega.displayName} competitive set`,
      `${mega.displayName} best set`,
      `${mega.displayName} teams`,
      `${mega.displayName} stats`,
      `${mega.baseName} Mega Evolution`,
      `${mega.baseName} VGC`,
      `${mega.baseName} SP spread`,
      "Pokemon Champions",
      ...reg.keywords,
      "VGC 2026",
      mega.ability,
      mega.megaStone,
    ],
  };
}

export default async function MegaPokemonPage({
  params,
}: {
  params: Promise<{ pokemon: string }>;
}) {
  const { pokemon } = await params;
  const mega = MEGA_BY_SLUG.get(pokemon);
  if (!mega) {
    // People type /champions/garchomp; send them to the Mega guide instead of a 404.
    const megaSlug = megaSlugForSpecies(pokemon);
    if (megaSlug) permanentRedirect(`/champions/${megaSlug}`);
    notFound();
  }

  // Use lookupPokemon so Champions-original Megas that aren't in our
  // hand-written POKEMON_DATA (Froslass-Mega, Emboar-Mega, Chandelure-Mega,
  // etc.) fall through to the @pkmn/dex runtime fallback and still render.
  // Previously did POKEMON_DATA[dataKey] directly which notFound()'d on
  // everything added after the static catalogue was seeded.
  const pokemonData = lookupPokemon(mega.dataKey);
  if (!pokemonData) notFound();

  // Fetch teams using the exact Mega species form (via dataKey) AND the
  // Mega Stone — searching by base name alone would pull in any team
  // containing the un-Mega'd base species.
  //
  // One batched, memoised query covers every Mega: this page is statically
  // generated for 81 Megas, and a query per page meant 81 Neon round-trips per
  // build. The rows for this Mega are unchanged — see src/lib/data/featured-teams.ts.
  const teams = await getFeaturedTeamsForMega(mega.dataKey, mega.megaStone);

  // Spreads + move usage counted from the public reports that really field
  // this Mega (VGC-430). Nothing is estimated: an empty aggregate renders an
  // honest empty state and emits no Dataset markup.
  const spreads = await loadMegaSpreads(pokemon);

  // Pick up to 8 related Megas (excluding current). Filter to "legal AND
  // sprited" so we never link to a broken-image page.
  //
  // The window rotates by the current Mega's position instead of always taking
  // the first 8. A fixed .slice(0, 8) pointed all 72 pages at the same 8
  // siblings, so link equity piled onto those 8 and the rest of the cluster
  // (including every newly-linked Reg M-B page) got inbound links from the
  // index only.
  const spritedMegas = getRegMDMegasWithSprites();
  const selfIndex = Math.max(spritedMegas.findIndex((m) => m.slug === mega.slug), 0);
  const relatedPool = spritedMegas.filter((m) => m.slug !== mega.slug);
  const relatedMegas = Array.from(
    { length: Math.min(8, relatedPool.length) },
    (_, i) => relatedPool[(selfIndex + i) % relatedPool.length],
  ).map((m) => ({ slug: m.slug, displayName: m.displayName, types: m.types as string[] }));

  const reg = regulationCopy(mega.dataKey);
  const canonical = `https://pokemonvgcteamreport.com/champions/${mega.slug}`;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: `${mega.displayName} VGC Guide — SP Spreads`,
          description: mega.description,
          url: canonical,
          isPartOf: {
            "@type": "WebApplication",
            name: "VGC Team Report",
            url: "https://pokemonvgcteamreport.com",
          },
          breadcrumb: {
            "@type": "BreadcrumbList",
            itemListElement: [
              {
                "@type": "ListItem",
                position: 1,
                name: "Champions",
                item: "https://pokemonvgcteamreport.com/champions",
              },
              {
                "@type": "ListItem",
                position: 2,
                name: mega.displayName,
                item: `https://pokemonvgcteamreport.com/champions/${mega.slug}`,
              },
            ],
          },
        }}
      />
      {/* Dataset markup is emitted only when there is a real dataset behind
          it, and it describes only what the page renders: the share of sampled
          reports running each spread and each move. An empty Dataset, or one
          carrying invented distribution values, would be structured-data spam
          — and these pages are prerendered, so it would be frozen into the
          HTML. */}
      {spreads.spreads.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "Dataset",
            name: `${mega.displayName} spread and move usage in VGC team reports`,
            description: `The most-used ${mega.displayName} stat spreads and moves across ${spreads.totalReports} public team reports published on VGC Team Report, with the share of reports running each. Spread values are labelled with their unit — Champions Stat Points (SP) or classic EVs — and the two are never pooled.`,
            url: canonical,
            license: "https://pokemonvgcteamreport.com/terms",
            isAccessibleForFree: true,
            keywords: [
              `${mega.displayName} SP spread`,
              `${mega.displayName} moveset`,
              "Pokemon Champions",
              "Pokemon VGC",
            ],
            creator: {
              "@type": "Organization",
              name: "VGC Team Report",
              url: "https://pokemonvgcteamreport.com",
            },
            variableMeasured: [
              {
                "@type": "PropertyValue",
                name: "Public reports fielding this Mega",
                value: spreads.totalReports,
              },
              ...spreads.spreads.map((spread) => ({
                "@type": "PropertyValue",
                name: `${spread.label} (${unitLabel(spread.unit)})`,
                value: spread.percentage,
                unitText: "PERCENT",
                description: `${spread.count} of ${spreads.totalReports} public ${mega.displayName} reports${spread.nature ? `, most commonly ${spread.nature} Nature` : ""}${spread.item ? ` holding ${spread.item}` : ""}.`,
              })),
              ...spreads.moves.map((move) => ({
                "@type": "PropertyValue",
                name: `${move.move} (move usage)`,
                value: move.percentage,
                unitText: "PERCENT",
                description: `${move.count} of ${spreads.totalReports} public ${mega.displayName} reports list ${move.move}.`,
              })),
            ],
          }}
        />
      )}
      <MegaLandingContent
        mega={mega}
        baseStats={pokemonData.baseStats}
        teams={teams}
        spreads={spreads}
        relatedMegas={relatedMegas}
        regulationLabel={reg.legalIn}
        exploreRegulation={reg.exploreRegulation}
      />
    </>
  );
}
