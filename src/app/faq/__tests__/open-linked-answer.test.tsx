// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { OpenLinkedAnswer } from "../OpenLinkedAnswer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("opens the linked answer on arrival and when the address changes", () => {
  document.body.innerHTML = '<details id="a"></details><details id="b"></details><div id="root"></div>';
  const open = () => [...document.querySelectorAll("details[open]")].map((answer) => answer.id);
  window.location.hash = "#a";
  const root = createRoot(document.getElementById("root")!);
  act(() => root.render(<OpenLinkedAnswer />));
  expect(open()).toEqual(["a"]);
  window.location.hash = "#b";
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  expect(open()).toEqual(["a", "b"]);
  act(() => root.unmount());
});
