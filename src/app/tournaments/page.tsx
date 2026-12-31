import type { Metadata } from "next";
import { TournamentsContent } from "./TournamentsContent";
import {
  SportsEventJsonLd,
  BreadcrumbListJsonLd,
  type SportsEventData,
} from "@/components/seo/JsonLd";
import { VGC_EVENTS } from "@/data/vgc-events";

export const metadata: Metadata = {
  // <= 60 chars including the 18-char " | VGC Team Report" template suffix.
  title: "VGC Tournament Calendar and Results",
  description:
    "Upcoming Pokémon Champions Regionals, Internationals and Premier Ball League events with dates and regulation, plus recent VGC results and winners.",
  alternates: { canonical: "https://pokemonvgcteamreport.com/tournaments" },
  openGraph: {
    title: "VGC Tournament Calendar and Results",
    description:
      "Upcoming Pokémon Champions events with dates and regulation, plus recent results and winners.",
    type: "website",
    siteName: "VGC Team Report",
    url: "https://pokemonvgcteamreport.com/tournaments",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "VGC Team Report" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "VGC Tournament Calendar and Results",
    description:
      "Upcoming Pokémon Champions events with dates and regulation, plus recent results and winners.",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "VGC Team Report" }],
  },
  keywords: [
    "VGC tournament results",
    "VGC Regionals teams",
    "VGC tournament calendar",
    "VGC 2027 Regionals",
    "Pokemon VGC results",
    "competitive Pokemon teams",
    "VGC team reports",
    "Regulation M-D tournaments",
  ],
};

/** Once a day, so that a finished event moves from the upcoming list to the results. */
export const revalidate = 86400;

/** eventStatus is not set here: SportsEventJsonLd derives it from the dates. */
const EVENTS: SportsEventData[] = VGC_EVENTS.map((event) => ({
  name: event.name,
  startDate: event.start,
  endDate: event.end,
  location: event.location,
  url: event.url,
}));

export default function TournamentsPage() {
  return (
    <>
      <BreadcrumbListJsonLd
        items={[
          { name: "Home", url: "https://pokemonvgcteamreport.com" },
          { name: "Tournaments", url: "https://pokemonvgcteamreport.com/tournaments" },
        ]}
      />
      <SportsEventJsonLd events={EVENTS} />
      <TournamentsContent today={new Date().toISOString().slice(0, 10)} />
    </>
  );
}
