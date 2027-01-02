// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CompareContent } from "../CompareContent";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isSignedIn: false }) }));
vi.mock("@/components/layout/PageFooter", () => ({ PageFooter: () => null }));

const TEAM = "Incineroar @ Sitrus Berry\nAbility: Intimidate\n- Fake Out";
let root: Root;
let container: HTMLElement;

const type = (id: string, value: string) => act(async () => {
  const box = container.querySelector<HTMLTextAreaElement>(id)!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, value);
  box.dispatchEvent(new Event("input", { bubbles: true }));
});
const compare = async () => {
  await act(async () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Compare teams")!.click());
  await act(async () => { await vi.dynamicImportSettled(); });
};
const alertText = () => container.querySelector("[role=alert]")?.textContent;

beforeEach(async () => {
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<CompareContent />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it("names the box that has no readable Pokémon, and compares after it is corrected", async () => {
  await type("#compare-team-a", TEAM);
  await type("#compare-team-b", "hello world");
  await compare();
  expect(alertText()).toContain("Team B has no Pokémon we can read.");

  await type("#compare-team-b", TEAM);
  expect(alertText()).toBeUndefined();
  await compare();
  expect(container.textContent).toContain("Shared Pokémon (1)");
});

it("fetches a team link and compares it", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ paste: TEAM }));
  await type("#compare-team-a", "https://pokemonvgcteamreport.com/s/AbCdEfGh");
  await type("#compare-team-b", TEAM);
  await compare();
  expect(alertText()).toBeUndefined();
  expect(container.textContent).toContain("Shared Pokémon (1)");
});

it("keeps a correction that is typed while a comparison still loads", async () => {
  let answer!: (response: Response) => void;
  vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => { answer = resolve; }));
  await type("#compare-team-a", "https://pokemonvgcteamreport.com/s/AbCdEfGh");
  await type("#compare-team-b", TEAM);
  await compare();
  const corrected = TEAM.replace("Fake Out", "Knock Off");
  await type("#compare-team-b", corrected);
  await act(async () => answer(Response.json({ paste: TEAM })));
  expect(container.querySelector<HTMLTextAreaElement>("#compare-team-b")?.value).toBe(corrected);
  expect([...container.querySelectorAll("button")].find((b) => b.textContent === "Compare teams")?.disabled).toBe(false);
});
