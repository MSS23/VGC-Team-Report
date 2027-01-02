// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { SlideNavControls } from "../SlideNavControls";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const keys = ["overview", "common-modes", "Pikachu", "Gengar", "speed-tiers", "matchup-a", "matchup-b", "matchup-sheet"];

function renderNav(visibleIndices: number[], changedSlides?: Set<number>) {
  const container = document.createElement("div");
  const root = createRoot(container);
  const onGoTo = vi.fn();
  act(() => root.render(
    <SlideNavControls
      currentSlide={0}
      totalSlides={visibleIndices.length}
      isFirst
      isLast={false}
      onPrev={vi.fn()}
      onNext={vi.fn()}
      onGoTo={onGoTo}
      slideLabels={visibleIndices.map((i) => keys[i])}
      visibleIndices={visibleIndices}
      allSlideKeys={keys}
      changedSlides={changedSlides}
    />,
  ));
  return { container, onGoTo, unmount: () => act(() => root.unmount()) };
}

it.each([
  { visible: [0, 3, 4, 6, 7], matchupIndex: 3 },
  { visible: [0, 4, 7], matchupIndex: 2 },
])("keeps section tabs and jumps to the first slide left in each section ($visible)", ({ visible, matchupIndex }) => {
  const { container, onGoTo, unmount } = renderNav(visible);
  try {
    const bars = container.querySelectorAll('[aria-label="Report sections"]');
    expect(bars).toHaveLength(2); // mobile and desktop
    for (const bar of bars) {
      const buttons = [...bar.querySelectorAll("button")];
      expect(buttons.map((button) => button.textContent)).toEqual(["Overview", "Team", "Matchups"]);
      buttons[1].click();
      expect(onGoTo).toHaveBeenLastCalledWith(1);
      buttons[2].click();
      expect(onGoTo).toHaveBeenLastCalledWith(matchupIndex);
    }
  } finally {
    unmount();
  }
});

// Regression (UI audit): the line showed the progress inside a section, so it was full on slide 1 of 12.
it("fills the progress line by the slide number of the whole report", () => {
  const { container, unmount } = renderNav([0, 2, 3, 4]);
  try {
    expect(container.querySelector<HTMLElement>(".lg\\:hidden .bg-accent")?.style.width).toBe("25%");
  } finally {
    unmount();
  }
});

it("marks the changed Pokémon's own dot when empty Modes is omitted", () => {
  const { container, unmount } = renderNav([0, 2, 3], new Set([2]));
  try {
    const changed = container.querySelectorAll('button[title$="(changed)"]');
    expect([...changed].map((button) => button.getAttribute("aria-label"))).toEqual(["Go to Pikachu"]);
  } finally {
    unmount();
  }
});
