// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@clerk/nextjs", () => ({ SignInButton: ({ children }: { children: ReactNode }) => children }));

import { GuestShareDialog } from "@/components/home/GuestShareDialog";

let container: HTMLDivElement;
let root: Root;
const fetchMock = vi.fn();
const onClose = vi.fn();
const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent?.trim() === text)!;

beforeEach(async () => {
  onClose.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  // jsdom has no showModal or close.
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); this.dispatchEvent(new Event("close")); };
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<GuestShareDialog paste="Garchomp @ Life Orb" privateFields={[]} onClose={onClose} />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it("states the expiry and scope, and creates nothing until asked", () => {
  expect(container.textContent).toContain("It expires after 30 days.");
  expect(container.textContent).toContain("not your notes, calcs or matchup plans");
  expect(container.textContent).not.toContain("fields you hid");
  expect(fetchMock).not.toHaveBeenCalled();
});

it.each([
  ["on normal lines", "Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 252 Atk / 252 Spe\nJolly Nature\nIVs: 7 SpA\n- Earthquake"],
  ["split by Unicode separators", "Garchomp @\u2028\u2028Life Orb\nAbility: Rough Skin\nEVs:\u2028\u2028252 Atk /\u2028252 Spe\nJolly\u2028Nature\nIVs:\u2029\u20297 SpA\n- Earthquake"],
  ["split from a nickname that looks like a move", "- Ace (Garchomp) @\u2028\u2028Choice Band\nAbility: Rough Skin\n- Earthquake", "- Ace (Garchomp)"],
  ["below a nickname that looks like a spread", "252 HP (Garchomp) @\u2028Adamant\u2028Orb\nAbility: Rough Skin\nEVs: 252 Atk\n- Earthquake", "252 HP (Garchomp)"],
])("sends none of the fields the creator hid: %s", async (_name, paste, header = "Garchomp") => {
  await act(async () => root.render(<GuestShareDialog paste={paste} privateFields={["evs", "ivs", "nature", "item"]} onClose={onClose} />));
  expect(container.textContent).toContain("The fields you hid are left out.");
  fetchMock.mockResolvedValue(Response.json({ url: "/q/guest123" }));
  await act(async () => button("Create 30-day link").click());
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ paste: `${header}\nAbility: Rough Skin\n- Earthquake` });
});

it("creates the link through the existing guest endpoint and shows it", async () => {
  fetchMock.mockResolvedValue(Response.json({ url: "/q/guest123" }));
  await act(async () => button("Create 30-day link").click());
  expect(fetchMock).toHaveBeenCalledWith("/api/quick-share", expect.objectContaining({ method: "POST", body: JSON.stringify({ paste: "Garchomp @ Life Orb" }) }));
  expect(container.querySelector<HTMLAnchorElement>("a[href$='/q/guest123']")).not.toBeNull();
  // A second press would make a second link, so Copy takes over.
  expect(button("Create 30-day link")).toBeUndefined();
  expect(button("Copy link")).toBeDefined();
});

it("shows the server's own error, such as the rate limit", async () => {
  fetchMock.mockResolvedValue(Response.json({ error: "Too many requests" }, { status: 429 }));
  await act(async () => button("Create 30-day link").click());
  expect(container.querySelector("[role='alert']")?.textContent).toBe("Too many requests");
});

it("closes before sign-in opens, so the modal does not cover it", async () => {
  await act(async () => button("Sign in to save permanently").click());
  expect(onClose).toHaveBeenCalledOnce();
});
