// @vitest-environment jsdom
import { act } from "react";
import { expect, it } from "vitest";
import { usePresentationMode } from "../usePresentationMode";
import { renderHook } from "./render-hook";

it("gives the next page its site header back when a presenting report unmounts", () => {
  const report = renderHook(usePresentationMode);
  const marked = () => document.documentElement.hasAttribute("data-presentation-mode");
  act(() => report.current.setPresentationMode(true));
  expect(marked()).toBe(true);
  act(() => report.current.setPresentationMode(false));
  expect(marked()).toBe(false);
  act(() => report.current.setPresentationMode(true));
  report.unmount();
  expect(marked()).toBe(false);
});
