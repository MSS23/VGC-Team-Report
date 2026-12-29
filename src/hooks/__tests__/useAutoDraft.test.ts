// @vitest-environment jsdom
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "./render-hook";
import { useAutoDraft } from "@/hooks/useAutoDraft";

const reportState = {
  paste: "Pikachu @ Light Ball\nAbility: Static\n- Protect",
  notes: {},
  matchupPlans: [],
};
const analysis = { pokemon: [{ parsed: { species: "Pikachu" } }] };

/** The draft id in the browser storage. A reload uses it for the paste that it was stored with. */
const storedId = () => JSON.parse(localStorage.getItem("vgc-draft-id") ?? "null")?.id ?? null;

function mount(onSaved?: () => void) {
  return renderHook(() => useAutoDraft({
    paste: reportState.paste,
    isSignedIn: true,
    analysis: analysis as never,
    isSampleTeam: false,
    isSharedView: false,
    buildShareState: () => reportState,
    onSaved,
  }));
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("useAutoDraft", () => {
  it("autosaves a new report and remembers its draft ID", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "draft-new" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const hook = mount();

    await act(async () => {
      vi.advanceTimersByTime(4000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    // VGC-267: in-session autosaves must NOT set keepalive — browsers cap
    // keepalive bodies at 64 KiB, which silently broke saves of large
    // reports. Only the exit flush (pagehide test below) uses keepalive.
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ keepalive: false });
    expect(hook.current.draftId).toBe("draft-new");
    expect(hook.current.status).toBe("saved");
    expect(storedId()).toBe("draft-new");
    hook.unmount();
  });

  // Regression (critic pass 3, review 3): a refused share left its length error on screen after the draft saved.
  it("reports a save that worked, and not one that failed", async () => {
    const onSaved = vi.fn();
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: false, json: async () => ({ error: "Failed" }) });
    vi.stubGlobal("fetch", fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ id: "draft-new" }) }));
    const hook = mount(onSaved);
    await act(async () => { await hook.current.saveDraft(); });
    expect(onSaved).not.toHaveBeenCalled();
    await act(async () => { await hook.current.saveDraft(); });
    expect(onSaved).toHaveBeenCalledTimes(1);
    hook.unmount();
  });

  // Regression (critic pass 4): the first save failed, so no id ever came back.
  it("sends no draft id first, then the id the server returned", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "draft-new" }) });
    vi.stubGlobal("fetch", fetchMock);
    const hook = mount();
    await act(async () => { await hook.current.saveDraft(); });
    await act(async () => { await hook.current.saveDraft(); });
    expect(fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).draftId)).toEqual([null, "draft-new"]);
    hook.unmount();
  });

  // A late answer must not give team A's draft to team B, or the next autosave overwrites A.
  it.each([
    ["cleared", null],
    ["replaced by a resumed draft", "draft-resumed"],
  ])("does not take the id of a save that finishes after the draft was %s", async (_name, next) => {
    let answer: (response: unknown) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => { answer = resolve; })));
    const hook = mount();
    let save: Promise<unknown> | undefined;
    act(() => { save = hook.current.saveDraft(); });
    act(() => { if (next) hook.current.setActiveDraft(next); else hook.current.clearDraft(); });
    await act(async () => { answer({ ok: true, json: async () => ({ id: "draft-of-team-a" }) }); await save; });
    expect(hook.current.draftId).toBe(next);
    expect(storedId()).toBe(next);
    hook.unmount();
  });

  /** Regressions (critic pass 4, review 1): a save that waited for another one took the draft id of the next team. */
  describe("a save that waits for a slower one", () => {
    const [PIKACHU, RAICHU] = ["Pikachu\n- Protect", "Raichu\n- Fake Out"];

    /** The page with one open team. Each request waits until the test answers it. */
    function page() {
      const sent: { paste: string; draftId: string | null; answer: (id: string | null) => Promise<void> }[] = [];
      vi.stubGlobal("fetch", vi.fn((_url: string, init: RequestInit) => new Promise((resolve) => {
        const { state, draftId } = JSON.parse(init.body as string);
        sent.push({ paste: state.paste, draftId, answer: (id) => act(async () => {
          resolve({ ok: id !== null, json: async () => (id ? { id } : { error: "Failed" }) });
          await vi.advanceTimersByTimeAsync(0);
        }) });
      })));
      const onSaved = vi.fn();
      let open: (paste: string) => void = () => {};
      const hook = renderHook(() => {
        const [team, setTeam] = useState({ paste: PIKACHU });
        open = (paste) => setTeam({ paste });
        return useAutoDraft({ paste: team.paste, isSignedIn: true, analysis: team as never, isSampleTeam: false, isSharedView: false, buildShareState: () => ({ ...reportState, paste: team.paste }), onSaved });
      });
      return {
        hook, sent, onSaved,
        save: () => act(async () => { void hook.current.saveDraft(); }),
        hideTab: () => act(async () => {
          vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
          document.dispatchEvent(new Event("visibilitychange"));
        }),
        switchTo: (paste: string, id: string | null) => act(async () => { hook.current.setActiveDraft(id); open(paste); }),
        bodies: () => sent.map(({ paste, draftId }) => [paste, draftId]),
      };
    }
    afterEach(() => vi.restoreAllMocks());

    it("is dropped when the user resumes another draft, and never writes into that draft", async () => {
      const { hook, sent, onSaved, save, hideTab, switchTo, bodies } = page();
      await save();
      await hideTab();
      await switchTo(RAICHU, "resumed-B");
      expect(hook.current.status).toBe("idle");
      await sent[0].answer("draft-A");
      expect(bodies()).toEqual([[PIKACHU, null]]);
      expect([hook.current.draftId, storedId(), hook.current.status]).toEqual(["resumed-B", "resumed-B", "idle"]);
      expect(onSaved).not.toHaveBeenCalled();

      await save();
      await sent[1].answer("resumed-B");
      expect(bodies()).toEqual([[PIKACHU, null], [RAICHU, "resumed-B"]]);
      expect(hook.current.status).toBe("saved");
      hook.unmount();
    });

    it("makes one draft of a new team when a manual save and a hidden tab both save it", async () => {
      const { hook, sent, save, hideTab, switchTo, bodies } = page();
      await save();
      await switchTo(RAICHU, null);
      await save();
      await hideTab();
      // Raichu does not wait for Pikachu, and its second save waits for its first.
      expect(bodies()).toEqual([[PIKACHU, null], [RAICHU, null]]);
      await sent[0].answer("draft-A");
      expect([hook.current.draftId, hook.current.status]).toEqual([null, "saving"]);
      await sent[1].answer("draft-B");
      expect(bodies()).toEqual([[PIKACHU, null], [RAICHU, null], [RAICHU, "draft-B"]]);
      await sent[2].answer("draft-B");
      expect([hook.current.draftId, storedId(), hook.current.status]).toEqual(["draft-B", "draft-B", "saved"]);
      hook.unmount();
    });

    it("sends every waiting save of one team in order, one at a time", async () => {
      const { hook, sent, save, hideTab, bodies } = page();
      await save();
      await save();
      await hideTab();
      expect(sent).toHaveLength(1);
      await sent[0].answer(null);
      expect(sent).toHaveLength(2);
      await sent[1].answer("draft-A");
      await sent[2].answer("draft-A");
      expect(bodies()).toEqual([[PIKACHU, null], [PIKACHU, null], [PIKACHU, "draft-A"]]);
      hook.unmount();
    });

    it("refuses a save from a screen that still shows the previous team", async () => {
      const { hook, sent, switchTo } = page();
      const { saveDraft } = hook.current;
      await switchTo(RAICHU, "resumed-B");
      await act(async () => { await saveDraft(); });
      expect(sent).toHaveLength(0);
      hook.unmount();
    });
  });

  /** Regressions (critic pass 4, review 2): the stored id was not tied to a team. */
  describe("the draft in the browser storage", () => {
    const store = (value: unknown) => localStorage.setItem("vgc-draft-id", typeof value === "string" ? value : JSON.stringify(value));
    const KEY = "11111111-1111-4111-8111-111111111111";
    const requests = () => vi.mocked(fetch).mock.calls.map(([, init]) => JSON.parse(init!.body as string));
    beforeEach(() => vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ id: "draft-1" }) }))));

    it("is resumed with its id and creation key for the paste it was stored with", async () => {
      const hook = mount();
      store({ key: KEY, id: "stored-1", paste: reportState.paste });
      act(() => hook.current.resumeStoredDraft(reportState.paste));
      await act(async () => { await hook.current.saveDraft(); });
      expect(requests()).toMatchObject([{ draftId: "stored-1", creationKey: KEY }]);
      hook.unmount();
    });

    it.each([
      ["the draft of another paste", { key: KEY, id: "stored-1", paste: "Raichu" }],
      ["the plain id of an older version", "stored-1"],
      ["a plain id that is also a number", "12345678"],
      ["broken text", "{"],
    ])("is not used when it holds %s", async (_name, value) => {
      const hook = mount();
      store(value);
      act(() => hook.current.resumeStoredDraft(reportState.paste));
      await act(async () => { await hook.current.saveDraft(); });
      const [{ draftId, creationKey }] = requests();
      expect(draftId).toBeNull();
      expect(creationKey).toMatch(/^[0-9a-f-]{36}$/);
      expect(creationKey).not.toBe(KEY);
      hook.unmount();
    });

    it("keeps one creation key for a team, and takes a new one for the next team", async () => {
      const hook = mount();
      await act(async () => { await hook.current.saveDraft(); });
      await act(async () => { await hook.current.saveDraft(); });
      act(() => hook.current.clearDraft());
      await act(async () => { await hook.current.saveDraft(); });
      const keys = requests().map((body) => body.creationKey);
      expect(keys[0]).toBe(keys[1]);
      expect(keys[2]).not.toBe(keys[0]);
      hook.unmount();
    });

    it("stays when an editor of another team saves or starts a new team", async () => {
      const hook = mount();
      const other = { key: KEY, id: "stored-1", paste: "Raichu" };
      store(other);
      await act(async () => { await hook.current.saveDraft(); });
      expect(JSON.parse(localStorage.getItem("vgc-draft-id")!)).toEqual(other);
      hook.unmount();

      const signedOut = renderHook(() => useAutoDraft({ paste: "", isSignedIn: false, analysis: null, isSampleTeam: false, isSharedView: false, buildShareState: () => reportState }));
      act(() => signedOut.current.clearDraft());
      expect(JSON.parse(localStorage.getItem("vgc-draft-id")!)).toEqual(other);
      signedOut.unmount();
    });
  });

  it("updates the draft the user explicitly resumed", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "draft-resumed", updated: true }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const hook = mount();

    act(() => hook.current.setActiveDraft("draft-resumed"));
    await act(async () => { await hook.current.saveDraft(); });

    const request = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(request.body as string)).toMatchObject({ draftId: "draft-resumed" });
    expect(hook.current.draftId).toBe("draft-resumed");
    hook.unmount();
  });

  it("surfaces a recoverable save error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: "Draft storage is unavailable" }),
    }));
    const hook = mount();

    let result: Awaited<ReturnType<typeof hook.current.saveDraft>> | undefined;
    await act(async () => { result = await hook.current.saveDraft(); });

    expect(result).toEqual({ ok: false, error: "Draft storage is unavailable" });
    expect(hook.current.status).toBe("error");
    expect(hook.current.error).toBe("Draft storage is unavailable");
    hook.unmount();
  });

  it("flushes a keepalive draft save when the page is being left", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "draft-exit" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const hook = mount();

    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ keepalive: true });
    hook.unmount();
  });
});
