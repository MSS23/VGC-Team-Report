import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ExploreEmpty } from "@/components/explore/ExploreEmpty";
import { TournamentTeamsSection } from "@/components/tournaments/TournamentTeams";

vi.mock("@/lib/i18n", async () => {
  const { default: t } = await import("@/lib/i18n/translations/en");
  return { useTranslation: () => ({ t }) };
});

describe("Explore with no published reports", () => {
  it("names the regulation that has none, and links to the tournament teams on the same page", () => {
    const html = renderToStaticMarkup(<ExploreEmpty hasSearch={false} hasActiveFilters regulation="Reg M-D" onClearFilters={vi.fn()} />);
    expect(html).toContain("No published Reg M-D reports match");
    expect(html).toContain("Clear filters");
    const target = html.match(/href="#([\w-]+)"/)?.[1];
    expect(renderToStaticMarkup(<TournamentTeamsSection />)).toContain(`id="${target}"`);
  });
});
