/**
 * Regression (critic pass 2): the sheet was headed "EVs" while it listed Stat
 * Points. Its label and its values must always be in the same unit.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";
import { PrintableReport, type ExportMode, type PdfExportProps } from "@/components/ui/PdfExport";
import { printContainerStyle } from "@/components/home/print-container-style";
import { ReportUnits } from "../ReportUnits";
import { TournamentMode } from "../TournamentMode";

const EV_PASTE = "Garchomp @ Life Orb\nEVs: 4 HP / 252 Atk / 252 Spe\nJolly Nature\n- Protect";
const SP_PASTE = "Garchomp @ Life Orb\nSPs: 2 HP / 32 Atk / 32 Spe\nJolly Nature\n- Protect";

/** The sheet's heading, then the six numbers in its stat bar. */
function read(html: string) {
  const text = html.replace(/<[^>]+>/g, "|").split("|").filter(Boolean);
  const label = text[text.indexOf("Tournament mode") + 1];
  const stats = ["HP", "Atk", "Def", "SpA", "SpD", "Spe"].map((name) =>
    Number(text[text.findIndex((part) => part.replace(/[\u2191\u2193]/, "") === name) + 1]),
  );
  return { label, stats };
}

function sheet(exportMode: ExportMode, paste: string, regulation: string) {
  const props: PdfExportProps = {
    analysis: analyzeTeam(parseShowdownPaste(paste, { regulation })),
    notes: {}, calcs: {}, roles: {}, speciesKeys: ["Garchomp"], teamSummary: "", plans: [],
    tags: { regulation } as PdfExportProps["tags"], exportMode,
  };
  return read(renderToStaticMarkup(<ReportUnits><PrintableReport {...props} /></ReportUnits>));
}

describe("tournament sheet export", () => {
  const EVS = [4, 252, 0, 0, 0, 252];
  const SP = [1, 32, 0, 0, 0, 32];

  it.each(["Reg M-D", "Reg I"])("lists EVs under EVs in %s", (regulation) => {
    expect(sheet("tournament-evs", EV_PASTE, regulation)).toEqual({ label: "EVs", stats: EVS });
  });

  it.each(["Reg M-D", "Reg I"])("lists Stat Points under SP in %s", (regulation) => {
    expect(sheet("tournament-sp", EV_PASTE, regulation)).toEqual({ label: "SP", stats: SP });
  });

  it.each(["Reg M-D", "Reg I"])("converts a Stat Points paste for the EVs sheet in %s", (regulation) => {
    const { label, stats } = sheet("tournament-evs", SP_PASTE, regulation);
    expect(label).toBe("EVs");
    expect(stats[1]).toBeGreaterThan(200);
    expect(sheet("tournament-sp", SP_PASTE, regulation)).toEqual({ label: "SP", stats: [2, 32, 0, 0, 0, 32] });
  });

  it("lists battle stats under Stats", () => {
    const { label, stats } = sheet("tournament-stats", EV_PASTE, "Reg I");
    expect(label).toBe("Stats");
    expect(stats).toEqual([184, 182, 115, 90, 105, 169]);
  });
});

it.each([["Reg M-D", "SP", 32], ["Reg I", "EVs", 252]])("the sheet on screen in %s says %s", (regulation, label, atk) => {
  const analysis = analyzeTeam(parseShowdownPaste(EV_PASTE, { regulation }));
  const { label: shown, stats } = read(renderToStaticMarkup(<TournamentMode analysis={analysis} speciesKeys={["Garchomp"]} regulation={regulation} />));
  expect([shown, stats[1]]).toEqual([label, atk]);
});

it.each(["tournament-evs", "tournament-sp", "tournament-stats"] as const)("%s is drawn in the chosen theme, whatever the page theme is", (mode) => {
  expect(printContainerStyle(mode, "dark")).toMatchObject({ padding: "16px", "--surface": "#141428" });
  expect(printContainerStyle(mode, "light")).toMatchObject({ padding: "16px", "--surface": "#FFFFFF" });
});
