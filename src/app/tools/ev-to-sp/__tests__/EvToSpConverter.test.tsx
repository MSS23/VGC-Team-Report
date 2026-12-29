// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EvToSpConverter } from "@/app/tools/ev-to-sp/EvToSpConverter";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
const writeText = vi.fn(async (_text: string) => {});

async function open(url: string) {
  window.history.replaceState(null, "", url);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<EvToSpConverter />));
}
const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(text))!;
const sp = () => [...container.querySelectorAll<HTMLInputElement>("input[id^='sp-']")].map((i) => Number(i.value));

beforeEach(() => {
  writeText.mockReset();
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

it("copies a spread line the report parser reads back as SP", async () => {
  await open("/tools/ev-to-sp");
  expect(button("Copy spread").disabled).toBe(true);
  await act(async () => button("Fast attacker").click());
  await act(async () => button("Copy spread").click());

  const line = writeText.mock.calls[0][0];
  const [hp, atk, , , , spe] = sp();
  const { pokemon } = parseShowdownPaste(`Garchomp @ Life Orb\nAbility: Rough Skin\n${line}\nJolly Nature\n- Earthquake`);
  expect(pokemon[0]).toMatchObject({ explicitSp: true, evs: { hp, atk, def: 0, spa: 0, spd: 0, spe } });
  expect(container.textContent).toContain("Spread copied.");
});

it("copies a share link that reopens the same spread", async () => {
  await open("/tools/ev-to-sp");
  await act(async () => button("Trimmed spread").click());
  const before = sp();
  await act(async () => button("Copy share link").click());
  const link = new URL(writeText.mock.calls[0][0]);
  await act(async () => root.unmount());
  container.remove();

  await open(link.pathname + link.search);
  expect(sp()).toEqual(before);
});

it.each(["1-2-3", "a-b-c-d-e-f", "999-0-0-0-0-0", ""])("ignores the malformed link value %j", async (value) => {
  await open(`/tools/ev-to-sp?sp=${value}`);
  expect(sp()).toEqual([0, 0, 0, 0, 0, 0]);
});

it("shows the text to copy by hand when the clipboard is blocked", async () => {
  await open("/tools/ev-to-sp?sp=2-32-0-0-0-32");
  writeText.mockRejectedValueOnce(new Error("denied"));
  await act(async () => button("Copy spread").click());
  expect(container.textContent).toContain("Copy this instead: SPs: 2 HP / 32 Atk / 32 Spe");
});
