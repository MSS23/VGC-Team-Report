export function JsonLd({ data }: { data: Record<string, unknown> }) {
  // Escape every "<" to prevent HTML injection from user-controlled values
  // (e.g. creatorName containing "</script>" or "<!--"). The < escape
  // decodes back to "<" in JSON parsers, so the payload stays valid JSON-LD.
  const safe = JSON.stringify(data).replace(/</g, "\\u003c");
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safe }}
    />
  );
}

/** WebSite schema with SearchAction for Google Sitelinks Searchbox */
export function WebSiteSchema() {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "VGC Team Report",
        alternateName: ["VGCTeamReport", "pokemonvgcteamreport.com"],
        url: "https://pokemonvgcteamreport.com",
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: "https://pokemonvgcteamreport.com/explore?q={search_term_string}",
          },
          "query-input": "required name=search_term_string",
        },
      }}
    />
  );
}

export interface HowToStep {
  name: string;
  text: string;
}

export function HowToSchema({ steps }: { steps: HowToStep[] }) {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "HowTo",
        name: "How to Create a VGC Team Report",
        description: "Step-by-step guide to building and sharing a competitive Pokemon VGC team report.",
        step: steps.map((step, i) => ({
          "@type": "HowToStep",
          position: i + 1,
          name: step.name,
          text: step.text,
        })),
      }}
    />
  );
}

export function OrganizationJsonLd() {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "Organization",
        name: "VGC Team Report",
        url: "https://pokemonvgcteamreport.com",
        description: "The team report builder for VGC Pokemon players",
        logo: {
          "@type": "ImageObject",
          url: "https://pokemonvgcteamreport.com/icon-512.png",
          width: 512,
          height: 512,
        },
        sameAs: [
          "https://github.com/MSS23/VGC-Team-Report",
        ],
      }}
    />
  );
}

export interface SportsEventData {
  name: string;
  startDate: string;
  /** Last day of a multi-day event (ISO yyyy-mm-dd). Omit for single-day events. */
  endDate?: string;
  location: string;
  url: string;
  description?: string;
  /** Only set this to override the date-derived status (cancelled, postponed, …). */
  eventStatus?: string;
}

/**
 * The single source of truth for SportsEvent `eventStatus`. Callers must not
 * re-derive it: `SportsEventJsonLd` applies this to every node, so a page's
 * own markup can never disagree with the list markup rendered inside it.
 *
 * schema.org's EventStatusType has no "completed" member (only EventScheduled,
 * EventCancelled, EventPostponed, EventRescheduled and EventMovedOnline), so an
 * event that has already finished gets no `eventStatus` at all. Stamping a past
 * date with EventScheduled advertises a finished tournament as upcoming, and an
 * invented `EventCompleted` IRI is not a valid enum value.
 */
export function eventStatusForDate(
  startDate: string,
  endDate?: string,
  now: Date = new Date(),
): string | undefined {
  const today = now.toISOString().slice(0, 10);
  const lastDay = endDate && endDate > startDate ? endDate : startDate;
  return lastDay >= today ? "https://schema.org/EventScheduled" : undefined;
}

function sportsEventNode(event: SportsEventData) {
  const status = event.eventStatus ?? eventStatusForDate(event.startDate, event.endDate);
  return {
    "@type": "SportsEvent",
    name: event.name,
    startDate: event.startDate,
    ...(event.endDate ? { endDate: event.endDate } : {}),
    location: {
      "@type": "Place",
      name: event.location,
    },
    url: event.url,
    sport: "Pokémon Video Game Championship (VGC)",
    ...(event.description ? { description: event.description } : {}),
    ...(status ? { eventStatus: status } : {}),
    organizer: {
      "@type": "Organization",
      name: "The Pokémon Company International",
      url: "https://www.pokemon.com",
    },
  };
}

export function SportsEventJsonLd({ events }: { events: SportsEventData[] }) {
  if (events.length === 0) return null;

  // Emit an array of SportsEvent nodes so Google can index each event individually
  const schemaData =
    events.length === 1
      ? { "@context": "https://schema.org", ...sportsEventNode(events[0]) }
      : {
          "@context": "https://schema.org",
          "@graph": events.map(sportsEventNode),
        };

  return <JsonLd data={schemaData as Record<string, unknown>} />;
}

export interface BreadcrumbItem {
  name: string;
  url: string;
}

/**
 * Emits a schema.org BreadcrumbList JSON-LD script.
 * Pass items in order from root to current page, e.g.:
 *   [{ name: "Home", url: "https://pokemonvgcteamreport.com" },
 *    { name: "Explore", url: "https://pokemonvgcteamreport.com/explore" }]
 */
export function BreadcrumbJsonLd({ items }: { items: BreadcrumbItem[] }) {
  if (items.length === 0) return null;
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: items.map((item, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: item.name,
          item: item.url,
        })),
      }}
    />
  );
}

/**
 * BreadcrumbList JSON-LD for SERP breadcrumb display.
 * Pass items in order from root → current page (e.g. [Home, Explore]).
 */
export function BreadcrumbListJsonLd({ items }: { items: BreadcrumbItem[] }) {
  if (items.length === 0) return null;
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: items.map((item, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: item.name,
          item: item.url,
        })),
      }}
    />
  );
}

export interface FAQItem {
  question: string;
  answer: string;
}

/**
 * FAQPage JSON-LD. `items` is required on purpose: Google's structured-data
 * policy requires the Q&A to be visible on the page emitting it, so the
 * caller must own the questions it also renders. There used to be a
 * DEFAULT_FAQ_ITEMS fallback, which let the homepage publish FAQPage markup
 * for Q&A that was never rendered (VGC-317).
 */
export function FAQPageJsonLd({ items }: { items: FAQItem[] }) {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: items.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.answer,
          },
        })),
      }}
    />
  );
}
