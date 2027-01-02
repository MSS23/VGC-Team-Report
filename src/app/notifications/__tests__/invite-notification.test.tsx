// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { NotificationBell } from "@/components/ui/NotificationBell";
import { NotificationsContent } from "../NotificationsContent";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const MESSAGE = 'Ash invited you to collaborate on "Worlds"';
const rows = [
  { id: 7, type: "collab_invite", sourceShareId: "abcd1234", sourceUserName: "Ash", message: `${MESSAGE} — [View invite](/dashboard?tab=collab)`, read: false, createdAt: "2026-12-01T00:00:00Z" },
  { id: 8, type: "comment", sourceShareId: "efgh5678", sourceUserName: "Misty", message: "Misty commented", read: true, createdAt: "2026-12-01T00:00:00Z" },
];

it.each([
  ["bell", <NotificationBell key="bell" enabled />],
  ["page", <NotificationsContent key="page" />],
])("the %s sends an invite to the Shared tab, hides the old link text and marks it read", async (name, element) => {
  const patched: unknown[] = [];
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") patched.push(JSON.parse(init.body as string));
    return Response.json({ notifications: rows, unreadCount: 1, total: 2, hasMore: false });
  });
  const container = document.body.appendChild(document.createElement("div"));
  container.addEventListener("click", (e) => e.preventDefault());
  const root = createRoot(container);
  await act(async () => root.render(element));
  const bell = () => container.querySelector<HTMLButtonElement>("[aria-haspopup]")!;
  if (name === "bell") await act(async () => bell().click());

  const invite = container.querySelector<HTMLAnchorElement>('a[href="/dashboard?tab=collab"]')!;
  expect(invite.querySelector("p")!.textContent).toBe(MESSAGE);
  const comment = container.querySelector<HTMLAnchorElement>('a[href="/s/efgh5678"]')!;
  await act(async () => invite.click());
  expect(patched).toEqual([{ ids: [7] }]);
  if (name === "bell") expect(bell().getAttribute("aria-label")).toBe("Notifications");
  else {
    await act(async () => comment.click());
    expect(patched).toHaveLength(1);
    expect(container.textContent).not.toContain("unread");
  }
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
