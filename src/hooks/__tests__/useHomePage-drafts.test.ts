// @vitest-environment jsdom
import { act, createElement, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "./render-hook";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ replace: () => {}, push: () => {} }), usePathname: () => "/" }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isSignedIn: true, userId: "user-1" }), useUser: () => ({ user: null }) }));
vi.mock("@/components/providers/PostHogProvider", () => ({ usePostHog: () => null }));

import { useHomePage } from "@/hooks/useHomePage";
import { STORAGE_KEYS } from "@/lib/utils/safe-storage";
import type { ShareableState } from "@/lib/sharing/url-codec";

const [PIKACHU, RAICHU] = ["Pikachu\n- Protect", "Raichu\n- Fake Out"];
const nameOf = (paste: string) => paste.split("\n")[0];

/** The drafts on the server. It creates one row for each creation key, like the real route. */
let rows: Map<string, string>;
let sent: [string, string | null][];
let hold: Promise<void> | null;

// The page loads these in the background. Loaded once here, they are ready within a moment in each test.
beforeAll(async () => {
  await Promise.all([import("@/lib/analysis/analyze-team"), import("@/lib/analysis/detect-archetype"), import("@/lib/analysis/detect-regulation")]);
});

beforeEach(() => {
  localStorage.clear();
  [rows, sent, hold] = [new Map(), [], null];
  const ids = new Map<string, string>();
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    const { state, draftId, creationKey } = JSON.parse(init.body as string);
    sent.push([nameOf(state.paste), draftId]);
    const id = draftId ?? ids.get(creationKey) ?? `draft-${rows.size}`;
    if (creationKey) ids.set(creationKey, id);
    rows.set(id, nameOf(state.paste));
    await hold;
    return { ok: true, json: async () => ({ id }) };
  }));
});
/** Pages that are still open. */
const open = new Set<Page>();
afterEach(() => {
  open.forEach(close);
  vi.unstubAllGlobals();
});

const settle = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 30); }));
type Page = ReturnType<typeof renderHook<ReturnType<typeof useHomePage>>>;
const openPage = async () => { const page: Page = renderHook(useHomePage); open.add(page); await settle(); return page; };
const close = (page: Page) => { page.unmount(); open.delete(page); };
const analyze = async (page: Page, paste: string) => {
  act(() => page.current.setPaste(paste));
  act(() => page.current.handleAnalyze(paste));
  await settle();
  expect(teamOf(page)).toBe(nameOf(paste));
};
const save = async (page: Page) => { act(() => { void page.current.saveDraft(); }); await settle(); };
const teamOf = (page: Page) => page.current.analysis?.pokemon[0].parsed.species;

/** The next request waits until the returned function is called. */
const holdNext = () => {
  let release = () => {};
  hold = new Promise((resolve) => { release = resolve; });
  return async () => { release(); await settle(); };
};

/** Regressions (critic pass 4, review 2). The pages share one browser storage, as tabs and reloads do. */
describe("the draft after a reload", () => {
  it.each([["still open", false], ["closed", true]])("is not replaced by the late answer of another editor that is %s", async (_name, closed) => {
    rows.set("resumed-B", "Raichu");
    const first = await openPage();
    await analyze(first, PIKACHU);
    const answer = holdNext();
    await save(first);
    hold = null;

    const second = await openPage();
    act(() => second.current.loadDraft({ paste: RAICHU, notes: {}, matchupPlans: [] } as unknown as ShareableState, "resumed-B"));
    await settle();
    await save(second);
    if (closed) close(first);
    await answer();
    close(second);

    const reloaded = await openPage();
    expect(teamOf(reloaded)).toBe("Raichu");
    await save(reloaded);
    expect(sent.at(-1)).toEqual(["Raichu", "resumed-B"]);
    expect(Object.fromEntries(rows)).toEqual({ "resumed-B": "Raichu", "draft-1": "Pikachu" });
  });

  it("is one draft when the first save was still running as the page closed", async () => {
    const first = await openPage();
    await analyze(first, PIKACHU);
    const answer = holdNext();
    await act(async () => { window.dispatchEvent(new Event("pagehide")); });
    close(first);
    hold = null;

    const reloaded = await openPage();
    expect(teamOf(reloaded)).toBe("Pikachu");
    await save(reloaded);
    await answer();
    await save(reloaded);
    expect(sent).toHaveLength(3);
    expect(Object.fromEntries(rows)).toEqual({ "draft-0": "Pikachu" });
  });
});

/**
 * Regression: the page restores the last team of this browser while it opens a draft from the dashboard.
 * The restored team could be analyzed in between and take the summary and notes of the draft, and the
 * next autosave then stored the draft without them. The draft arrives here at each moment of the restore.
 * No act() here: it would join the renders, and the moment in between would not exist.
 */
describe("a draft that opens while the last team is still being restored", () => {
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  beforeEach(() => { env.IS_REACT_ACT_ENVIRONMENT = false; });
  afterEach(() => { env.IS_REACT_ACT_ENVIRONMENT = true; });
  const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

  it("keeps its summary and notes", async () => {
    const onScreen = new Set<string | undefined>();
    for (let steps = 1; steps <= 12; steps++) {
      localStorage.clear();
      for (const [key, value] of [[STORAGE_KEYS.teamPaste, PIKACHU], [STORAGE_KEYS.teamPasteSource, "user"], [STORAGE_KEYS.teamPasteSavedAt, String(Date.now())]]) localStorage.setItem(key, value);
      let page!: Page["current"];
      const root = createRoot(document.createElement("div"));
      root.render(createElement(function Probe() {
        const value = useHomePage();
        useEffect(() => { page = value; });
        return null;
      }));
      while (!page) await new Promise((resolve) => { setImmediate(resolve); });
      for (let i = 0; i < steps; i++) await new Promise((resolve) => { setImmediate(resolve); });

      onScreen.add(page.analysis?.pokemon[0].parsed.species);
      page.loadDraft({ paste: RAICHU, notes: { Raichu: "Lead" }, teamSummary: "Resumed team", matchupPlans: [] } as unknown as ShareableState, "resumed-B");
      // A busy computer needs longer than an idle one. The result must come, and then stay.
      for (const end = Date.now() + 3000; page.buildShareState().teamSummary !== "Resumed team" && Date.now() < end;) await wait(10);
      await wait(40);
      const { teamSummary, notes } = page.buildShareState();
      expect({ steps, team: page.analysis?.pokemon[0].parsed.species, teamSummary, notes }).toEqual({ steps, team: "Raichu", teamSummary: "Resumed team", notes: { Raichu: "Lead" } });
      root.unmount();
    }
    // Before and after the restored team was ready.
    expect(onScreen).toEqual(new Set([undefined, "Pikachu"]));
  });
});
