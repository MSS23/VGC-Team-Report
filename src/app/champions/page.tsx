import type { Metadata } from "next";
import { ChampionsContent } from "./ChampionsContent";
import { JsonLd, BreadcrumbListJsonLd } from "@/components/seo/JsonLd";
import { TournamentTeamsPreview } from "@/components/tournaments/TournamentTeams";
import { getRegMDMegas } from "@/lib/data/mega-pokemon";
import { CURRENT_CHAMPIONS_REG } from "@/lib/data/tags";
import { I18nProvider } from "@/lib/i18n";

// Metadata tracks the CURRENT Champions regulation. It used to be pinned to
// "Regulation M-A", which went stale the moment the format rotated to M-B and
// left the hub page invisible for every "Reg M-B" query (VGC-258).
const HUB_DESCRIPTION =
  `Explore Pokemon Champions team reports for Regulation M-D, M-C, M-B and M-A. All ${getRegMDMegas().length} legal Mega Evolutions including Mega Latias, Latios, Heatran and Tatsugiri, matchup analysis, SP spreads, and team breakdowns from the competitive community.`;

/** Rendered by `src/app/champions/opengraph-image.tsx`. */
const CHAMPIONS_OG_IMAGE = [
  {
    url: "/champions/opengraph-image",
    width: 1200,
    height: 630,
    alt: "Pokemon Champions VGC team reports with Mega Evolution support",
  },
];

export const metadata: Metadata = {
  // <= 60 chars including the 18-char " | VGC Team Report" template suffix.
  title: "Pokemon Champions Reg M-D Megas & Teams",
  description: HUB_DESCRIPTION,
  alternates: { canonical: "https://pokemonvgcteamreport.com/champions" },
  openGraph: {
    title: "Pokemon Champions Format | Reg M-D Mega Teams — VGC Team Report",
    description: HUB_DESCRIPTION,
    type: "website",
    siteName: "VGC Team Report",
    url: "https://pokemonvgcteamreport.com/champions",
    // Next does not deep-merge this block with the root `openGraph`, so
    // declaring it without `images` dropped og:image entirely (VGC-364) — the
    // hub shared with no preview card at all. Point it at this segment's own
    // opengraph-image route, same as /champions/[pokemon].
    images: CHAMPIONS_OG_IMAGE,
  },
  twitter: {
    card: "summary_large_image",
    title: "Pokemon Champions Format | Reg M-D Mega Teams — VGC Team Report",
    description: HUB_DESCRIPTION,
    images: CHAMPIONS_OG_IMAGE,
  },
  keywords: [
    "Pokemon Champions",
    "VGC team report",
    "Pokemon Champions team builder",
    "Regulation M-D",
    "Reg M-D Megas",
    "Mega Latias",
    "Mega Heatran",
    "Regulation M-C",
    "Mega Garchomp Z",
    "Regulation M-B",
    "Regulation M-A",
    "Mega Evolution VGC",
    "Pokemon Champions competitive",
    "Pokemon Champions VGC",
  ],
};

/** Once a day, so that a finished event leaves the calendar. */
export const revalidate = 86400;

export default function ChampionsPage() {
  // Reg M-D is a superset of M-C, M-B and M-A, so this ItemList covers every
  // Mega legal in any Champions regulation.
  const champMegas = getRegMDMegas();
  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "VGC Champions Format Pokémon — Regulation M-D",
    description: "All Mega Evolution Pokémon legal in the Pokemon Champions Regulation M-D competitive format. Reg M-D is a superset of Reg M-C, M-B and M-A.",
    url: "https://pokemonvgcteamreport.com/champions",
    numberOfItems: champMegas.length,
    itemListElement: champMegas.map((mega, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: mega.displayName,
      url: `https://pokemonvgcteamreport.com/champions/${mega.slug}`,
      description: mega.description,
    })),
  };

  return (
    <>
      <BreadcrumbListJsonLd
        items={[
          { name: "Home", url: "https://pokemonvgcteamreport.com" },
          { name: "Champions", url: "https://pokemonvgcteamreport.com/champions" },
        ]}
      />
      <JsonLd data={itemListSchema} />
      <ChampionsContent
        today={new Date().toISOString().slice(0, 10)}
        tournamentTeams={
          <I18nProvider>
            <TournamentTeamsPreview>
              <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight">Recent {CURRENT_CHAMPIONS_REG} tournament teams</h2>
            </TournamentTeamsPreview>
          </I18nProvider>
        }
      />
    </>
  );
}
