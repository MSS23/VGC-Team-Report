// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "./render-hook";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isLoaded: true, userId: "u" }) }));
import { useShareUrl } from "../useShareUrl";

beforeEach(() => vi.stubGlobal("fetch", vi.fn(async () => Response.json({ id: "abcd1234", editToken: "token", updated: false, version: 1 }))));
afterEach(() => { vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, "clipboard"); });

// Regression: a refused clipboard turned a saved report into "Could not copy the share link", without the link.
it.each([
  ["refuses", () => Promise.reject(new Error("denied")), false],
  ["works", () => Promise.resolve(), true],
])("keeps the saved report and its link when the clipboard %s", async (_name, writeText, copied) => {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  const hook = renderHook(() => useShareUrl());
  let result: unknown;
  await act(async () => { result = await hook.current.copyShareUrl({ paste: "Incineroar" } as never); });
  expect(result).toEqual({ ok: true, version: 1 });
  expect(hook.current.lastShareResult).toEqual({ updated: false, publicUrl: `${window.location.origin}/s/abcd1234`, copied });
  hook.unmount();
});
