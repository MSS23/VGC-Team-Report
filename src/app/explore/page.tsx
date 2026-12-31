import type { Metadata } from "next";
import { ExploreContent } from "@/components/explore/ExploreContent";
import { TournamentTeamsSection } from "@/components/tournaments/TournamentTeams";
import { JsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  // <= 60 chars including the 18-char " | VGC Team Report" template suffix.
  title: "Best VGC Teams — Top Team Reports",
  alternates: { canonical: "https://pokemonvgcteamreport.com/explore" },
  description:
    "Discover the best VGC teams. Browse and share VGC team reports, use our VGC team builder tools, and find top Pokemon Champions teams with Mega Evolution builds and competitive analysis.",
  keywords: [
    "best VGC teams",
    "VGC team builder",
    "share VGC team",
    "VGC team reports",
    "top VGC teams",
    "Pokemon Champions team builds",
    "open team sheet",
    "OTS Pokemon",
    "Pokemon VGC open team sheet",
    "competitive Pokemon teams",
    "Regulation M-D teams",
    "Pokemon VGC team report",
    "VGC team analysis",
  ],
  openGraph: {
    title: "Best VGC Teams — Explore Top Team Reports",
    description:
      "Discover the best VGC teams. Browse and share VGC team reports, use our VGC team builder tools, and find top Pokemon Champions teams with competitive analysis.",
    type: "website",
    siteName: "VGC Team Report",
    url: "https://pokemonvgcteamreport.com/explore",
    images: [{ url: "/explore/opengraph-image", width: 1200, height: 630, alt: "Best VGC Teams — Browse and share competitive Pokemon team reports" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Best VGC Teams — Explore Top Team Reports",
    description:
      "Discover the best VGC teams. Browse and share VGC team reports, use our VGC team builder tools, and find top Pokemon Champions teams with competitive analysis.",
    images: [{ url: "/explore/opengraph-image", width: 1200, height: 630, alt: "Best VGC Teams — Browse and share competitive Pokemon team reports" }],
  },
};

export default function ExplorePage() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Best VGC Teams",
          url: "https://pokemonvgcteamreport.com/explore",
          description:
            "Discover the best VGC teams. Browse and share competitive Pokemon team reports from tournaments worldwide.",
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
                name: "Home",
                item: "https://pokemonvgcteamreport.com",
              },
              {
                "@type": "ListItem",
                position: 2,
                name: "Explore Best VGC Teams",
                item: "https://pokemonvgcteamreport.com/explore",
              },
            ],
          },
        }}
      />
      <ExploreContent tournamentTeams={<TournamentTeamsSection />} />
    </>
  );
}
