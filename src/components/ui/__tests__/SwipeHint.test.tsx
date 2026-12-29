// @vitest-environment jsdom
/**
 * Regression (critic pass 2): the hint floated over the first card's stats on
 * phones. It now takes the caption's place inside the bottom slide bar.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SwipeHint } from "../SwipeHint";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/hooks/useConsentDecided", () => ({ useConsentDecided: () => true }));

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  vi.stubGlobal("ontouchstart", null);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const show = () => act(async () => root.render(<SwipeHint><span>Overview 1/12</span></SwipeHint>));
const wait = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });

it("replaces the caption once, in place, then gives it back", async () => {
  await show();
  expect(container.textContent).toBe("Overview 1/12");
  await wait(1300);
  expect(container.textContent).toBe("Swipe or double-tap to advance");
  expect(container.querySelector("[class*='fixed'], [class*='absolute']")).toBeNull();
  await wait(4100);
  expect(container.textContent).toBe("Overview 1/12");

  await act(async () => root.unmount());
  root = createRoot(container);
  await show();
  await wait(1300);
  expect(container.textContent).toBe("Overview 1/12");
});
