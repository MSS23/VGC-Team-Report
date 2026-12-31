// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";

const capture = vi.hoisted(() => vi.fn());
vi.mock("html2canvas-pro", () => ({ default: capture }));

import { OTSSheetModal } from "@/components/ui/OTSSheetModal";
import { teamToOpenSheet } from "@/lib/utils/export-paste";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  const { pokemon } = parseShowdownPaste("Raichu @ Life Orb\nAbility: Static\n- Protect");
  act(() => root.render(createElement(OTSSheetModal, { pokemon, teamName: "Rain", onClose: () => {} } as never)));
});
afterEach(() => { act(() => root.unmount()); document.body.replaceChildren(); });

/** The titles a reader sees in `within`. jsdom has no Tailwind, so `hidden` is read by class. */
const titles = (within: ParentNode) =>
  [...within.querySelectorAll("h2, p")].filter((el) => /^open team sheet$/i.test(el.textContent ?? "") && !el.closest(".hidden"));

it("shows its title once and uses it as the dialog's name", () => {
  const dialog = document.querySelector("[role=dialog]")!;
  expect(titles(dialog)).toHaveLength(1);
  expect(document.getElementById(dialog.getAttribute("aria-labelledby")!)?.textContent).toBe("Open Team Sheet");
});

it("names Tera only when the format has it", () => {
  const { pokemon } = parseShowdownPaste("Raichu @ Life Orb\nAbility: Static\nTera Type: Fire\n- Protect");
  const text = (regulation?: string) => {
    act(() => root.render(createElement(OTSSheetModal, { pokemon, regulation, onClose: () => {} } as never)));
    return document.querySelector("[role=dialog]")!.textContent;
  };
  expect(text("Reg I")).toMatch(/Ability · Tera · Moves.*Tera: Fire/);
  expect(text("Reg M-D")).not.toMatch(/Tera/);
  expect(teamToOpenSheet(pokemon, "Reg M-D")).not.toMatch(/Tera/);
  expect(teamToOpenSheet(pokemon, "Reg I")).toContain("Tera Type: Fire");
});

it("keeps the title and team name in the downloaded image", async () => {
  let image: HTMLElement | undefined;
  capture.mockImplementation(async (sheet: HTMLElement, options: { onclone: (doc: Document, el: HTMLElement) => void }) => {
    image = sheet.cloneNode(true) as HTMLElement;
    options.onclone(document, image);
    return { toDataURL: () => "data:," };
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  // jsdom loads no images, and a capture waits for them.
  vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(96);
  const button = [...document.querySelectorAll("button")].find((b) => /png/i.test(b.textContent ?? ""))!;
  await act(async () => { button.click(); });
  await vi.waitFor(() => expect(image).toBeDefined());
  expect(titles(image!)).toHaveLength(1);
  expect(image!.querySelector("[data-image-title]")!.textContent).toContain("Rain");
  expect(titles(document.querySelector("[role=dialog]")!)).toHaveLength(1);
});
