"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePostHog } from "@/components/providers/PostHogProvider";
import { PageFooter } from "@/components/layout/PageFooter";
import { buttonClass } from "@/components/ui/Button";
import { eventsByDate, type VgcEvent } from "@/data/vgc-events";
import { formatEventDates } from "@/lib/utils/event-dates";

const LINK = "inline-flex min-h-11 items-center text-sm font-semibold text-text-secondary underline-offset-4 hover:text-text-primary hover:underline";

/** One row: date, name with place and regulation, links. On a phone the date stands below the name. */
function EventRow({ event, today }: { event: VgcEvent; today: string }) {
  const finished = event.end < today;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto] sm:gap-x-6">
      <h3 className="text-base font-bold leading-snug text-text-primary sm:col-start-2">{event.name}</h3>
      <p className="col-start-1 text-sm font-semibold text-text-primary sm:row-start-1">
        {formatEventDates(event.start, event.end)}
        {event.start <= today && !finished && <span className="ml-2 text-accent">On now</span>}
      </p>
      <div className="col-start-1 text-sm text-text-secondary sm:col-start-2">
        <p>{event.location}. {event.kind}, {event.regulation ? <span className="whitespace-nowrap">{event.regulation}</span> : "regulation to be confirmed"}</p>
        {event.note && <p>{event.note}</p>}
        {event.winner && (
          <p>
            Won by <strong className="text-text-primary">{event.winner}</strong>
            {event.players && `, ${event.players.toLocaleString("en-GB")} Masters players`}
          </p>
        )}
      </div>
      <div className="col-start-2 row-span-3 row-start-1 flex flex-col items-end sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:flex-row sm:gap-x-4">
        {event.teamsHref && <Link href={event.teamsHref} className={LINK}>See the teams</Link>}
        <a href={event.url} target="_blank" rel="noopener noreferrer" className={LINK} aria-label={`${finished ? "Results" : "Event page"} of ${event.name} (opens in a new tab)`}>
          {finished ? "Results" : "Event page"}
        </a>
      </div>
    </li>
  );
}

function EventList({ title, events, today }: { title: string; events: VgcEvent[]; today: string }) {
  if (events.length === 0) return null;
  return (
    <section className="page-container pb-12">
      <h2 className="mb-4 text-xl font-extrabold tracking-tight text-text-primary">{title}</h2>
      <ul className="divide-y divide-border border-y border-border">
        {events.map((event) => <EventRow key={event.name} event={event} today={today} />)}
      </ul>
    </section>
  );
}

/** `today` is an ISO day from the server, so that the server and the browser split the list alike. */
export function TournamentsContent({ today }: { today: string }) {
  const posthog = usePostHog();
  useEffect(() => {
    posthog?.capture("tournaments_page_visited");
  }, [posthog]);
  const { upcoming, finished } = eventsByDate(today);

  return (
    <>
      <main className="min-h-screen bg-background pb-8 sm:pb-0">
        <section className="page-container py-8 sm:py-12">
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-text-primary sm:text-3xl">
            VGC tournaments
          </h1>
          <p className="mt-4 max-w-prose text-base leading-relaxed text-text-secondary">
            Official Pokémon Champions events of the 2027 season, with dates, regulation and results.
            Check the event page before you travel.
          </p>
        </section>

        <EventList title="Upcoming events" events={upcoming} today={today} />
        <EventList title="Recent results" events={finished} today={today} />

        <section className="page-container py-12 text-center">
          <p className="mb-4 text-base text-text-secondary">
            Just finished a tournament? Share your team report with the community.
          </p>
          <Link href="/" className={buttonClass()}>Build a team report</Link>
        </section>
      </main>

      <PageFooter />
    </>
  );
}
