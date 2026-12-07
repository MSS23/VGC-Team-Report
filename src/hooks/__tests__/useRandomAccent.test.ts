// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useRandomAccent } from "@/hooks/useRandomAccent";

const { applyRandomAccent } = vi.hoisted(() => ({ applyRandomAccent: vi.fn() }));
vi.mock("@/lib/utils/random-accent", () => ({ applyRandomAccent }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe({ deps }: { deps: unknown[] }) {
  useRandomAccent(...deps);
  return null;
}

function mount(deps: unknown[]) {
  const root = createRoot(document.createElement("div"));
  act(() => root.render(createElement(Probe, { deps })));
  return {
    rerender: (next: unknown[]) => act(() => root.render(createElement(Probe, { deps: next }))),
    unmount: () => act(() => root.unmount()),
  };
}

afterEach(() => applyRandomAccent.mockClear());

describe("useRandomAccent", () => {
  it("applies once after mount and never again without deps", () => {
    const view = mount([]);
    expect(applyRandomAccent).toHaveBeenCalledTimes(1);
    view.rerender([]);
    view.unmount();
    expect(applyRandomAccent).toHaveBeenCalledTimes(1);
  });

  it("re-rolls when a passed value changes, like the [posthog] effects", () => {
    const a = {};
    const view = mount([a]);
    view.rerender([a]);
    expect(applyRandomAccent).toHaveBeenCalledTimes(1);
    view.rerender([{}]);
    expect(applyRandomAccent).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  // VGC-366: `posthog` is a deferred import, so it arrives as undefined and
  // only later becomes an object. Call sites that listed it as a dependency
  // re-rolled the palette at that moment, which users saw as the accent
  // colour flashing to a different one shortly after the page loaded.
  it("re-rolls when a deferred dependency like posthog resolves — why call sites must not pass it", () => {
    const view = mount([undefined]);
    expect(applyRandomAccent).toHaveBeenCalledTimes(1);

    // The deferred import resolves: same conceptual value, new identity.
    view.rerender([{ capture: () => {} }]);
    expect(applyRandomAccent).toHaveBeenCalledTimes(2);
    view.unmount();

    // With no dependency, resolution cannot re-roll it.
    applyRandomAccent.mockClear();
    const fixed = mount([]);
    fixed.rerender([]);
    expect(applyRandomAccent).toHaveBeenCalledTimes(1);
    fixed.unmount();
  });
});

/**
 * VGC-366 call-site guard. The hook re-rolling on a dependency change is
 * correct behaviour; the bug was pages passing `posthog` into it. Scoped to
 * the two call sites fixed here — ExploreContent and ChampionsContent are
 * fixed in a separate change and are deliberately not asserted yet.
 */
describe("useRandomAccent call sites (VGC-366)", () => {
  const FIXED_CALL_SITES = [
    "src/components/social/CreatorProfile.tsx",
    "src/app/tournaments/TournamentsContent.tsx",
  ];

  it.each(FIXED_CALL_SITES)("%s does not pass posthog to useRandomAccent", (file) => {
    const source = readFileSync(resolve(process.cwd(), file), "utf-8");
    const calls = source.match(/useRandomAccent\([^)]*\)/g) ?? [];

    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      expect(call).not.toContain("posthog");
    }
  });
});
