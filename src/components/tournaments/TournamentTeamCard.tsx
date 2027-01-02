import { FallbackSprite } from "@/components/report/FallbackSprite";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ChevronDownIcon, ExternalLinkIcon, TrophyIcon } from "@/components/ui/icons";
import { ItemSheetIcon } from "@/components/ui/ItemSheetIcon";
import { TypeLaneField } from "@/components/ui/TypeLaneField";
import { tournamentPaste, type TournamentSet, type TournamentTeam } from "@/data/tournament-teams";
import { cn } from "@/lib/utils/cn";
import { formatEventDates, ordinal } from "@/lib/utils/event-dates";
import { lookupMoveType } from "@/lib/utils/move-type-style";
import { TYPE_COLORS, typeField } from "@/lib/utils/type-colors";
import { CopyTeamButton } from "./CopyTeamButton";
import { TeamSheetLabel } from "./TeamSheetLabels";

const SOURCE_LINK = buttonClass({ variant: "ghost", size: "sm", className: "gap-1 px-2 @max-xs:px-1" });

function Lane({ set, index }: { set: TournamentSet; index: number }) {
  return (
    <li className="min-w-0 text-center text-sm leading-snug @max-xs:text-xs">
      <div className="relative flex h-20 items-center justify-center">
        <TypeLaneField types={set.types} first={index % 3 === 0} last={index % 3 === 2} bandClassName="h-full" />
        <FallbackSprite species={set.species} size={96} alt="" loading="lazy" still className="relative z-1 size-20 object-contain" />
        <span className="absolute right-1 -bottom-1 z-1 flex rounded-full bg-surface p-1 empty:hidden">
          <ItemSheetIcon item={set.item} />
        </span>
      </div>
      <div className="px-1 pt-2 wrap-anywhere @max-xs:px-0">
        <span className="block font-bold text-text-primary">{set.species}</span>
        <span className="block text-text-secondary">{set.item}</span>
      </div>
    </li>
  );
}

function Move({ name }: { name: string }) {
  const type = lookupMoveType(name);
  return (
    <li className="flex items-center gap-2">
      {/* The ring keeps 3:1 contrast where the type colour alone does not (Electric on white, Dark on dark). */}
      <span
        role={type ? "img" : undefined}
        aria-label={type ?? undefined}
        title={type ?? undefined}
        className="size-2.5 shrink-0 rounded-full border border-text-tertiary bg-text-tertiary"
        style={type ? { backgroundColor: TYPE_COLORS[type].bg } : undefined}
      />
      {name}
    </li>
  );
}

function TeamDetails({ team }: { team: TournamentTeam }) {
  return (
    <details className="group/sheet">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-2 @max-xs:px-1 text-sm font-semibold text-text-primary hover:bg-surface-alt [&::-webkit-details-marker]:hidden">
        <TeamSheetLabel player={team.player} />
        <ChevronDownIcon className="size-4 flex-none transition-transform duration-200 group-open/sheet:rotate-180 motion-reduce:transition-none" />
      </summary>
      <dl className="divide-y divide-border px-2 @max-xs:px-1">
        {team.sets.map((set) => (
          <div key={set.species} className="grid grid-cols-[auto_1fr] gap-x-3 py-4">
            {/* The colour of the Pokémon's lane, so the sheet still reads when the art above is off the screen. */}
            <dt className="contents">
              <span className="row-span-3 size-14 rounded-lg" style={{ backgroundColor: typeField(set.types).ground }}>
                <FallbackSprite species={set.species} size={56} alt="" loading="lazy" still className="size-14 object-contain" />
              </span>
              <span className="min-w-0 wrap-anywhere text-base font-bold leading-snug text-text-primary">{set.species}</span>
            </dt>
            <dd className="min-w-0 text-sm text-text-secondary">{set.ability} · {set.nature}</dd>
            <dd className="mt-2 min-w-0">
              <ul role="list" className="grid gap-1 text-base font-medium leading-6 text-text-primary">
                {set.moves.map((move) => <Move key={move} name={move} />)}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/** A sourced tournament result, separate from user-authored reports. */
export function TournamentTeamCard({ team, className }: { team: TournamentTeam; className?: string }) {
  const { event, sets } = team;
  return (
    <Card as="article" className={cn("@container min-w-0 self-start p-0 sm:p-0", className)}>
      <header className="grid items-center gap-2 p-4 @max-xs:px-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-sm font-bold tabular-nums",
            team.placement === 1 ? "bg-accent-surface text-accent" : "bg-surface-alt text-text-primary")}>
            {team.placement === 1 && <TrophyIcon className="size-4" />}
            {ordinal(team.placement)}<span className="sr-only"> place</span>
          </span>
          <h3 className="min-w-0 wrap-break-word text-lg font-extrabold tracking-tight text-text-primary @max-xs:text-base">{team.player}</h3>
          <span className="ml-auto shrink-0 text-sm font-semibold text-text-secondary tabular-nums">{team.record}</span>
        </div>
        <div className="text-sm">
          <p className="font-semibold text-text-primary @max-sm:min-h-10">{event.name}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-text-secondary @sm:text-sm">
            <span>{event.official ? "Official" : "Community"}<span className="@max-sm:sr-only"> event</span></span>
            {event.players && <span className="border-l border-border pl-2">{event.players} players</span>}
            <time dateTime={event.date} className="border-l border-border pl-2">{formatEventDates(event.date)}</time>
          </p>
        </div>
      </header>

      <ul className="grid grid-cols-3 gap-y-3 overflow-hidden pb-3">
        {sets.map((set, index) => <Lane key={set.species} set={set} index={index} />)}
      </ul>

      <footer className="border-t border-border p-2">
        <TeamDetails team={team} />
        <div className="flex flex-wrap items-center justify-between">
          <a href={team.teamUrl} target="_blank" rel="noopener noreferrer" className={SOURCE_LINK} aria-label={`Team sheet of ${team.player} (opens in a new tab)`}>
            Team sheet <ExternalLinkIcon className="hidden size-4 @sm:block" />
          </a>
          <a href={event.resultsUrl} target="_blank" rel="noopener noreferrer" className={SOURCE_LINK} aria-label={`Results of ${event.name} (opens in a new tab)`}>
            Results <ExternalLinkIcon className="hidden size-4 @sm:block" />
          </a>
          <CopyTeamButton paste={tournamentPaste(team)} label={`${team.player}'s team as a Showdown paste`} />
        </div>
      </footer>
    </Card>
  );
}
