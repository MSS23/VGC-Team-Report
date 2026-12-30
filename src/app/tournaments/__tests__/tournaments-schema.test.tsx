import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * Regression guard for /tournaments. It listed 2025 Regulation G events with team names nobody had
 * checked, counted reports that did not exist, and published finished events as scheduled.
 */

vi.mock("next/link", () => ({
  default: ({ children, ...rest }: { children?: ReactNode } & Record<string, unknown>) =>
    createElement("a", rest, children),
}));
vi.mock("@/components/providers/PostHogProvider", () => ({ usePostHog: () => undefined }));
vi.mock("@/components/layout/PageFooter", () => ({ PageFooter: () => null }));

import TournamentsPage from "@/app/tournaments/page";
import { TournamentsContent } from "@/app/tournaments/TournamentsContent";
import { eventStatusForDate } from "@/components/seo/JsonLd";

const SCHEDULED = "https://schema.org/EventScheduled";

interface SportsEventNode {
  "@type": string;
  name: string;
  startDate: string;
  endDate?: string;
  description?: string;
  eventStatus?: string;
  location: { name: string };
}

function renderPage(): string {
  return renderToStaticMarkup(createElement(TournamentsPage));
}

/** Every SportsEvent node the page emits. */
function sportsEvents(html: string): SportsEventNode[] {
  const blocks = [
    ...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g),
  ].map((m) => JSON.parse(m[1]) as Record<string, unknown>);

  const nodes: unknown[] = [];
  for (const block of blocks) {
    const graph = block["@graph"];
    if (Array.isArray(graph)) nodes.push(...graph);
    else nodes.push(block);
  }

  return nodes.filter(
    (n): n is SportsEventNode =>
      typeof n === "object" &&
      n !== null &&
      (n as { "@type"?: unknown })["@type"] === "SportsEvent",
  );
}

function visibleText(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

describe("/tournaments — eventStatus is derived from the date in one place", () => {
  it("returns no status for a finished event instead of EventScheduled", () => {
    const now = new Date("2026-12-14T00:00:00Z");
    // Worlds 2026 (28-30 Aug 2026) is over: no EventStatusType applies.
    expect(eventStatusForDate("2026-08-28", "2026-08-30", now)).toBeUndefined();
    expect(eventStatusForDate("2026-05-29", "2026-05-31", now)).toBeUndefined();
    expect(eventStatusForDate("2025-08-15", undefined, now)).toBeUndefined();
  });

  it("keeps EventScheduled for an event that is today, in progress, or still to come", () => {
    const now = new Date("2026-12-14T00:00:00Z");
    expect(eventStatusForDate("2026-12-14", undefined, now)).toBe(SCHEDULED);
    expect(eventStatusForDate("2026-12-12", "2026-12-16", now)).toBe(SCHEDULED);
    expect(eventStatusForDate("2027-03-01", "2027-03-03", now)).toBe(SCHEDULED);
  });

  it("never publishes a past event as scheduled", () => {
    const events = sportsEvents(renderPage());
    const today = new Date().toISOString().slice(0, 10);

    expect(events.length).toBeGreaterThan(0);
    for (const event of events) {
      const lastDay = event.endDate ?? event.startDate;
      if (lastDay < today) {
        expect(event.eventStatus, `${event.name} has already finished`).toBeUndefined();
      } else {
        expect(event.eventStatus, `${event.name} is still upcoming`).toBe(SCHEDULED);
      }
      // EventCompleted is not a schema.org EventStatusType member.
      expect(event.eventStatus).not.toBe("https://schema.org/EventCompleted");
    }
  });
});

describe("/tournaments: the lists", () => {
  const list = (today: string) => visibleText(renderToStaticMarkup(createElement(TournamentsContent, { today })));

  it("moves an event to the results when its last day is over, without an edit", () => {
    const [upcoming, results] = list("2027-01-17").split("Recent results");
    expect(upcoming).toContain("Sydney Regional Championships 16–17 Jan 2027 On now");
    expect(results).not.toContain("Sydney");
    expect(list("2027-01-18").split("Recent results")[1]).toContain("Sydney");
  });

  it("says when the sources disagree instead of a date or a regulation that may be wrong", () => {
    const text = list("2026-12-30");
    expect(text).toMatch(/Philippines Premier Ball League 16 Jan 2027 .*?regulation to be confirmed/);
    expect(text).toMatch(/Johannesburg Special Championships 28 Feb 2027 .*?regulation to be confirmed/);
    expect(text).toMatch(/Rio de Janeiro Regional Championships 6–7 Mar 2027 .*?regulation to be confirmed/);
    expect(text).toMatch(/Auckland Special Championships 30–31 Jan 2027 .*?30 or 31 January/);
  });

  it("names a winner and a player count only where a source has them", () => {
    const text = list("2026-12-30");
    expect(text).toContain("Won by Raghav Malaviya , 984 Masters players");
    expect(text).toMatch(/Won by Jude Lee See the teams/);
    expect(text).not.toMatch(/\b0 Masters players|\d+\s+reports?\b/);
  });

  it("shows only events of the current season", () => {
    expect(list("2026-12-30")).not.toMatch(/2025|Regulation G|M-A/);
  });
});
