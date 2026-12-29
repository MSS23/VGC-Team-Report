// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "./render-hook";

const route = vi.hoisted(() => ({ pathname: "/", search: "" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname, useSearchParams: () => new URLSearchParams(route.search) }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isLoaded: true, userId: null }) }));
import { useShareUrl } from "../useShareUrl";

beforeEach(() => vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 }))));
afterEach(() => vi.unstubAllGlobals());

// Regression (review 1): /s/A?s=B opened report B under the canonical and social tags of report A.
it.each([
  ["/s/aaaa1111", "s=bbbb2222", "aaaa1111"],
  ["/s/aaaa1111", "", "aaaa1111"],
  ["/", "s=bbbb2222", "bbbb2222"],
])("%s?%s opens %s", async (pathname, search, id) => {
  Object.assign(route, { pathname, search });
  window.history.replaceState({}, "", search ? `${pathname}?${search}` : pathname);
  renderHook(() => useShareUrl());
  await act(async () => {});
  expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([`/api/share/${id}`]);
  expect(window.location.pathname + window.location.search).toBe(`/s/${id}`);
});
