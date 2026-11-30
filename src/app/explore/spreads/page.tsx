import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";

import { PageFooter } from "@/components/layout/PageFooter";
import { BreadcrumbListJsonLd, JsonLd } from "@/components/seo/JsonLd";
import {
  MIN_INDEXABLE_REPORTS,
  getSpeciesWithSpreadData,
  speciesDisplayName,
} from "@/lib/spreads/species-spreads";

const BASE = "https://pokemonvgcteamreport.com";
const CANONICAL = `${BASE}/explore/spreads`;

/**
 * Index for the per-species spread pages (VGC-346).
 *
 * `/explore/spreads/[species]` shipped in the sitemap with nothing on the site
 * linking to it, and its own breadcrumb pointed at `/explore` because no index
 * existed. This is that index: every species whose page is worth crawling,
 * listed once, so the whole cluster is reachable by a reader and not only by a
 * crawler following the sitemap.
 *
 * ── Rendering model: ISR, hourly ──────────────────────────────────────────
 * Same revalidate window as `/explore/spreads/[species]` and `/sitemap.xml`,
 * and the same loader as the sitemap — `getSpeciesWithSpreadData` resolves to
 * `[]` on any database failure instead of throwing. No new data path, no extra
 * query: one bounded read per hour rather than one per request, which is why
 * this is ISR and not `force-dynamic`.
 *
 * Unlike the species pages this route has no dynamic segment, so Next DOES
 * prerender it at build time — and production builds run without
 * `DATABASE_URL`. That build-time copy is therefore the empty state below,
 * served `noindex`, and the first request after a deploy triggers the
 * regeneration that replaces it with the real list. Hence the empty state is
 * written to be honest about both causes (no data yet / not reachable) and the
 * sitemap omits this URL while the list is empty: a one-request stale window
 * is acceptable, telling a crawler to index a shell is not.
 */
export const revalidate = 3600;

/** One read per request, shared by `generateMetadata` and the page body. */
const loadSpecies = cache(getSpeciesWithSpreadData);

interface SpeciesEntry {
  slug: string;
  name: string;
}

async function loadEntries(): Promise<SpeciesEntry[]> {
  const slugs = await loadSpecies();
  return slugs.flatMap((slug) => {
    const name = speciesDisplayName(slug);
    return name ? [{ slug, name }] : [];
  });
}

const TITLE = "VGC EV Spreads by Pokémon";
const DESCRIPTION =
  "Browse the most common EV and SP spreads for every Pokémon with enough public VGC team reports to aggregate. Every percentage is counted from real published reports.";

export async function generateMetadata(): Promise<Metadata> {
  const entries = await loadEntries();

  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: CANONICAL },
    // With nothing to list this page is a shell. Publish it (the footer links
    // here, so a reader must still get a real answer) but keep it out of the
    // index until it carries links worth crawling — the same policy the
    // species pages apply below MIN_INDEXABLE_REPORTS.
    robots: entries.length > 0 ? undefined : { index: false, follow: true },
    keywords: [
      "VGC EV spreads",
      "Pokemon EV spreads",
      "VGC spreads by Pokemon",
      "most common EV spread",
      "Pokemon Champions SP spreads",
      "VGC 2026",
    ],
    openGraph: {
      title: TITLE,
      description: DESCRIPTION,
      type: "website",
      siteName: "VGC Team Report",
      url: CANONICAL,
    },
    twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  };
}

export default async function SpreadsIndexPage() {
  const entries = await loadEntries();

  return (
    <div className="min-h-screen bg-background">
      <BreadcrumbListJsonLd
        items={[
          { name: "Home", url: BASE },
          { name: "Explore", url: `${BASE}/explore` },
          { name: "EV spreads", url: CANONICAL },
        ]}
      />
      {/* Emitted only when there is a real list behind it — an empty ItemList
          would be structured-data noise. */}
      {entries.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: TITLE,
            description: DESCRIPTION,
            url: CANONICAL,
            isPartOf: {
              "@type": "WebApplication",
              name: "VGC Team Report",
              url: BASE,
            },
            mainEntity: {
              "@type": "ItemList",
              numberOfItems: entries.length,
              itemListElement: entries.map((entry, i) => ({
                "@type": "ListItem",
                position: i + 1,
                name: `${entry.name} EV spreads`,
                url: `${BASE}/explore/spreads/${entry.slug}`,
              })),
            },
          }}
        />
      )}

      <main className="mx-auto max-w-5xl px-4 pb-24 pt-8 sm:px-6 sm:pb-12 sm:pt-12">
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-text-tertiary">
          <Link
            href="/explore"
            className="rounded font-semibold hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Explore
          </Link>
          <span className="mx-2" aria-hidden="true">
            /
          </span>
          <span>EV spreads</span>
        </nav>

        <h1 className="text-2xl font-extrabold tracking-tight text-text-primary sm:text-3xl">
          {TITLE}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-text-secondary">
          Pick a Pokémon to see the stat spreads it is actually built with in
          public VGC team reports — the top spreads, the share of reports
          running each one, and the reports behind them. Classic VGC reports are
          counted in EVs and Pokémon Champions reports in SP; the two are never
          pooled.
        </p>

        <section className="mt-8" aria-labelledby="species-list">
          <h2
            id="species-list"
            className="text-lg font-bold text-text-primary sm:text-xl"
          >
            Pokémon with spread data
          </h2>

          {entries.length > 0 ? (
            <>
              <p className="mt-2 text-sm font-semibold text-text-tertiary">
                {entries.length} Pokémon, most reported first.
              </p>
              <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {entries.map((entry) => (
                  <li key={entry.slug}>
                    <Link
                      href={`/explore/spreads/${entry.slug}`}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors duration-200 hover:border-accent/40 hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      <span className="truncate text-sm font-bold text-text-primary">
                        {entry.name}
                      </span>
                      <span className="text-xs font-semibold text-text-tertiary">
                        Spreads
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="mt-4 rounded-xl border border-border bg-surface p-6 text-sm leading-relaxed text-text-secondary">
              <p>
                No Pokémon has reached {MIN_INDEXABLE_REPORTS} public team
                reports yet, or the aggregate is temporarily unavailable. This
                list is rebuilt from public reports every hour — nothing here is
                estimated, so it stays empty until there are real reports to
                count.
              </p>
              <Link
                href="/"
                className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-accent px-4 py-2 text-sm font-bold text-accent-foreground transition-opacity duration-200 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                Paste your team to add the first spreads
              </Link>
            </div>
          )}
        </section>

        <section className="mt-12" aria-labelledby="how-built">
          <h2 id="how-built" className="text-lg font-bold text-text-primary sm:text-xl">
            How this list is built
          </h2>
          <div className="mt-3 space-y-3 text-sm leading-relaxed text-text-secondary">
            <p>
              A Pokémon appears here once at least {MIN_INDEXABLE_REPORTS}{" "}
              public reports field it. Below that there is not enough to call a
              spread common, so the page is left out rather than padded with a
              single team&apos;s numbers.
            </p>
            <p>
              Every report counted is one somebody published on VGC Team Report.
              Paste your own team and make it public and it joins the next
              hourly rebuild.
            </p>
          </div>
        </section>
      </main>
      <PageFooter />
    </div>
  );
}
