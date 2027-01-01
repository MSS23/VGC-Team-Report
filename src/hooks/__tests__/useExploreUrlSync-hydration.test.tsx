// @vitest-environment jsdom
import { act, useEffect } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useExploreUrlSync } from "../useExploreUrlSync";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let loads: string[];
let sync: ReturnType<typeof useExploreUrlSync>;

function Search() {
  const filters = useExploreUrlSync();
  useEffect(() => {
    sync = filters;
    if (filters.ready) loads.push(filters.query);
  });
  return <input readOnly value={filters.query} aria-label={filters.regulation} />;
}

/** The page as a visitor gets it: HTML of a server without `window`, then hydration at `url`. */
async function visit(url: string) {
  window.history.replaceState(null, "", url);
  vi.stubGlobal("window", undefined);
  const html = renderToString(<Search />);
  vi.unstubAllGlobals();
  container.innerHTML = html;
  const errors: unknown[] = [];
  await act(async () => { root = hydrateRoot(container, <Search />, { onRecoverableError: (error) => errors.push(error) }); });
  return errors;
}
const address = () => window.location.pathname + window.location.search;

beforeEach(() => {
  vi.useFakeTimers();
  loads = [];
  container = document.body.appendChild(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

// Regression (print gate, Bombadil): /explore?q=... opened directly threw React error #418.
it("hydrates a filtered address without an error, then applies its filters", async () => {
  expect(await visit("/explore?q=Sylveon&regulation=Reg+M-D")).toEqual([]);
  expect(container.querySelector("input")).toMatchObject({ value: "Sylveon", ariaLabel: "Reg M-D" });
  expect(new Set(loads)).toEqual(new Set(["Sylveon"])); // never a request for the unfiltered list

  act(() => { vi.advanceTimersByTime(1000); });
  expect(address()).toBe("/explore?q=Sylveon&regulation=Reg+M-D");
});

it("writes a changed filter to the address", async () => {
  await visit("/explore?q=Sylveon");
  act(() => sync.setQuery("Garchomp"));
  act(() => { vi.advanceTimersByTime(300); });
  expect(address()).toBe("/explore?q=Garchomp");
  act(() => sync.setQuery(""));
  act(() => { vi.advanceTimersByTime(300); });
  expect(address()).toBe("/explore");
});
