// @vitest-environment jsdom
/** Critic pass 6: what a reader of a shared report sees on a Pokémon slide and on the matchup sheet. */
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";
import type { CalcEntry } from "@/hooks/useDamageCalcs";
import type { MatchupPlan } from "@/hooks/useMatchupPlans";
import { MatchupSheet } from "../MatchupSheet";
import { MatchupSheetRow } from "../MatchupSheetRow";
import { PokemonDetailSlide } from "../PokemonDetailSlide";
import { ReportUnits } from "../ReportUnits";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const team = analyzeTeam(parseShowdownPaste("Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 252 Atk\nJolly Nature\n- Protect")).pokemon;
const cleanups: (() => void)[] = [];
afterEach(() => cleanups.splice(0).forEach((clean) => clean()));

function mount(node: React.ReactNode) {
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  const draw = (next: React.ReactNode) => act(() => root.render(<ReportUnits>{next}</ReportUnits>));
  draw(node);
  cleanups.push(() => { act(() => root.unmount()); box.remove(); });
  return { box, draw };
}

const CALC: CalcEntry = { text: "252 Atk Life Orb Garchomp Protect vs. 0 HP Pikachu: 100-118", category: "offensive" };
const slide = (note: string, isReadOnly = true, calcs = [CALC], isPresentationMode = false) => (
  <PokemonDetailSlide pokemon={team[0]} team={team.map((mon) => mon.parsed)} speciesKey="Garchomp" note={note} onNoteChange={vi.fn()} calcs={calcs} onAddCalc={vi.fn()} onRemoveCalc={vi.fn()} isReadOnly={isReadOnly} isPresentationMode={isPresentationMode} />
);
const tabs = (box: HTMLElement) => [...box.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")];

describe("notes on a Pokémon slide", () => {
  it.each(["", "  \n"])("are not shown to a reader when empty (%j)", (note) => {
    const { box } = mount(slide(note));
    expect(box.textContent).not.toMatch(/No notes yet|About this/i);
    expect(tabs(box).map((tab) => tab.textContent)).toEqual(["Moves", "Stats", "Calcs"]);
  });

  it("are shown to a reader when written, and stay editable for the author", () => {
    expect(mount(slide("Lead with this.")).box.textContent).toContain("Lead with this.");
    expect(mount(slide("", false)).box.querySelector("textarea")).not.toBeNull();
  });

  it("fall back to the moves when the next Pokémon has none", () => {
    const { box, draw } = mount(slide("Lead with this."));
    act(() => tabs(box).find((tab) => tab.textContent === "Notes")!.click());
    draw(slide(""));
    expect(tabs(box).find((tab) => tab.getAttribute("aria-pressed") === "true")?.textContent).toBe("Moves");
  });
});

describe("notable calcs on a Pokémon slide", () => {
  it("are not shown to a reader when there are none: no heading, no message, no tab", () => {
    const { box } = mount(slide("Lead with this.", true, []));
    expect(box.textContent).not.toMatch(/notable calcs/i);
    expect(tabs(box).map((tab) => tab.textContent)).toEqual(["Moves", "Stats", "Notes"]);
  });

  it("are shown to a reader when written, and stay editable for the author", () => {
    expect(mount(slide("")).box.textContent).toContain(CALC.text);
    const { box } = mount(slide("", false, []));
    expect(box.textContent).toMatch(/Notable calcs/);
    expect(tabs(box).map((tab) => tab.textContent)).toContain("Calcs");
  });

  it("fall back to the moves when the next Pokémon has none", () => {
    const { box, draw } = mount(slide(""));
    act(() => tabs(box).find((tab) => tab.textContent === "Calcs")!.click());
    draw(slide("", true, []));
    expect(tabs(box).find((tab) => tab.getAttribute("aria-pressed") === "true")?.textContent).toBe("Moves");
  });
});

describe("notable calcs in presentation mode, which is how a shared report opens", () => {
  it.each([true, false])("are open and outside the tabs (read only: %s)", (isReadOnly) => {
    const { box } = mount(slide("", isReadOnly, [CALC], true));
    expect(tabs(box).map((tab) => tab.textContent)).not.toContain("Calcs");
    const groups = [...box.querySelectorAll("button[aria-expanded]")].filter((button) => /Offensive/.test(button.textContent ?? ""));
    expect(groups).toHaveLength(2); // the phone layout and the wide layout
    for (const group of groups) expect(group.getAttribute("aria-expanded")).toBe("true");
    expect(box.textContent!.split(CALC.text)).toHaveLength(3);
  });
});

describe("matchup sheet", () => {
  it.each([[true, 0], [false, 1]])("without plans asks only the author to add an opponent (read only: %s)", (isReadOnly, count) => {
    const { box } = mount(<MatchupSheet plans={[]} yourPokemon={team} isReadOnly={isReadOnly} onReorderPlans={vi.fn()} onRemovePlan={vi.fn()} onAddPlan={vi.fn()} />);
    expect(box.textContent!.match(/Add an opponent/g) ?? []).toHaveLength(count);
  });

  it("wraps a long opponent name", () => {
    const opponentLabel = "Tauros-Paldea-Blaze and Ninetales-Alola";
    const plan = { id: "a", opponentLabel, opponentPaste: "", gamePlans: [] } as unknown as MatchupPlan;
    const { box } = mount(<MatchupSheetRow plan={plan} yourPokemon={team} rowNumber={1} onRemove={vi.fn()} isReadOnly />);
    const label = box.querySelector("[data-opponent-label]")!;
    expect(label.textContent).toBe(opponentLabel);
    expect(label.className).not.toMatch(/truncate|max-w-|break-all/);
  });
});
