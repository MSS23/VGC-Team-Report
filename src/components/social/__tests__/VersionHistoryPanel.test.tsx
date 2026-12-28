// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { VersionHistoryPanel } from "../VersionHistoryPanel";
import { PASTE_TOO_LONG } from "@/lib/sharing/paste-limit";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("says why a version cannot be restored", async () => {
  const version = { version: 1, createdAt: "2026-12-01T00:00:00Z", editorName: null, sections: [] };
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) =>
    init?.method === "POST"
      ? Response.json({ error: PASTE_TOO_LONG }, { status: 400 })
      : Response.json({ currentVersion: 2, versions: [version] }));
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => root.render(createElement(VersionHistoryPanel, { shareId: "abcd1234", open: true, onClose: () => {} })));
  const restore = [...container.querySelectorAll("button")].find((button) => button.textContent === "Restore");
  await act(async () => restore!.click());
  expect(container.querySelector("[role=alert]")?.textContent).toBe(PASTE_TOO_LONG);
  act(() => root.unmount());
  vi.unstubAllGlobals();
});
