// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { STORAGE_KEYS } from "@/lib/utils/safe-storage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  // The preference is read once, when the module loads.
  vi.resetModules();
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** Loads a fresh copy of the module and returns the mode the hook reports. */
async function loadDarkMode() {
  const { useDarkMode } = await import("@/hooks/useDarkMode");
  const Probe = () => String(useDarkMode().darkMode);
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => root.render(createElement(Probe)));
  const shown = container.textContent;
  await act(async () => root.unmount());
  return shown;
}

// Regression: 556c1b2 dropped the try/catch around this read, so importing the
// module threw "window.matchMedia is not a function" where it does not exist.
it("loads without matchMedia and falls back to light", async () => {
  vi.stubGlobal("matchMedia", undefined);
  expect(await loadDarkMode()).toBe("false");
});

it.each([true, false])("follows the system preference when nothing is saved (dark: %s)", async (matches) => {
  vi.stubGlobal("matchMedia", () => ({ matches }));
  expect(await loadDarkMode()).toBe(String(matches));
});

it("prefers the saved choice over the system preference", async () => {
  localStorage.setItem(STORAGE_KEYS.darkMode, "false");
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  expect(await loadDarkMode()).toBe("false");
});
