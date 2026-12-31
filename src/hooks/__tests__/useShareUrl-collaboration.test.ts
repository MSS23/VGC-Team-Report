// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "./render-hook";
vi.mock("next/navigation", () => ({ usePathname: () => "/", useSearchParams: () => new URLSearchParams("s=abcd1234") }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isLoaded: true, userId: "owner" }) }));
import { useShareUrl } from "../useShareUrl";
const state = { paste: "Pikachu\n- Protect", notes: {}, matchupPlans: [], creatorName: "Trainer" };
let hook: ReturnType<typeof renderHook<ReturnType<typeof useShareUrl>>>;
beforeEach(async () => {
  window.history.replaceState({}, "", "/?s=abcd1234");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...state, _editable: true, _isOwner: true, _isUnlisted: true, _isPublic: false, _editToken: "token", _version: 1 }))));
  // The fetch path `await import()`s the zod schemas before it validates the
  // body and seeds the conflict baseline (BUG-SHARE-BASELINE-ORDER). Resolve
  // that import here so the hook's own `import()` is served from the module
  // cache instead of paying a cold zod transform, then wait on the hook state
  // itself. Never sleep a fixed interval for it: that passes on a warm machine
  // and flakes on a loaded CI runner (VGC-360).
  await import("@/lib/sharing/url-codec.schemas");
  hook = renderHook(useShareUrl);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(hook.current.isSharedView || hook.current.decodeFailed).toBe(true);
  }, { timeout: 5000, interval: 10 });
});
afterEach(() => { hook.unmount(); vi.unstubAllGlobals(); });
it("preserves unsaved local edits when a newer remote version arrives", () => {
  const local = { ...state, teamSummary: "My local strategy" };
  const remote = { ...state, teamSummary: "Teammate strategy" };
  let accepted = true;
  act(() => { accepted = hook.current.receiveRemote(remote, 2, local); });
  expect(accepted).toBe(false);
  expect(hook.current.conflict?.state).toEqual(remote);
  expect(hook.current.getVersion()).toBe(1);
  act(() => { hook.current.resolveConflict("local"); });
  expect(hook.current.conflict).toBeNull();
  expect(hook.current.getVersion()).toBe(2);
});
it("accepts a remote update when local content is unchanged", () => {
  let accepted = false;
  act(() => { accepted = hook.current.receiveRemote({ ...state, teamSummary: "Remote" }, 2, state); });
  expect(accepted).toBe(true); expect(hook.current.conflict).toBeNull(); expect(hook.current.getVersion()).toBe(2);
});
it("does not mistake a device's default theme for unsaved report content", () => {
  let accepted = false;
  act(() => { accepted = hook.current.receiveRemote({ ...state, teamSummary: "Remote" }, 2, { ...state, genTheme: "gen9" }); });
  expect(accepted).toBe(true);
  expect(hook.current.conflict).toBeNull();
});
it("sends the loaded version, pauses after 409, and retries only after explicit resolution", async () => {
  const remote = { ...state, teamSummary: "Teammate" };
  vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ state: remote, version: 2, error: "Conflict" }), { status: 409 }));
  await act(async () => { await hook.current.autoSave({ ...state, teamSummary: "Mine" }); });
  expect(JSON.parse(vi.mocked(fetch).mock.calls.at(-1)![1]!.body as string).expectedVersion).toBe(1);
  const calls = vi.mocked(fetch).mock.calls.length;
  await act(async () => { await hook.current.autoSave(state); });
  expect(fetch).toHaveBeenCalledTimes(calls);
  act(() => { hook.current.resolveConflict("local"); });
  vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ version: 3 })));
  await act(async () => { await hook.current.autoSave({ ...state, teamSummary: "Mine" }); });
  expect(JSON.parse(vi.mocked(fetch).mock.calls.at(-1)![1]!.body as string).expectedVersion).toBe(2);
  expect(hook.current.getVersion()).toBe(3);
});
// Regression (review 1, P2): a reshare made an accepted collaborator look like the owner.
it.each([["an accepted collaborator", false], ["the owner", true]])("keeps the owner flag when %s reshares", async (_name, owner) => {
  hook.unmount();
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText: async () => {} } }));
  vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ ...state, _editable: true, _isOwner: owner, _isUnlisted: true, _isPublic: false, _editToken: "token", _version: 1 })));
  hook = renderHook(useShareUrl);
  await vi.waitFor(async () => { await act(async () => {}); expect(hook.current.sessionShareId).toBe("abcd1234"); }, { timeout: 5000, interval: 10 });
  vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ id: "abcd1234", editToken: "token", updated: true, version: 2 })));
  let result;
  await act(async () => { result = await hook.current.copyShareUrl(state, false, true); });
  expect(result).toEqual({ ok: true, version: 2 });
  expect(hook.current.lastShareResult?.updated).toBe(true);
  expect(hook.current.isOwner).toBe(owner);
});
