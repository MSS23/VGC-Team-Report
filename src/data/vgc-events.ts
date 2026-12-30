import type { ChampionsRegulation } from "@/lib/data/tags";

/**
 * Official VGC events of the 2027 season around Reg M-D, for /tournaments and /champions.
 * Checked on 30 Dec 2026 against Victory Road, the organisers' pages and Limitless VGC.
 * Add a winner or a player count only when the source publishes it.
 */
export interface VgcEvent {
  name: string;
  kind: "Regional" | "International" | "Special" | "Premier Ball League" | "Online";
  /** First and last day, ISO. */
  start: string;
  end: string;
  location: string;
  /** Null while the sources disagree or say that it is not decided. The page shows "to be confirmed". */
  regulation: ChampionsRegulation | null;
  /** What a visitor must know because the sources disagree. */
  note?: string;
  /** Masters division. */
  winner?: string;
  players?: number;
  /** Where the site shows teams of this event. */
  teamsHref?: string;
  /** The page of the organiser, or of Victory Road. */
  url: string;
}

export const VGC_EVENTS: VgcEvent[] = [
  { name: "Las Vegas Regional Championships", kind: "Regional", start: "2026-12-05", end: "2026-12-06", location: "Las Vegas, USA", regulation: "Reg M-C", winner: "Raghav Malaviya", players: 984, url: "https://victoryroad.pro/2027-las-vegas/" },
  { name: "Hong Kong Premier Ball League", kind: "Premier Ball League", start: "2026-12-05", end: "2026-12-05", location: "Hong Kong", regulation: "Reg M-C", winner: "Ng Shiu Chung", players: 60, url: "https://victoryroad.pro/2027-hong-kong-pbl/" },
  { name: "Singapore Premier Ball League", kind: "Premier Ball League", start: "2026-12-12", end: "2026-12-12", location: "Singapore", regulation: "Reg M-D", winner: "Jude Lee", teamsHref: "/explore#tournament-teams", url: "https://victoryroad.pro/2027-singapore-pbl/" },
  { name: "Global Challenge III", kind: "Online", start: "2026-12-25", end: "2026-12-28", location: "Online, in Pokémon Champions", regulation: "Reg M-D", winner: "Kian Campbell", players: 240363, url: "https://victoryroad.pro/2027-global-challenge-iii/" },
  { name: "Sydney Regional Championships", kind: "Regional", start: "2027-01-16", end: "2027-01-17", location: "Sydney, Australia", regulation: "Reg M-D", url: "https://www.trainerchampionships.com/event/sydney-2027/" },
  { name: "Atlanta Regional Championships", kind: "Regional", start: "2027-01-16", end: "2027-01-17", location: "Atlanta, USA", regulation: "Reg M-D", url: "https://www.trainerchampionships.com/event/atlanta-2027/" },
  { name: "Philippines Premier Ball League", kind: "Premier Ball League", start: "2027-01-16", end: "2027-01-16", location: "Pasay City, Philippines", regulation: null, url: "https://victoryroad.pro/2027-philippines-pbl/" },
  { name: "Mérida Regional Championships", kind: "Regional", start: "2027-01-23", end: "2027-01-24", location: "Mérida, Mexico", regulation: "Reg M-D", url: "https://www.trainerchampionships.com/event/merida-2027/" },
  { name: "Global Challenge IV", kind: "Online", start: "2027-01-29", end: "2027-02-01", location: "Online, in Pokémon Champions", regulation: "Reg M-D", url: "https://victoryroad.pro/2027-global-challenge-iv/" },
  { name: "Birmingham Regional Championships", kind: "Regional", start: "2027-01-30", end: "2027-01-31", location: "Birmingham, UK", regulation: "Reg M-D", url: "https://www.trainerchampionships.com/event/birmingham-2027/" },
  { name: "Auckland Special Championships", kind: "Special", start: "2027-01-30", end: "2027-01-31", location: "Auckland, New Zealand", regulation: "Reg M-D", note: "The VGC day is 30 or 31 January. The event page has the final schedule.", url: "https://www.trainerchampionships.com/event/auckland-2027/" },
  { name: "Seattle Regional Championships", kind: "Regional", start: "2027-02-06", end: "2027-02-07", location: "Seattle, USA", regulation: "Reg M-D", url: "https://www.trainerchampionships.com/event/seattle-2027/" },
  { name: "Europe International Championships 2027", kind: "International", start: "2027-02-19", end: "2027-02-21", location: "London, UK", regulation: "Reg M-D", url: "https://championships.pokemon.com/en-us/events/internationals/2027/london" },
  { name: "Santiago Regional Championships", kind: "Regional", start: "2027-02-27", end: "2027-02-28", location: "Santiago, Chile", regulation: "Reg M-D", url: "https://www.trainerchampionships.com/event/santiago-2027/" },
  { name: "San Antonio Regional Championships", kind: "Regional", start: "2027-02-27", end: "2027-02-28", location: "San Antonio, USA", regulation: "Reg M-D", url: "https://www.trainerchampionships.com/event/san-antonio-2027/" },
  { name: "Johannesburg Special Championships", kind: "Special", start: "2027-02-28", end: "2027-02-28", location: "Johannesburg, South Africa", regulation: null, url: "https://victoryroad.pro/2027-johannesburg/" },
  { name: "Rio de Janeiro Regional Championships", kind: "Regional", start: "2027-03-06", end: "2027-03-07", location: "Rio de Janeiro, Brazil", regulation: null, url: "https://www.trainerchampionships.com/event/rio-de-janeiro-2027/" },
];

/** Splits the events by day, so that a finished event moves to the results without an edit. */
export function eventsByDate(today: string): { upcoming: VgcEvent[]; finished: VgcEvent[] } {
  return {
    upcoming: VGC_EVENTS.filter((event) => event.end >= today).sort((a, b) => a.start.localeCompare(b.start)),
    finished: VGC_EVENTS.filter((event) => event.end < today).sort((a, b) => b.end.localeCompare(a.end)),
  };
}
