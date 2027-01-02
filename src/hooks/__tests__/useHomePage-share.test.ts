// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "./render-hook";

/** The signed-in account and the query of the address. A test changes them while the page stays open. */
const visit = vi.hoisted(() => ({ userId: "user-1" as string | null, query: "", clerkLoaded: true }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(visit.query), useRouter: () => ({ replace: () => {}, push: () => {} }), usePathname: () => "/" }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => (visit.clerkLoaded ? { isLoaded: true, isSignedIn: !!visit.userId, userId: visit.userId } : { isLoaded: false, isSignedIn: undefined, userId: undefined }), useUser: () => ({ user: null }) }));
vi.mock("@/components/providers/PostHogProvider", () => ({ usePostHog: () => null }));

import { useHomePage } from "@/hooks/useHomePage";
import type { ShareableState } from "@/lib/sharing/url-codec";
import { STORAGE_KEY_BUILDERS } from "@/lib/utils/safe-storage";
import { CHAMPIONS_SAMPLE_TEAMS } from "@/data/champions-sample-teams";

const [TEAM_A, TEAM_B] = ["Pikachu\n- Protect", "Raichu\n- Fake Out"];
const TAGS = { regulation: "Reg M-D" } as never;

interface SharePost { state: ShareableState; existingId?: string; expectedVersion?: number; isPublic?: boolean; isUnlisted?: boolean }
let posts: SharePost[];
let hold: Promise<void> | null;
let copyLink: () => Promise<void>;
/** What the server gives for the shared report /s/abcd1234. */
let shared: Record<string, unknown>;
let page: ReturnType<typeof renderHook<ReturnType<typeof useHomePage>>>;

beforeAll(async () => {
  await Promise.all([import("@/lib/sharing/url-codec.schemas"), import("@/lib/analysis/analyze-team"), import("@/lib/analysis/detect-archetype"), import("@/lib/analysis/detect-regulation")]);
});

const settle = () => act(async () => { await (vi.isFakeTimers() ? vi.advanceTimersByTimeAsync(30) : new Promise<void>((resolve) => { setTimeout(resolve, 30); })); });
const teamOnScreen = () => page.current.analysis?.pokemon[0].parsed.species;

