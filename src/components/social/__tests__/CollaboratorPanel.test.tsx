// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CollaboratorPanel } from "../CollaboratorPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let viewer = "owner";
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ userId: viewer }) }));

const misty = { id: "misty", name: "Misty", imageUrl: "https://example.com/m.png" };
let root: Root;
let container: HTMLElement;
let list: () => Response;
let search: () => Response;

const button = (label: string) => [...container.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label))!;
const open = async () => {
  await act(async () => root.render(<CollaboratorPanel shareId="abcd1234" />));
  await act(async () => button("Manage Access").click());
};
const searchFor = async (text: string) => {
  const input = container.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => vi.advanceTimersByTimeAsync(400));
};

beforeEach(() => {
  vi.useFakeTimers();
  viewer = "owner";
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  list = () => Response.json({ ownerId: "owner", collaborators: [] });
  search = () => Response.json({ users: [misty] });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    url.startsWith("/api/user/search") ? search()
      : init?.method === "POST" ? Response.json({ success: true, collaborator: { userId: "misty", name: "Misty" } })
        : list());
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("shows a new invite as pending, not as access", async () => {
  await open();
  await searchFor("misty");
  await act(async () => button("Add").click());
  expect(container.textContent).toContain("Pending");
  expect(container.textContent).toContain("Invite sent");
  expect(container.textContent).not.toContain("Can edit");
  await searchFor("misty");
  expect(container.querySelector("[role=status]")?.textContent).toBe("Everyone who matches already has access or an invite.");
});

it("does not call a failed load an empty list, and loads again on request", async () => {
  list = () => Response.json({ error: "Failed" }, { status: 500 });
  await open();
  expect(container.querySelector("[role=alert]")?.textContent).toContain("Could not load who has access.");
  expect(container.textContent).not.toContain("No collaborators yet");
  list = () => Response.json({ ownerId: "owner", collaborators: [] });
  await act(async () => button("Try Again").click());
  expect(container.textContent).toContain("No collaborators yet");
});

it("tells a search without a match from a failed search", async () => {
  await open();
  search = () => Response.json({ users: [] });
  await searchFor("nobody");
  expect(container.querySelector("[role=status]")?.textContent).toBe("No account found. Search by username or name, not email.");
  search = () => Response.json({ error: "Failed" }, { status: 500 });
  await searchFor("nobody2");
  expect(container.querySelector("[role=status]")?.textContent).toBe("Could not search for accounts. Try again.");
});

it("says You only to the owner", async () => {
  await open();
  const names = () => [...container.querySelectorAll("span")].map((s) => s.textContent);
  expect(names()).toContain("You");
  act(() => root.unmount());
  root = createRoot(container);
  viewer = "misty";
  await open();
  expect(names()).toContain("Owner");
  expect(names()).not.toContain("You");
});
