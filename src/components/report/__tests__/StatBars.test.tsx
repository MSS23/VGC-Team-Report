// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { StatBars, STATS } from "../StatBars";

const columns = (ivs: Partial<Record<(typeof STATS)[number], number>>) => {
  const box = document.createElement("div");
  box.innerHTML = renderToStaticMarkup(<StatBars label="Stats" bars={STATS.map((stat) => ({ stat, label: stat, value: 100, invested: 0, iv: ivs[stat] }))} />);
  return [...box.querySelectorAll("[role=listitem]")].map((row) => row.children.length);
};

// Regression (visual audit): the IV label made the bar of its own row shorter than the others.
it("gives every row the same columns when one stat has an IV label", () => {
  expect(new Set(columns({ atk: 0 })).size).toBe(1);
  expect(columns({ atk: 0 })[0]).toBe(columns({})[0] + 1);
});
