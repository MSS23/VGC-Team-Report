// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DashboardContent } from "../DashboardContent";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const user = { firstName: "Tester" };
vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({ user, isLoaded: true }),
  Show: ({ when, children }: { when: string; children: React.ReactNode }) => (when === "signed-in" ? children : null),
  SignInButton: () => null,
}));
vi.mock("@/components/layout/PageFooter", () => ({ PageFooter: () => null }));
vi.mock("@/components/match-tracker/MatchTracker", () => ({ MatchTracker: () => null }));
vi.mock("../DashboardSprite", () => ({ DashboardSprite: () => null }));

const EMPTY = "No collaboration invites yet.";
const invite = { id: "abcd1234", creatorName: "Ash", collabStatus: "pending", invitedAt: "2026-12-01T00:00:00Z" };
let root: Root;
let container: HTMLElement;
let collaborations: (init?: RequestInit) => Response;

const open = async (query: string) => {
  window.history.replaceState(null, "", `/dashboard${query}`);
  await act(async () => root.render(<DashboardContent />));
};
const button = (label: string) => [...container.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label))!;

beforeEach(() => {
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  collaborations = () => Response.json({ reports: [invite] });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    url === "/api/user/collaborations" ? collaborations(init) : Response.json({ drafts: [], reports: [], collections: [] }));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it("counts pending invites before the Shared tab is opened, and ignores an unknown tab", async () => {
  await open("?tab=nonsense");
  expect(container.textContent).toContain("No drafts yet.");
  expect(button("Shared").textContent).toBe("Shared1");
});

it("opens the tab in the address and shows an invite that has no team data", async () => {
  await open("?tab=collab");
  expect(container.querySelector("h3")?.textContent).toBe("Untitled team report");
  expect(container.textContent).toContain("by Ash");
  expect(button("Accept")).toBeTruthy();
});

it("says why an invite could not be accepted and keeps it pending", async () => {
  collaborations = (init) => init?.method === "POST"
    ? Response.json({ error: "No pending invite found" }, { status: 404 })
    : Response.json({ reports: [invite] });
  await open("?tab=collab");
  await act(async () => button("Accept").click());
  expect(container.querySelector("[role=alert]")?.textContent).toBe("No pending invite found");
  expect(button("Accept").disabled).toBe(false);
});

it("does not call a failed load an empty list, and loads again on request", async () => {
  collaborations = () => Response.json({ error: "Failed" }, { status: 500 });
  await open("?tab=collab");
  expect(container.textContent).toContain("Could not load this tab.");
  expect(container.textContent).not.toContain(EMPTY);
  collaborations = () => Response.json({ reports: [] });
  await act(async () => button("Try again").click());
  expect(container.textContent).toContain(EMPTY);
  expect(container.textContent).not.toContain("Could not load");
});

it("does not tell an author that there are no reports when the Reports tab fails to load", async () => {
  let status = 500;
  vi.stubGlobal("fetch", async (url: string) =>
    Response.json({ drafts: [], reports: [], collections: [] }, { status: url === "/api/user/reports" ? status : 200 }));
  await open("?tab=my");
  expect(container.querySelector("[role=alert]")?.textContent).toContain("Could not load this tab.");
  expect(container.textContent).not.toContain("No reports yet.");
  await act(async () => button("Drafts").click());
  expect(container.textContent).toContain("No drafts yet.");
  status = 200;
  await act(async () => button("Reports").click());
  expect(container.textContent).toContain("No reports yet.");
});
