/** The all-slides print. Page breaks need a real browser: see "Print" in docs/DESIGN.md. */
import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";
import { PrintableReport, type PdfExportProps } from "@/components/ui/PdfExport";
import { ReportUnits } from "../ReportUnits";

const plan = (games: number) => ({
  id: "p", opponentLabel: "Mirror", opponentPaste: "Pikachu @ Assault Vest\n- Protect", showSlide: true,
  gamePlans: Array.from({ length: games }, (_, i) => ({ id: `g${i}`, bring: [0, null, null, null], notes: `Plan number ${i + 1}`, result: null })),
}) as unknown as PdfExportProps["plans"][number];

const print = (games: number) => renderToStaticMarkup(
  <ReportUnits>
    <PrintableReport analysis={analyzeTeam(parseShowdownPaste("Garchomp @ Life Orb\n- Protect"))} notes={{}} calcs={{}} roles={{}} speciesKeys={["Garchomp"]} teamSummary="" plans={[plan(games)]} />
  </ReportUnits>,
);

// Regression (post-release): the panel of a second game plan was hidden below 1024 px, and paper is narrower than that.
it.each([1, 2, 3])("prints all of %i game plans", (games) => {
  const panels = print(games).match(/role="tabpanel"[^>]*/g)!;
  expect(panels).toHaveLength(games);
  expect(panels.filter((panel) => /\bhidden\b/.test(panel) && !panel.includes("print:block"))).toEqual([]);
});

it("takes the item icon from the sheet on our own origin", () => {
  const html = print(1);
  expect(html).toContain("sprites%2Fitemicons-sheet.png");
  expect(html).not.toMatch(/src="https:\/\/play\.pokemonshowdown\.com/);
});
