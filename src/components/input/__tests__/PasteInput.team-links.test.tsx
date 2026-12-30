// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PasteInput } from "../PasteInput";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const URL_INPUT = "https://pokebin.com/0123456789abcdef";
const TEAM = "Incineroar @ Sitrus Berry\nAbility: Intimidate\n- Fake Out";

let container: HTMLDivElement;
let root: Root;
let answer: () => Response;
const fetchMock = vi.fn(async (url: string) => (url.startsWith("/api/pokebin") ? answer() : new Response("{}")));
const onAnalyze = vi.fn();

function Harness() {
  const [paste, setPaste] = useState("");
  return (
    <PasteInput preview={null} tournamentTeams={null} steps={null} about={null} paste={paste} onPasteChange={setPaste} onAnalyze={onAnalyze} />
  );
}

beforeEach(async () => {
  fetchMock.mockClear();
  onAnalyze.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<Harness />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const textarea = () => container.querySelector("textarea")!;

async function pasteLinkAndFetch() {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(textarea(), URL_INPUT);
    textarea().dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect([...container.querySelectorAll("span")].some((el) => el.textContent === "PokeBin")).toBe(true);
  const button = [...container.querySelectorAll("button")].find((el) => el.textContent?.includes("Fetch & Analyze"))!;
  await act(async () => button.click());
}

it("a PokeBin link is fetched and its team imported", async () => {
  answer = () => Response.json({ paste: TEAM, title: "Rain" });
  await pasteLinkAndFetch();
  expect(fetchMock).toHaveBeenCalledWith(`/api/pokebin?url=${encodeURIComponent(URL_INPUT)}`);
  expect(textarea().value).toBe(TEAM);
  expect(onAnalyze).toHaveBeenCalledExactlyOnceWith(TEAM);
});

it("a PokeBin link that fails shows the server's message and keeps the link", async () => {
  answer = () => Response.json({ error: "This PokeBin paste is password-protected." }, { status: 422 });
  await pasteLinkAndFetch();
  expect(container.querySelector('[role="alert"]')?.textContent).toBe("This PokeBin paste is password-protected.");
  expect(textarea().value).toBe(URL_INPUT);
  expect(onAnalyze).not.toHaveBeenCalled();
});
