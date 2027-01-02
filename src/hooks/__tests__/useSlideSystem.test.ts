// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";
import en from "@/lib/i18n/translations/en";
import { useSlideSystem } from "../useSlideSystem";
import { renderHook } from "./render-hook";

const paste = "Garchomp @ Life Orb\n- Protect";
const analysis = analyzeTeam(parseShowdownPaste(paste));
type Options = Parameters<typeof useSlideSystem>[0];

const fixed: Options = {
  analysis, speciesKeys: ["Garchomp"], plans: [], commonModes: undefined, hiddenSlides: new Set(), isHidden: () => false,
  toggleSlide: vi.fn(), togglePlanSlide: vi.fn(), creatorMode: false, presentationMode: true, paste, darkMode: false,
  setDarkMode: vi.fn(), setPresentationMode: vi.fn(), setShowShortcutHint: vi.fn(), handleUndo: vi.fn(), handleRedo: vi.fn(),
  setCreatorMode: vi.fn(), t: en,
};
const slides = (options: Partial<Options>) => {
  const all = { ...fixed, ...options };
  const hook = renderHook(() => useSlideSystem(all));
  const { visibleIndices, totalSlides, slideLabels, allSlideKeys } = hook.current;
  hook.unmount();
  return { keys: visibleIndices.map((i) => allSlideKeys[i]), visibleIndices, totalSlides, slideLabels };
};

// Regression (visual audit): a reader of a shared report got an empty Common modes slide.
describe("the Common modes slide", () => {
  it.each([
    undefined,
    {},
    { combinations: [], strengths: " \n", leads: "" },
    { combinations: [{ id: "a", leads: [], back: [], strategy: "" }] },
  ])("is left out for a reader when it is empty (%j)", (commonModes) => {
    const { keys, visibleIndices, totalSlides, slideLabels } = slides({ commonModes });
    expect(keys.slice(0, 2)).toEqual(["overview", "Garchomp"]);
    expect(visibleIndices.slice(0, 2)).toEqual([0, 2]);
    expect(totalSlides).toBe(keys.length);
    expect(slideLabels[1]).toBe("Garchomp");
  });

  it.each([
    { strengths: "Fast" },
    { gameplan: "Lead fast" },
    { leads: "Miraidon + Rillaboom" },
    { modes: "Trick Room" },
    { combinations: [{ id: "a", leads: [0], back: [], strategy: "" }] },
  ])("is shown to a reader when something is written (%j)", (commonModes) => {
    expect(slides({ commonModes }).keys[1]).toBe("common-modes");
  });

  it("stays for the author who edits, and is left out when the author presents", () => {
    expect(slides({ creatorMode: true, presentationMode: false }).keys[1]).toBe("common-modes");
    expect(slides({ creatorMode: true }).keys[1]).toBe("Garchomp");
  });
});
