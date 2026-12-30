// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "./render-hook";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ replace: () => {}, push: () => {} }), usePathname: () => "/" }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isLoaded: true, isSignedIn: true, userId: "user-1" }), useUser: () => ({ user: null }) }));
vi.mock("@/components/providers/PostHogProvider", () => ({ usePostHog: () => null }));

import { useHomePage } from "@/hooks/useHomePage";
import type { ShareableState } from "@/lib/sharing/url-codec";

const [TEAM_A, TEAM_B] = ["Pikachu\n- Protect", "Raichu\n- Fake Out"];
const TAGS = { regulation: "Reg M-D" } as never;

interface SharePost { state: ShareableState; existingId?: string; expectedVersion?: number; isPublic?: boolean; isUnlisted?: boolean }
let posts: SharePost[];
let hold: Promise<void> | null;
let page: ReturnType<typeof renderHook<ReturnType<typeof useHomePage>>>;

beforeAll(async () => {
  await Promise.all([import("@/lib/analysis/analyze-team"), import("@/lib/analysis/detect-archetype"), import("@/lib/analysis/detect-regulation")]);
});

const settle = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 30); }));
const teamOnScreen = () => page.current.analysis?.pokemon[0].parsed.species;

beforeEach(async () => {
  localStorage.clear();
  [posts, hold] = [[], null];
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText: async () => {} } }));
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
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
afterEach(() => { page.unmount(); vi.unstubAllGlobals(); });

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
