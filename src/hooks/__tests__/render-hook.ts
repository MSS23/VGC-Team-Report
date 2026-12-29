import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";

// react's act() requires this flag to be set in a test environment.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * Minimal `renderHook` with no @testing-library dependency.
 *
 * Renders `useHook` inside a real React tree (under the jsdom environment) so
 * that hooks, refs, state, and effects all behave exactly as they do in the
 * app. `current` always reflects the latest render's return value.
 */
export function renderHook<T>(useHook: () => T): { current: T; rerender: () => void; unmount: () => void } {
  const container = document.createElement("div");
  const latest = {} as { value: T };
  let root!: Root;
  function Probe() {
    // eslint-disable-next-line react-hooks/immutability -- test probe hands the hook result out of the tree
    latest.value = useHook();
    return null;
  }
  act(() => {
    root = createRoot(container);
    root.render(createElement(Probe));
  });
  return {
    get current() {
      return latest.value;
    },
    rerender() {
      act(() => root.render(createElement(Probe)));
    },
    unmount() {
      act(() => root.unmount());
    },
  };
}
