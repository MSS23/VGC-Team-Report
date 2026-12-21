// @vitest-environment jsdom
/**
 * Regression tests for the worst type hole in the app: the `/api/share` 409
 * body's `state` was gated on truthiness alone before being handed to
 * `setConflict`, from where `resolveConflict("remote")` applies it over the
 * user's report and autosave writes it back to the database. `"x"`, `42` and
 * `[]` all passed that gate.
 *
 * The invariant these tests pin is the one the load path already states:
 * a conflict is only ever raised from a VALIDATED `ShareableState`. A body
 * that fails validation must leave local state untouched AND must not leave
 * the editor stuck on an unresolvable conflict.
 */
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "./render-hook";
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("s=abcd1234") }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isLoaded: true, userId: "owner" }) }));
import { useShareUrl } from "../useShareUrl";

const state = { paste: "Pikachu\n- Protect", notes: {}, matchupPlans: [], creatorName: "Trainer" };
let hook: ReturnType<typeof renderHook<ReturnType<typeof useShareUrl>>>;
let warn: ReturnType<typeof vi.spyOn>;

const conflictBody = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 409, headers: { "Content-Type": "application/json" } });

beforeEach(async () => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  window.history.replaceState({}, "", "/?s=abcd1234");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...state, _editable: true, _isOwner: true, _isUnlisted: true, _isPublic: false, _editToken: "token", _version: 1 }))));
  // Resolve the lazily imported zod schemas up front so the hook's own
  // `import()` is served from the module cache (see VGC-360 in the sibling
  // collaboration test) rather than timing out a cold transform.
  await import("@/lib/sharing/url-codec.schemas");
  hook = renderHook(useShareUrl);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(hook.current.isSharedView || hook.current.decodeFailed).toBe(true);
  }, { timeout: 5000, interval: 10 });
});
afterEach(() => { hook.unmount(); vi.unstubAllGlobals(); warn.mockRestore(); });

it.each([
  ["a bare string", "x"],
  ["a number", 42],
  ["an array", []],
  ["an object missing matchupPlans", { paste: "Pikachu", notes: {} }],
  ["an object with a malformed notes map", { paste: "Pikachu", notes: { "0": 42 }, matchupPlans: [] }],
])("refuses to raise a conflict from %s", async (_label, badState) => {
  vi.mocked(fetch).mockResolvedValue(conflictBody({ state: badState, version: 2, error: "Conflict" }));
  const result = await act(async () => hook.current.autoSave({ ...state, teamSummary: "Mine" }));

  // Nothing unvalidated reached the conflict slot, so nothing can be applied
  // over the user's report by resolveConflict("remote").
  expect(hook.current.conflict).toBeNull();
  expect(hook.current.getVersion()).toBe(1);
  // …and the save is still refused, with an instruction the user can act on
  // rather than a silent success or a dead "resolve the conflict" state.
  expect(result.ok).toBe(false);
  expect(result.status).toBe(409);
  expect(result.error).toMatch(/could not be read/i);
  expect(warn).toHaveBeenCalled();
});

it("refuses a conflict whose version is not an integer", async () => {
  vi.mocked(fetch).mockResolvedValue(conflictBody({ state, version: "latest" }));
  const result = await act(async () => hook.current.autoSave({ ...state, teamSummary: "Mine" }));
  expect(hook.current.conflict).toBeNull();
  expect(result.error).toMatch(/could not be read/i);
});

it("still raises the conflict for a valid remote state", async () => {
  const remote = { ...state, teamSummary: "Teammate" };
  vi.mocked(fetch).mockResolvedValue(conflictBody({ state: remote, version: 2, error: "A teammate saved a newer version." }));
  const result = await act(async () => hook.current.autoSave({ ...state, teamSummary: "Mine" }));

  expect(hook.current.conflict?.state.teamSummary).toBe("Teammate");
  expect(hook.current.conflict?.version).toBe(2);
  // The server's own message survives — the unreadable-conflict wording only
  // replaces it when there is genuinely nothing to resolve.
  expect(result.error).toBe("A teammate saved a newer version.");
  expect(warn).not.toHaveBeenCalled();
});

it("passes a 409 with no remote row through as a plain error", async () => {
  vi.mocked(fetch).mockResolvedValue(conflictBody({ error: "A teammate saved at the same time." }));
  const result = await act(async () => hook.current.autoSave({ ...state, teamSummary: "Mine" }));
  expect(hook.current.conflict).toBeNull();
  expect(result.error).toBe("A teammate saved at the same time.");
});

it("survives a non-JSON 409 body", async () => {
  vi.mocked(fetch).mockResolvedValue(new Response("<html>502</html>", { status: 409 }));
  const result = await act(async () => hook.current.autoSave({ ...state, teamSummary: "Mine" }));
  expect(hook.current.conflict).toBeNull();
  expect(result.ok).toBe(false);
  expect(result.error).toBe("Save failed (409)");
});
