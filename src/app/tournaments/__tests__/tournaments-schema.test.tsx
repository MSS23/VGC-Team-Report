import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it, vi } from "vitest";

/**
 * Regression guard for three fabrication bugs on /tournaments:
 *
 * 1. Every TournamentCard printed "N reports" from a hardcoded `reportCount`
 *    field (8, 6, 5, 4, 3, 2). No database backed those numbers, so the page
 *    stated an invented fact as data.
 * 2. `page.tsx` kept its events in UPCOMING_TOURNAMENTS and SportsEventJsonLd
 *    defaulted every node to schema.org/EventScheduled, so finished events were
 *    published as upcoming. TournamentsContent re-derived the status itself and
 *    emitted schema.org/EventCompleted — not a member of EventStatusType — so
 *    the two lists on one page contradicted each other.
 * 3. The 2026 World Championships were published as 2026-08-14 in San
 *    Francisco. They ran 28-30 August 2026 at the Moscone Center.
 */

vi.mock("next/link", () => ({
  default: ({ children, ...rest }: { children?: ReactNode } & Record<string, unknown>) =>
    createElement("a", rest, children),
}));
vi.mock("@/components/providers/PostHogProvider", () => ({ usePostHog: () => undefined }));
vi.mock("@/components/layout/PageFooter", () => ({ PageFooter: () => null }));
vi.mock("@/hooks/useRandomAccent", () => ({ useRandomAccent: () => {} }));

import TournamentsPage from "@/app/tournaments/page";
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

/** Every SportsEvent node the page emits, from both JSON-LD blocks. */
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

  it("never publishes a past event as scheduled, in either list on the page", () => {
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

describe("/tournaments — Worlds 2026 event data", () => {
  it("publishes 28-30 August 2026 at the Moscone Center, not August 14-17", () => {
    const worlds = sportsEvents(renderPage()).find((e) => e.name.includes("2026 Pokemon World"));

    expect(worlds).toBeDefined();
    expect(worlds?.startDate).toBe("2026-08-28");
    expect(worlds?.endDate).toBe("2026-08-30");
    expect(worlds?.location.name).toContain("Moscone Center");
    expect(worlds?.location.name).toContain("San Francisco");
    expect(worlds?.description).toContain("August 28-30, 2026");
    expect(worlds?.description).not.toContain("August 14");
  });
});

describe("/tournaments — no unbacked counts are rendered", () => {
  it("renders no 'N reports' count on a tournament card", () => {
    const text = visibleText(renderPage());

    expect(text).not.toMatch(/\d+\s+reports?\b/);
    // The card footer itself must survive the removal.
    expect(text).toContain("View top teams");
  });

  it("keeps a count field out of the hardcoded tournament data", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/tournaments/TournamentsContent.tsx"),
      "utf8",
    );
    const data = source.slice(
      source.indexOf("const TOURNAMENTS"),
      source.indexOf("const EVENT_TYPE_STYLES"),
    );

    expect(data.length).toBeGreaterThan(0);
    expect(data).not.toMatch(/count/i);
  });
});
