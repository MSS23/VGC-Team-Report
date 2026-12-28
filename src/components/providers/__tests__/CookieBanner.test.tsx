// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Stands in for the library: opens the notice, then reports that it is open.
vi.mock("vanilla-cookieconsent", () => ({
  run: vi.fn(async (config: { onModalShow: (e: { modalName: string }) => void }) => {
    document.querySelector("#cookie-banner")!.innerHTML = "<div class='cm'></div>";
    config.onModalShow({ modalName: "consentModal" });
  }),
  showPreferences: vi.fn(),
}));
vi.mock("vanilla-cookieconsent/dist/cookieconsent.css", () => ({}));

import { CookieBanner } from "@/components/providers/CookieBanner";
import { hasAnalyticsConsent, isConsentPending, onConsentChange } from "@/lib/consent";

let height = 0;
let resized: () => void;
let root: Root;
const observe = vi.fn();
const consentChanged = vi.fn();
const stopListening = onConsentChange(consentChanged);

beforeEach(() => {
  observe.mockReset();
  consentChanged.mockReset();
  vi.stubGlobal("ResizeObserver", class {
    constructor(fn: () => void) { resized = fn; }
    observe = observe;
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => height);
  document.body.innerHTML = "<div id='cookie-banner'></div><div id='app'></div>";
  document.documentElement.setAttribute("data-consent-pending", "");
  root = createRoot(document.querySelector("#app")!);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  stopListening();
});

it("releases the reserved strip when the notice is hidden after it opened, without granting consent", async () => {
  height = 152;
  await act(async () => root.render(<CookieBanner />));
  expect(isConsentPending()).toBe(true);
  expect(observe).toHaveBeenCalledWith(document.querySelector("#cookie-banner .cm"));

  height = 0;
  resized();
  expect(isConsentPending()).toBe(false);
  expect(consentChanged).not.toHaveBeenCalled();
  expect(hasAnalyticsConsent()).toBe(false);
});