beforeEach(async () => {
  localStorage.clear();
  [posts, hold, copyLink] = [[], null, async () => {}];
  Object.assign(visit, { userId: "user-1", query: "", clerkLoaded: true });
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText: () => copyLink() } }));
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/share/abcd1234") return { ok: true, status: 200, json: async () => shared };
    if (url !== "/api/share") return { ok: true, status: 200, json: async () => ({ id: "draft-1" }) };
    const post = JSON.parse(init!.body as string) as SharePost;
    posts.push(post);
    const id = post.existingId ?? `report${posts.length}`;
    await hold;
    return { ok: true, status: 200, json: async () => ({ id, editToken: `token-${id}`, updated: !!post.existingId, version: (post.expectedVersion ?? 0) + 1 }) };
  }));
  page = renderHook(useHomePage);
  await settle();
});
afterEach(() => { page.unmount(); vi.useRealTimers(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

const analyze = async (paste: string) => {
  act(() => page.current.setPaste(paste));
  act(() => page.current.handleAnalyze(paste));
  await settle();
  act(() => page.current.setCreatorName("Trainer"));
};
const share = async () => { act(() => { void page.current.handleShareClick(); }); await settle(); };
const showOnExplore = async () => { act(() => { void page.current.handleSetVisibility(true, false, TAGS); }); await settle(); };
const visibility = () => [page.current.isPublic, page.current.isUnlisted];

// Regression (review 1, P1): "Show this report on Explore" for one team also published the next team.
describe("the visibility of the next report", () => {
  const starts: [string, () => Promise<void>][] = [
    ["New Team", async () => { act(() => page.current.handleReset()); await analyze(TEAM_B); }],
    ["an import", async () => {
      act(() => page.current.importTeam({ paste: TEAM_B, notes: {}, matchupPlans: [], creatorName: "Trainer" } as unknown as ShareableState));
      await settle();
    }],
  ];

  it.each(starts)("is link-only after %s, until its own tap", async (_name, startB) => {
    await analyze(TEAM_A);
    await share();
    await showOnExplore();
    await act(async () => { await page.current.handleSetAllowComments(true); });
    await act(async () => { await page.current.handleReshare(); });
    // Only a new report and a tap on the visibility send one. The comments switch and a second share do not.
    expect(posts.map((post) => [post.existingId, post.isPublic, post.isUnlisted])).toEqual([[undefined, false, true], ["report1", true, false], ["report1", undefined, undefined], ["report1", undefined, undefined]]);

    await startB();
    expect(teamOnScreen()).toBe("Raichu");
    await share();
    expect(posts).toHaveLength(5);
    expect(posts[4]).toMatchObject({ state: { paste: TEAM_B, allowComments: false }, isPublic: false, isUnlisted: true });
    expect(posts[4].existingId).toBeUndefined();
    expect(visibility()).toEqual([false, true]);

    await showOnExplore();
    expect(posts[5]).toMatchObject({ existingId: "report5", isPublic: true, isUnlisted: false });
    expect(visibility()).toEqual([true, false]);
  });

  it.each([["share", share], ["visibility change", showOnExplore]])("does not change when a %s of the old report answers late", async (_name, lateSave) => {
    await analyze(TEAM_A);
    await share();
    await showOnExplore();
    // For the first case: a share of A that is still running must not make A the active report again.
    let release = () => {};
    hold = new Promise((resolve) => { release = resolve; });
    await lateSave();
    hold = null;

    act(() => page.current.handleReset());
    await analyze(TEAM_B);
    release();
    await settle();
    expect(page.current.sessionShareId).toBeNull();
    expect(visibility()).toEqual([false, true]);

    await share();
    expect(posts.at(-1)).toMatchObject({ state: { paste: TEAM_B }, isPublic: false, isUnlisted: true });
    expect(posts.at(-1)!.existingId).toBeUndefined();
    // Its next save must carry its own version, not that of the old report.
    await showOnExplore();
    expect(posts.at(-1)).toMatchObject({ existingId: `report${posts.length - 1}`, expectedVersion: 1, isPublic: true });
  });
});

const switchTo = async (userId: string | null) => { visit.userId = userId; page.rerender(); await settle(); };

// Regression (review 2, P1): the next account on the same open page published without its own tap.
describe("another account on the same open page", () => {
  it.each([["at once", ["user-2"]], ["after a sign-out", [null, "user-2"]]])("starts link-only and without comments, %s", async (_name, accounts) => {
    await analyze(TEAM_A);
    await share();
    await showOnExplore();
    await act(async () => { await page.current.handleSetAllowComments(true); });
    await act(async () => { await page.current.handleReshare(); });
    expect(posts.at(-1)).toMatchObject({ existingId: "report1", state: { allowComments: true } });

    for (const account of accounts) await switchTo(account);
    expect(visibility()).toEqual([false, true]);
    expect(page.current.lastShareResult).toBeNull(); // the share sheet of the other account
    expect(teamOnScreen()).toBeUndefined(); // and its team
    await analyze(TEAM_A);
    await share();
    expect(posts).toHaveLength(5);
    expect(posts[4]).toMatchObject({ state: { allowComments: false }, isPublic: false, isUnlisted: true });
    expect(posts[4].existingId).toBeUndefined();
  });

  it("can share when the share of the other account was still running", async () => {
    await analyze(TEAM_A);
    let release = () => {};
    hold = new Promise((resolve) => { release = resolve; });
    await share();
    hold = null;
    await switchTo("user-2");
    release();
    await settle();
    expect([page.current.shareStatus, page.current.sessionShareId]).toEqual(["idle", null]);
  });

  it("gets the visibility and comments of a shared report from its own fetch", async () => {
    page.unmount();
    visit.query = "s=abcd1234";
    shared = { paste: TEAM_A, notes: {}, matchupPlans: [], creatorName: "Trainer", allowComments: true, _editable: true, _isOwner: true, _isPublic: true, _isUnlisted: false, _editToken: "token", _version: 1 };
    vi.stubGlobal("EventSource", class { addEventListener() {} close() {} });
    page = renderHook(useHomePage);
    await vi.waitFor(async () => { await settle(); expect(page.current.sessionShareId).toBe("abcd1234"); }, { timeout: 5000 });
    expect([...visibility(), page.current.allowComments]).toEqual([true, false, true]);

    // The owner changes both. The server refuses, so the next account must see what is stored.
    await act(async () => { await page.current.handleSetAllowComments(false); page.current.setIsPublic(false); page.current.setIsUnlisted(true); });
    shared = { ...shared, _isOwner: false };
    await switchTo("user-2");
    await vi.waitFor(async () => { await settle(); expect(page.current.sessionShareId).toBe("abcd1234"); }, { timeout: 5000 });
    expect([...visibility(), page.current.allowComments, page.current.isOwner]).toEqual([true, false, true, false]);
  });
});

// Regression: after a sign-out the private report stayed on screen, because only its refetch failed.
it("takes a private report off the screen when its owner signs out", async () => {
  page.unmount();
  visit.query = "s=abcd1234";
  shared = { paste: TEAM_A, notes: { Pikachu: "secret" }, matchupPlans: [], creatorName: "Trainer", _editable: true, _isOwner: true, _isPublic: false, _isUnlisted: false, _editToken: "token", _version: 1 };
  vi.stubGlobal("EventSource", class { addEventListener() {} close() {} });
  page = renderHook(useHomePage);
  await vi.waitFor(async () => { await settle(); expect(teamOnScreen()).toBe("Pikachu"); }, { timeout: 5000 });

  vi.mocked(fetch).mockImplementation(async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response);
  await switchTo(null);
  expect([teamOnScreen(), page.current.sharedState, page.current.decodeFailed, page.current.paste]).toEqual([undefined, null, true, ""]);
});

// Regression: the next person on this browser got the team, notes and draft of the account before.
describe("the team in this browser", () => {
  const reopen = async (userId: string | null) => {
    page.unmount();
    visit.userId = userId;
    page = renderHook(useHomePage);
    await settle();
  };
  const teamKeys = () => Object.keys(localStorage).filter((key) => /paste|draft|notes|meta/.test(key));
  const writeTeam = async () => {
    await analyze(TEAM_A);
    act(() => page.current.setNote("Pikachu", "Lead with Fake Out"));
    await settle();
  };

  it.each([["another account", "user-2"], ["a guest", null]])("does not open for %s", async (_name, next) => {
    await writeTeam();
    expect(teamKeys().length).toBeGreaterThan(2);
    await reopen(next);
    expect(teamOnScreen()).toBeUndefined();
    expect(teamKeys()).toEqual([]);
    await analyze(TEAM_A);
    expect(page.current.notes.Pikachu ?? "").toBe("");
  });

  // Regression: the team of this browser waits for Clerk, and then replaced the draft that was opened meanwhile.
  it("does not replace a draft that opens while Clerk loads", async () => {
    await writeTeam();
    page.unmount();
    visit.clerkLoaded = false;
    page = renderHook(useHomePage);
    act(() => page.current.loadDraft({ paste: TEAM_B, notes: { Raichu: "from the draft" }, matchupPlans: [] } as unknown as ShareableState, "draft-b"));
    visit.clerkLoaded = true;
    page.rerender();
    await settle();
    expect([teamOnScreen(), page.current.notes.Raichu]).toEqual(["Raichu", "from the draft"]);
  });

  it("gives no hidden slides to a draft of the same Pokemon", async () => {
    localStorage.setItem(STORAGE_KEY_BUILDERS.hiddenSlides(["Pikachu"]), JSON.stringify(["speed-tiers"]));
    await writeTeam();
    expect(page.current.buildShareState().hiddenSlides).toEqual(["speed-tiers"]);
    act(() => page.current.loadDraft({ paste: TEAM_A, notes: {}, matchupPlans: [] } as unknown as ShareableState, "draft-a"));
    await settle();
    expect(page.current.buildShareState().hiddenSlides).toBeUndefined();
  });

  it("does not come back with Undo in a draft that replaced it", async () => {
    await writeTeam();
    await act(() => new Promise<void>((resolve) => { setTimeout(resolve, 600); })); // the undo snapshot
    act(() => page.current.loadDraft({ paste: TEAM_B, teamSummary: "Of the draft", notes: {}, matchupPlans: [] } as unknown as ShareableState, "draft-b"));
    await act(() => new Promise<void>((resolve) => { setTimeout(resolve, 600); }));
    act(() => page.current.handleUndo());
    await settle();
    expect([page.current.summary, page.current.notes.Pikachu ?? ""]).toEqual(["Of the draft", ""]);
  });

  it("does not come back with Undo for the next account on the same page", async () => {
    await writeTeam();
    await act(() => new Promise<void>((resolve) => { setTimeout(resolve, 600); })); // the undo snapshot
    act(() => page.current.setNote("Pikachu", "Changed"));
    await act(() => new Promise<void>((resolve) => { setTimeout(resolve, 600); }));
    await switchTo("user-2");
    await analyze(TEAM_A);
    act(() => page.current.handleUndo());
    await settle();
    expect(page.current.notes.Pikachu ?? "").toBe("");
  });

  it("opens again for the same account, and for a guest who signs in", async () => {
    await writeTeam();
    await reopen("user-1");
    expect([teamOnScreen(), page.current.notes.Pikachu]).toEqual(["Pikachu", "Lead with Fake Out"]);

    localStorage.clear();
    await reopen(null);
    await writeTeam();
    await switchTo("user-1");
    expect(teamOnScreen()).toBe("Pikachu");
    await reopen("user-1");
    expect([teamOnScreen(), page.current.notes.Pikachu]).toEqual(["Pikachu", "Lead with Fake Out"]);
  });
});

// Regression: the page showed its own choice, also when the server had stored another one.
describe("the visibility on screen", () => {
  const answer = (body: Record<string, unknown>, ok = true) =>
    vi.mocked(fetch).mockImplementationOnce(async () => ({ ok, status: ok ? 200 : 400, json: async () => body }) as Response);

  it("is that of the report that the account already had", async () => {
    await analyze(TEAM_A);
    answer({ id: "report9", editToken: "t", updated: true, version: 4, isPublic: false, isUnlisted: false });
    await share();
    expect(visibility()).toEqual([false, false]);
  });

  it("sends no waiting save after a conflict, until the author has chosen", async () => {
    await analyze(TEAM_A);
    await share();
    const sent = vi.mocked(fetch);
    sent.mockClear();
    sent.mockImplementationOnce(async () => ({ ok: false, status: 409, json: async () => ({ error: "Newer.", version: 7, state: { paste: TEAM_A, notes: {}, matchupPlans: [] } }) }) as Response);
    act(() => { void page.current.handleSetAllowComments(true); void page.current.handleReshare(); });
    await settle();
    expect(sent.mock.calls.filter(([url]) => url === "/api/share")).toHaveLength(1);
    expect(page.current.collaborationConflict?.version).toBe(7);
  });

  it("goes back to the last saved one when two quick changes end in a refusal", async () => {
    await analyze(TEAM_A);
    await share();
    const sent = vi.mocked(fetch);
    sent.mockClear();
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    sent.mockImplementationOnce(async () => { await held; return { ok: true, status: 200, json: async () => ({ version: 2, isPublic: false, isUnlisted: false }) } as Response; });
    answer({ version: 2, isPublic: false, isUnlisted: false }); // the comments switch, sent before the last choice
    answer({ error: "No." }, false);
    act(() => { void page.current.handleSetVisibility(false, false); });
    await settle();
    act(() => { void page.current.handleSetVisibility(true, false); });
    act(() => { void page.current.handleSetAllowComments(true); });
    await settle();
    const saves = () => sent.mock.calls.filter(([url]) => url === "/api/share").map(([, init]) => JSON.parse(init!.body as string) as SharePost);
    expect(saves()).toHaveLength(1); // the others wait, or the server refuses them as a conflict
    release();
    await settle();
    expect(saves().slice(1).map((post) => post.expectedVersion)).toEqual([2, 2]);
    expect(visibility()).toEqual([false, false]);
    expect(page.current.publishError).toBe("No.");
  });
});

// Regression (review 2, P2): a late clipboard answer ended "copying" of the next share, so its share sheet and offer never opened.
it.each([["works", false], ["fails", true]])("does not end the next share when the old link copy %s late", async (_name, fails) => {
  await analyze(TEAM_A);
  let finish = () => {};
  copyLink = () => new Promise((resolve, reject) => { finish = () => (fails ? reject(new Error("No focus")) : resolve()); });
  await share();
  copyLink = async () => {};

  act(() => page.current.handleReset());
  expect(page.current.shareStatus).toBe("idle");
  await analyze(TEAM_B);
  let release = () => {};
  hold = new Promise((resolve) => { release = resolve; });
  await share();
  finish();
  await settle();
  expect([page.current.shareStatus, page.current.publishError]).toEqual(["copying", null]);
  release();
  await settle();
  expect(page.current.shareStatus).toBe("copied");
  expect(page.current.lastShareResult?.publicUrl).toMatch(/report2$/);
});

// Regression: the first share turned the drafts off, but the report was not saved again until the next share.
describe("the autosave after a first share from the home page", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }); });
  const debounce = () => act(async () => { await vi.advanceTimersByTimeAsync(3100); });
  const note = (text: string) => act(() => page.current.setNote("Pikachu", text));
  /** A share that waits for its answer until the returned function runs. */
  const slowShare = async () => {
    let release = () => {};
    hold = new Promise((resolve) => { release = resolve; });
    await share();
    hold = null;
    return async () => { release(); await settle(); };
  };

  it("saves each edit once, without a visibility", async () => {
    await analyze(TEAM_A);
    await share();
    await debounce();
    expect(posts).toHaveLength(1); // nothing changed since the share

    note("Lead");
    await debounce();
    expect(posts).toHaveLength(2);
    expect(posts[1]).toMatchObject({ existingId: "report1", expectedVersion: 1, state: { paste: TEAM_A, notes: { Pikachu: "Lead" } } });
    expect(posts[1]).not.toHaveProperty("isPublic");
    expect(posts[1]).not.toHaveProperty("isUnlisted");
    expect(page.current.isEditingUnlocked).toBe(false);

    await debounce();
    note("Leads");
    note("Lead"); // back to what is saved
    await debounce();
    expect(posts).toHaveLength(2);
  });

  it("saves an edit that was made while the first share was running", async () => {
    await analyze(TEAM_A);
    const answer = await slowShare();
    note("Meanwhile");
    await debounce();
    expect(posts).toHaveLength(1);
    await answer();
    await debounce();
    expect(posts).toHaveLength(2);
    expect(posts[1]).toMatchObject({ existingId: "report1", state: { notes: { Pikachu: "Meanwhile" } } });
  });

  it("does not save again what a second share is saving", async () => {
    await analyze(TEAM_A);
    await share();
    note("Lead");
    const answer = await slowShare();
    await debounce();
    await answer();
    await debounce();
    expect(posts).toHaveLength(2);
  });

  it("goes on for an edited paste of the same team", async () => {
    await analyze(TEAM_A);
    await share();
    await analyze("Pikachu\n- Fake Out");
    await debounce();
    expect(posts.slice(1)).toMatchObject([{ existingId: "report1", state: { paste: "Pikachu\n- Fake Out" } }]);
  });

  const openDraft = async () => {
    act(() => page.current.loadDraft({ paste: TEAM_B, notes: {}, matchupPlans: [], creatorName: "Trainer" } as unknown as ShareableState, "draft-b"));
    await settle();
  };
  it.each([["another team", () => analyze(TEAM_B), false], ["another team during the first share", () => analyze(TEAM_B), true], ["a draft", openDraft, false]])("never puts %s in the report", async (_name, openB, pending) => {
    await analyze(TEAM_A);
    const answer = await slowShare();
    if (!pending) await answer();
    await openB();
    await answer();
    act(() => page.current.setNote("Raichu", "Edited"));
    await debounce();
    expect(teamOnScreen()).toBe("Raichu");
    expect(page.current.sessionShareId).toBeNull();
    expect(posts).toHaveLength(1);

    await share();
    expect(posts[1]).toMatchObject({ state: { paste: TEAM_B }, isPublic: false, isUnlisted: true });
    expect(posts[1].existingId).toBeUndefined();
  });

  const SIX = ["Pikachu", "Garchomp", "Incineroar", "Rillaboom", "Amoonguss", "Gengar"];
  const team = (...species: string[]) => species.map((name) => `${name}\n- Protect`).join("\n\n");

  // Regression: one common Pokemon was enough, so the next team went into the published report.
  it("leaves the report when most of its team is gone", async () => {
    await analyze(team(...SIX));
    await share();
    await analyze(team("Pikachu", "Ditto", "Mew", "Eevee", "Raichu", "Gyarados"));
    note("Of the next team");
    await debounce();
    expect(page.current.sessionShareId).toBeNull();
    expect(posts).toHaveLength(1);
  });

  it("leaves the report after many small changes too", async () => {
    await analyze(team(...SIX));
    await share();
    const next = ["Ditto", "Mew", "Eevee", "Raichu"];
    for (let n = 1; n <= 4; n++) await analyze(team(...next.slice(0, n), ...SIX.slice(n)));
    expect(page.current.sessionShareId).toBeNull();
    await share();
    expect(posts[1].existingId).toBeUndefined();
  });

  it("changes the visibility and comments of the saved team while another one is on screen", async () => {
    await analyze(team(...SIX));
    note("Published");
    await share();
    const changed = team(...SIX.slice(0, 5), "Ditto");
    await analyze(changed);
    await showOnExplore();
    act(() => { void page.current.handleSetAllowComments(true); });
    await settle();
    expect(posts.slice(1)).toMatchObject([
      { existingId: "report1", isPublic: true, state: { paste: team(...SIX), notes: { Pikachu: "Published" }, tags: posts[0].state.tags } },
      { existingId: "report1", state: { paste: team(...SIX), notes: { Pikachu: "Published" }, allowComments: true } },
    ]);
  });

  it("puts a team with another Pokemon in the report only when the author shares it", async () => {
    await analyze(team(...SIX));
    await share();
    await analyze(team(...SIX.slice(0, 5), "Ditto"));
    note("New plan");
    await debounce();
    expect(posts).toHaveLength(1);
    await share();
    expect(posts[1]).toMatchObject({ existingId: "report1", state: { notes: { Pikachu: "New plan" } } });
    note("Newer plan");
    await debounce();
    expect(posts).toHaveLength(3);
  });

  it("never saves a sample, also when it shares Pokemon with the report", async () => {
    const sample = CHAMPIONS_SAMPLE_TEAMS[0].paste;
    await analyze(sample.replace(/^- .*$/m, "- Protect"));
    await share();
    await analyze(sample);
    expect(page.current.isSampleTeam).toBe(true);
    await debounce();
    expect(posts).toHaveLength(1);
  });

  it.each([["a sign-out", null], ["a change of account", "user-2"]])("stops after %s", async (_name, next) => {
    await analyze(TEAM_A);
    await share();
    note("Not saved yet");
    await switchTo(next);
    await analyze(TEAM_A);
    note("Of the next person");
    await debounce();
    expect(posts).toHaveLength(1);
  });
});
