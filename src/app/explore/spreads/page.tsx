import { Card } from "@/components/ui/Card";
import type { Metadata } from "next";
import Link from "next/link";

import { UsageHubCTA } from "@/components/explore/UsageHubCTA";
import { PageFooter } from "@/components/layout/PageFooter";
import { FallbackSprite } from "@/components/report/FallbackSprite";
import { BreadcrumbListJsonLd, JsonLd } from "@/components/seo/JsonLd";
import { getSpeciesUsage, MIN_INDEXABLE_REPORTS } from "@/lib/spreads/species-spreads";

const BASE = "https://pokemonvgcteamreport.com";
const CANONICAL = `${BASE}/explore/spreads`;
/** Rows shown on the hub. Each links to a spreads page above the noindex threshold. */
const MAX_ROWS = 100;

/**
 * Usage hub: species ranked by how many recent public reports field them,
 * each linking to its `/explore/spreads/[species]` page. Lives at the natural
 * parent of those pages so the URL tree and breadcrumbs line up.
 *
 * ISR, hourly — the same cadence as the sitemap, which runs this same bounded
 * read, so Neon sees at most one hub query per hour. The production build has
 * no DATABASE_URL, so the build-time HTML is the empty state; an hour keeps
 * that window short after each deploy.
 */
export const revalidate = 3600;

// <= 60 chars including the 18-char " | VGC Team Report" template suffix.
const title = "Most-Used VGC Pokémon — Team Report Usage";
const description =
  "The Pokémon used most across public VGC and Pokémon Champions team reports, ranked by report count. Open any Pokémon for its most common EV and Stat Point spreads.";
const ogImage = {
  url: "/explore/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Most-used VGC Pokémon across public team reports",
};

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: CANONICAL },
  openGraph: {
    title,
    description,
    type: "website",
    siteName: "VGC Team Report",
    url: CANONICAL,
    images: [ogImage],
  },
  twitter: { card: "summary_large_image", title, description, images: [ogImage] },
  keywords: [
    "most used VGC Pokemon",
    "VGC usage",
    "Pokemon Champions usage",
    "most used Pokemon Champions",
    "VGC usage stats",
    "VGC EV spreads",
    "Pokemon VGC",
  ],
};

export default async function UsageHubPage() {
  const usage = await getSpeciesUsage();
  const rows = usage.species.slice(0, MAX_ROWS);

  return (
    <div className="min-h-screen bg-background">
      <BreadcrumbListJsonLd
        items={[
          { name: "Home", url: BASE },
          { name: "Explore", url: `${BASE}/explore` },
          { name: "Most-used Pokémon", url: CANONICAL },
        ]}
      />
      {/* Emitted only with real rows behind it — an empty ItemList is spam. */}
      {rows.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Most-used Pokémon in public VGC team reports",
            url: CANONICAL,
            numberOfItems: rows.length,
            itemListOrder: "https://schema.org/ItemListOrderDescending",
            itemListElement: rows.map((row, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: `${row.species} EV spreads`,
              url: `${BASE}/explore/spreads/${row.slug}`,
            })),
          }}
        />
      )}

      <main className="page-container pb-8 pt-4 sm:pb-12 sm:pt-8">
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-text-tertiary">
          <Link
            href="/explore"
            className="inline-flex min-h-11 items-center rounded-lg font-semibold hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Explore
          </Link>
          <span className="mx-2" aria-hidden="true">
            /
          </span>
          <span>Most-used Pokémon</span>
        </nav>

        <h1 className="text-2xl font-extrabold tracking-tight text-text-primary sm:text-3xl">
          Most-used Pokémon
        </h1>
        <p className="mt-2 max-w-prose text-base leading-relaxed text-text-secondary">
          Pick a Pokémon to see its most common EV and Stat Point spreads and the reports behind them.
        </p>
        {rows.length > 0 && (
          <p className="mt-2 text-sm text-text-tertiary">
            Counted from the {usage.sampledReports} most recent public report
            {usage.sampledReports === 1 ? "" : "s"}. Pokémon in fewer than{" "}
            {MIN_INDEXABLE_REPORTS} reports are not listed.
          </p>
        )}

        <section className="mt-6" aria-labelledby="usage-ranking">
          <h2 id="usage-ranking" className="text-lg font-bold text-text-primary sm:text-xl">
            Ranked by report count
          </h2>
          {rows.length > 0 ? (
            <ol className="mt-4 grid gap-3 max-sm:gap-0 max-sm:divide-y max-sm:divide-border max-sm:border-y max-sm:border-border sm:grid-cols-2 lg:grid-cols-3">
              {rows.map((row, i) => (
                <li key={row.slug}>
                  <Link
                    href={`/explore/spreads/${row.slug}`}
                    className="group flex min-h-11 items-center gap-3 rounded-xl border border-border bg-surface p-3 max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:px-0 max-sm:py-2 transition-colors duration-200 hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none"
                  >
                    <span className="w-8 shrink-0 text-right text-xs font-bold text-text-tertiary">
                      #{i + 1}
                    </span>
                    <FallbackSprite
                      species={row.species}
                      size={48}
                      className="h-12 w-12 shrink-0 object-contain"
                      alt=""
                      loading={i < 9 ? "eager" : "lazy"}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-bold text-text-primary">
                        {row.species}
                      </span>
                      <span className="block text-xs text-text-secondary">
                        {row.count} report{row.count === 1 ? "" : "s"}
                      </span>
                    </span>
                    <span aria-hidden="true" className="flex-none text-text-tertiary transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-text-primary">&rarr;</span>
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <Card className="mt-4 text-base leading-relaxed text-text-secondary">
              {usage.unavailable ? (
                <p>
                  Usage stats are temporarily unavailable. The ranking is rebuilt
                  from public reports every hour — please check back shortly.
                </p>
              ) : (
                <p>
                  Not enough public team reports yet to rank Pokémon by usage.
                  This page is built only from real published reports — nothing
                  here is estimated.
                </p>
              )}
            </Card>
          )}
        </section>

        <div className="mt-8">
          <UsageHubCTA />
        </div>
      </main>
      <PageFooter />
    </div>
  );
}
