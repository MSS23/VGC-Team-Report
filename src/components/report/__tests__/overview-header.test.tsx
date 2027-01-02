import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";
import { ReportUnits } from "../ReportUnits";
import { TeamOverview } from "../TeamOverview";

const pokemon = analyzeTeam(parseShowdownPaste("Garchomp @ Life Orb\n- Protect")).pokemon;
const overview = (result: { tournamentName?: string; placement?: string; record?: string; creatorName?: string }) => renderToStaticMarkup(
  <ReportUnits>
    <TeamOverview pokemon={pokemon} creatorMode={false} speciesKeys={["Garchomp"]} roles={{}} onRoleChange={vi.fn()} summary="" onSummaryChange={vi.fn()} isReadOnly {...result} />
  </ReportUnits>,
);
/** The class of the element whose text starts with `text`. `presenting:` is for the screen only, so print keeps all of it. */
const classOf = (html: string, text: string) => html.match(new RegExp(`<span(?: class="([^"]*)")?>${text}`))?.[1] ?? "";

// Regression (visual audit): the first screen of a shared report named the event and the placement twice.
it("leaves the event and the placement to the report header while presenting", () => {
  const html = overview({ tournamentName: "EUIC", placement: "18th", record: "10-3", creatorName: "Manny" });
  expect(classOf(html, "Used at")).toContain("presenting:hidden");
  expect(classOf(html, "18th")).toContain("presenting:hidden");
  expect(classOf(html, "\\(10-3\\)")).not.toContain("presenting:hidden");
  expect(html).toContain("Manny");
});

it("keeps a placement that the header does not show, because it has no event", () => {
  expect(classOf(overview({ placement: "18th" }), "18th")).not.toBe("");
  expect(overview({ placement: "18th" })).not.toContain("presenting:hidden");
});
