import type { Metadata } from "next";
import { TournamentsContent } from "./TournamentsContent";
import {
  SportsEventJsonLd,
  BreadcrumbListJsonLd,
  type SportsEventData,
} from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  // <= 60 chars including the 18-char " | VGC Team Report" template suffix.
  // No year: a hardcoded year ages badly on an evergreen archive page.
  title: "VGC Tournament Results Archive",
  description:
    "Find team reports from top finishers at VGC Regionals, Internationals, and World Championships. Browse winning strategies and Pokémon usage from every major competitive event.",
  alternates: { canonical: "https://pokemonvgcteamreport.com/tournaments" },
  openGraph: {
    title: "VGC Tournament Results Archive | Team Reports 2026",
    description:
      "Browse team reports from top VGC tournament finishers. Regionals, Internationals, and World Championships — all in one place.",
    type: "website",
    siteName: "VGC Team Report",
    url: "https://pokemonvgcteamreport.com/tournaments",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "VGC Team Report" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "VGC Tournament Results Archive",
    description:
      "Discover team reports from top finishers at VGC Regionals, Internationals, and Worlds.",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "VGC Team Report" }],
  },
  keywords: [
    "VGC tournament results",
    "VGC Regionals teams",
    "VGC Worlds teams",
    "Pokemon VGC results",
    "competitive Pokemon teams",
    "VGC team reports",
    "VGC top teams 2025",
    "VGC top teams 2026",
  ],
};

/**
 * Majors this archive covers. These are historical records, not a schedule:
 * the list was called UPCOMING_TOURNAMENTS and every entry was published with
 * eventStatus EventScheduled, so the page kept advertising finished events as
 * upcoming months after they ended. `SportsEventJsonLd` now derives the status
 * from the dates (see eventStatusForDate), so nothing here claims to be
 * upcoming once it is in the past. Add an event only with confirmed dates.
 */
const ARCHIVED_MAJORS: SportsEventData[] = [
  {
    name: "VGC Indianapolis Regionals 2026",
    startDate: "2026-05-29",
    endDate: "2026-05-31",
    location: "Indianapolis, Indiana, USA",
    url: "https://pokemonvgcteamreport.com/tournaments",
    description: "The first Pokemon Champions Regulation M-A Regional Championship, held May 29-31, 2026 in Indianapolis.",
  },
  {
    // The 2026 World Championships ran 28-30 August 2026 at the Moscone Center
    // in San Francisco, with the Grand Finals at the Chase Center. The repo
    // previously published August 14-17, which was never a real Worlds date.
    name: "2026 Pokemon World Championships",
    startDate: "2026-08-28",
    endDate: "2026-08-30",
    location: "Moscone Center, San Francisco, California, USA",
    url: "https://pokemonvgcteamreport.com/tournaments",
    description: "The 2026 Pokemon World Championships, held August 28-30, 2026 at the Moscone Center in San Francisco with the Grand Finals at the Chase Center, the pinnacle of the VGC competitive season.",
  },
];

export default function TournamentsPage() {
  return (
    <>
      <BreadcrumbListJsonLd
        items={[
          { name: "Home", url: "https://pokemonvgcteamreport.com" },
          { name: "Tournaments", url: "https://pokemonvgcteamreport.com/tournaments" },
        ]}
      />
      <SportsEventJsonLd events={ARCHIVED_MAJORS} />
      <TournamentsContent />
    </>
  );
}
