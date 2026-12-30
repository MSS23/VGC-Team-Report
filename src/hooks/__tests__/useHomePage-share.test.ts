// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "./render-hook";

/** The signed-in account and the query of the address. A test changes them while the page stays open. */
const visit = vi.hoisted(() => ({ userId: "user-1" as string | null, query: "" }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(visit.query), useRouter: () => ({ replace: () => {}, push: () => {} }), usePathname: () => "/" }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isLoaded: true, isSignedIn: !!visit.userId, userId: visit.userId }), useUser: () => ({ user: null }) }));
vi.mock("@/components/providers/PostHogProvider", () => ({ usePostHog: () => null }));

import { useHomePage } from "@/hooks/useHomePage";
import type { ShareableState } from "@/lib/sharing/url-codec";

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

const settle = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 30); }));
const teamOnScreen = () => page.current.analysis?.pokemon[0].parsed.species;

beforeEach(async () => {
  localStorage.clear();
  [posts, hold, copyLink] = [[], null, async () => {}];
  Object.assign(visit, { userId: "user-1", query: "" });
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
afterEach(() => { page.unmount(); vi.unstubAllGlobals(); window.history.replaceState({}, "", "/"); });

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
    act(() => page.current.setAllowComments(true));
    await act(async () => { await page.current.handleReshare(); });
    // The same report keeps its visibility when it is shared again.
    expect(posts.map((post) => [post.existingId, post.isPublic, post.isUnlisted])).toEqual([[undefined, false, true], ["report1", true, false], ["report1", true, false]]);

    await startB();
    expect(teamOnScreen()).toBe("Raichu");
    await share();
    expect(posts).toHaveLength(4);
    expect(posts[3]).toMatchObject({ state: { paste: TEAM_B, allowComments: false }, isPublic: false, isUnlisted: true });
    expect(posts[3].existingId).toBeUndefined();
    expect(visibility()).toEqual([false, true]);

    await showOnExplore();
    expect(posts[4]).toMatchObject({ existingId: "report4", isPublic: true, isUnlisted: false });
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
    act(() => page.current.setAllowComments(true));
    await act(async () => { await page.current.handleReshare(); });
    expect(posts.at(-1)).toMatchObject({ existingId: "report1", state: { allowComments: true }, isPublic: true, isUnlisted: false });

    for (const account of accounts) await switchTo(account);
    expect(visibility()).toEqual([false, true]);
    expect(page.current.lastShareResult).toBeNull(); // the share sheet of the other account
    await share();
    expect(posts).toHaveLength(4);
    expect(posts[3]).toMatchObject({ state: { allowComments: false }, isPublic: false, isUnlisted: true });
    expect(posts[3].existingId).toBeUndefined();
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
    act(() => { page.current.setAllowComments(false); page.current.setIsPublic(false); page.current.setIsUnlisted(true); });
    shared = { ...shared, _isOwner: false };
    await switchTo("user-2");
    await vi.waitFor(async () => { await settle(); expect(page.current.sessionShareId).toBe("abcd1234"); }, { timeout: 5000 });
    expect([...visibility(), page.current.allowComments, page.current.isOwner]).toEqual([true, false, true, false]);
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
