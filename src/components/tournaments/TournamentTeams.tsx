import type { ReactNode } from "react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { TOURNAMENT_TEAMS } from "@/data/tournament-teams";
import { CURRENT_CHAMPIONS_REG } from "@/lib/data/tags";
import { cn } from "@/lib/utils/cn";
import { TournamentTeamCard } from "./TournamentTeamCard";

/** Winners first, those of the newest event before the others. Teams of the same day keep the order of the data. */
const TEAMS = [...TOURNAMENT_TEAMS].sort((a, b) => a.placement - b.placement || b.event.date.localeCompare(a.event.date));

const SHOWN_ON_EXPLORE = 6;

/** Side-scrolling on a phone. `relative` keeps the hidden texts of the cards inside, or they widen the page. */
const ROW = "relative -mx-4 flex snap-x snap-mandatory scroll-pl-4 gap-4 overflow-x-auto px-4 pb-1 scrollbar-none";
const ROW_CARD = "w-[300px] flex-none snap-start";

/** The three newest winners, for the homepage and /champions. `children` is the heading. */
export function TournamentTeamsPreview({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4">
        {children}
        <Link href="/explore#tournament-teams" className="inline-flex min-h-11 items-center text-sm font-semibold text-text-secondary transition-colors hover:text-text-primary">
          All {TEAMS.length} tournament teams <span aria-hidden="true">&nbsp;&rarr;</span>
        </Link>
      </div>
      <div className={cn(ROW, "lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0")}>
        {TEAMS.slice(0, 3).map((team) => (
          <TournamentTeamCard key={team.teamUrl} team={team} className={cn(ROW_CARD, "lg:w-auto")} />
        ))}
      </div>
    </>
  );
}

/** Every recorded team, for Explore. All of them are in the HTML, the later ones behind "Show all". */
export function TournamentTeamsSection() {
  return (
    <section id="tournament-teams" aria-labelledby="tournament-teams-title" className="scroll-mt-24 my-8">
      <h2 id="tournament-teams-title" className="text-xl font-extrabold tracking-tight text-text-primary">
        Recent {CURRENT_CHAMPIONS_REG} tournament teams
      </h2>
      <p className="mb-4 mt-1 max-w-prose text-sm text-text-secondary">
        Top finishes from recent events, linked to the original results.
      </p>
      <div className={cn(ROW, "sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 lg:grid-cols-3")}>
        {TEAMS.slice(0, SHOWN_ON_EXPLORE).map((team) => (
          <TournamentTeamCard key={team.teamUrl} team={team} className={cn(ROW_CARD, "sm:w-auto")} />
        ))}
      </div>
      <details className="group mt-4 sm:mt-6">
        <summary className={buttonClass({ variant: "secondary", className: "list-none group-open:mb-6 [&::-webkit-details-marker]:hidden" })}>
          <span className="group-open:hidden">Show all {TEAMS.length} teams</span>
          <span className="hidden group-open:inline">Show fewer teams</span>
        </summary>
        <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
          {TEAMS.slice(SHOWN_ON_EXPLORE).map((team) => <TournamentTeamCard key={team.teamUrl} team={team} />)}
        </div>
      </details>
    </section>
  );
}
