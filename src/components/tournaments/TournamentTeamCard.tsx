import { FallbackSprite } from "@/components/report/FallbackSprite";
import { ItemSheetIcon } from "@/components/ui/ItemSheetIcon";
import { TypeLaneField } from "@/components/ui/TypeLaneField";
import { tournamentPaste, type TournamentSet, type TournamentTeam } from "@/data/tournament-teams";
import { cn } from "@/lib/utils/cn";
import { typeField } from "@/lib/utils/type-colors";
import { formatEventDates, ordinal } from "@/lib/utils/event-dates";
import { CopyTeamButton } from "./CopyTeamButton";

const SOURCE_LINK = "inline-flex min-h-11 items-center rounded-lg px-1.5 text-sm font-semibold text-text-secondary underline-offset-4 hover:text-text-primary hover:underline focus-visible:outline-2 focus-visible:outline-accent";

function Lane({ set, first, last }: { set: TournamentSet; first: boolean; last: boolean }) {
  return (
    <li className="relative min-w-0 flex-1 pb-2 pl-2.5 pt-19" style={{ color: typeField(set.types).ink }}>
      <TypeLaneField types={set.types} first={first} last={last} bandClassName="h-18" />
      <FallbackSprite species={set.species} size={76} alt="" loading="lazy" still className="absolute left-[calc(50%+4px)] top-0.5 z-1 size-19 max-w-none -translate-x-1/2 object-contain" />
      <div className="relative z-1 wrap-break-word text-xs leading-tight">
        <span className="block font-extrabold">{set.species}</span>
        <span className="mt-1 flex flex-wrap items-center gap-1 font-medium">
          <span className="flex flex-shrink-0 rounded-full bg-white empty:hidden"><ItemSheetIcon item={set.item} /></span>
          <span className="min-w-min flex-1">{set.item}</span>
        </span>
      </div>
    </li>
  );
}

/**
 * One tournament team from public results, on the leaning type colours of the team card.
 * It is a result with its source, not a report: no author, views or likes.
 */
export function TournamentTeamCard({ team, className }: { team: TournamentTeam; className?: string }) {
  const { event, sets } = team;
  const place = ordinal(team.placement);
  return (
    <article className={cn("flex flex-col overflow-hidden rounded-xl border border-border bg-surface", className)}>
      <header className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <h3 className="min-w-min flex-1 text-base font-extrabold leading-snug text-text-primary">
            {team.player}
          </h3>
          <span className="flex-none rounded-lg border border-border px-2 py-1 text-xs font-semibold leading-none text-text-secondary">
            {event.official ? "Official event" : "Community event"}
          </span>
        </div>
        <p className="mt-1 text-sm font-bold text-text-primary">
          {place}{event.players ? ` of ${event.players} players` : " place"}, {team.record}
        </p>
        <p className="mt-1 text-sm text-text-secondary">{event.name}, {formatEventDates(event.date)}</p>
      </header>
      {[0, 3].map((start) => (
        <ul key={start} aria-label={start ? "Pokémon 4 to 6" : "Pokémon 1 to 3"} className={cn("flex overflow-hidden", start && "mt-1")}>
          {sets.slice(start, start + 3).map((set, i) => (
            <Lane key={set.species} set={set} first={i === 0} last={i === 2} />
          ))}
        </ul>
      ))}
      <details className="group border-b border-border px-4">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-text-primary focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
          Moves, abilities and natures
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"><path d="m6 9 6 6 6-6" /></svg>
        </summary>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 pb-4">
          {sets.map((set) => (
            <div key={set.species} className="min-w-0 wrap-break-word text-sm leading-snug">
              <dt className="font-bold text-text-primary">{set.species}</dt>
              <dd className="text-text-secondary">{set.ability}, {set.nature}</dd>
              {set.moves.map((move) => <dd key={move} className="text-text-secondary">{move}</dd>)}
            </div>
          ))}
        </dl>
        <p className="pb-4 text-sm text-text-secondary">From the open team sheet, which has no stat spreads.</p>
      </details>
      <footer className="mt-auto p-4 pt-3">
        <div className="flex flex-wrap items-center">
          <CopyTeamButton paste={tournamentPaste(team)} label={`${team.player}'s team as a Showdown paste`} />
          <a href={team.teamUrl} target="_blank" rel="noopener noreferrer" className={SOURCE_LINK} aria-label={`Team sheet of ${team.player} (opens in a new tab)`}>Team sheet</a>
          <a href={event.resultsUrl} target="_blank" rel="noopener noreferrer" className={SOURCE_LINK} aria-label={`Results of ${event.name} (opens in a new tab)`}>Results</a>
        </div>
      </footer>
    </article>
  );
}
