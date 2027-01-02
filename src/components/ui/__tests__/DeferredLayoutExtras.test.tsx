// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("next/dynamic", () => ({ default: (load: () => Promise<unknown>) => {
  const name = /\.(\w+)\)?\s*;?\s*\}?$/.exec(load.toString().trim())?.[1] ?? load.toString();
  return () => <i>{name}</i>;
} }));

import { DeferredLayoutExtras } from "@/components/ui/DeferredLayoutExtras";

it.each([["/", true], ["/s/abcd1234", true], ["/embedded", true], ["/embed/abcd1234", false]])("%s shows the cookie notice and the install prompt: %s", async (path, shown) => {
  pathname = path;
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => root.render(<DeferredLayoutExtras />));
  expect(container.innerHTML.includes("CookieBanner")).toBe(shown);
  expect(container.innerHTML.includes("InstallPrompt")).toBe(shown);
  expect(container.innerHTML).toContain("ChunkErrorReloader");
  await act(async () => root.unmount());
});
