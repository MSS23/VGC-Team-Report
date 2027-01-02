// @vitest-environment jsdom
import { act, StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.setConfig({ testTimeout: 20_000 }); // it loads the whole report page

/** As Clerk: undefined while it loads, null for a signed-out visitor. */
const visitor = vi.hoisted(() => ({ userId: undefined as string | null | undefined }));
vi.mock("@clerk/nextjs", () => {
  const Child = ({ children }: { children?: ReactNode }) => children ?? null;
  const session = () => ({ isLoaded: visitor.userId !== undefined, isSignedIn: visitor.userId === undefined ? undefined : !!visitor.userId });
  return {
    SignInButton: Child, SignUpButton: Child, Show: () => null, UserButton: () => null,
    useAuth: () => ({ ...session(), userId: visitor.userId }),
    useUser: () => ({ ...session(), user: null }),
    useClerk: () => ({}),
  };
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import HomePageClient from "@/components/home/HomePageClient";
import { I18nProvider } from "@/lib/i18n";
import { STORAGE_KEYS, STORAGE_KEY_BUILDERS } from "@/lib/utils/safe-storage";

const [DRAFT, LOCAL] = ["Incineroar @ Sitrus Berry\n- Fake Out", "Pikachu @ Light Ball\n- Protect"];
const LOCAL_META = JSON.stringify({ roles: {}, summary: "Local summary" });
let container: HTMLDivElement;
let root: Root;
/** The requests for the draft, each with the account whose cookie it used. They wait for `answer`. */
let requests: { account: typeof visitor.userId; answer: (response?: Response) => Promise<void> }[];

const settle = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 50); }));
async function until(done: () => boolean) {
  for (let i = 0; i < 300 && !done(); i++) await act(() => new Promise<void>((resolve) => { setTimeout(resolve, 10); }));
  expect(done()).toBe(true);
}
const summary = () => container.querySelector<HTMLTextAreaElement>("textarea[aria-label='Team summary']");
const isOpen = (text: string) => summary()?.value === text;

/** Renders the page for this account. Called again, it is the same page after a change in Clerk. */
async function as(userId: typeof visitor.userId, strict = false) {
  visitor.userId = userId;
  const page = <I18nProvider><HomePageClient preview={null} tournamentTeams={null} steps={null} about={null} /></I18nProvider>;
  await act(async () => root.render(strict ? <StrictMode>{page}</StrictMode> : page));
  await settle();
}
const answerAll = async () => { for (const request of requests) await request.answer(); };
function storeLocalTeam(owner?: string) {
  localStorage.setItem(STORAGE_KEYS.teamPaste, LOCAL);
  localStorage.setItem(STORAGE_KEYS.teamPasteSource, "user");
  localStorage.setItem(STORAGE_KEYS.teamPasteSavedAt, String(Date.now()));
  localStorage.setItem(STORAGE_KEY_BUILDERS.meta(["Pikachu"]), LOCAL_META);
  if (owner) localStorage.setItem(STORAGE_KEYS.teamOwner, owner);
}

beforeEach(async () => {
  await Promise.all([import("@/components/report/TeamReport"), import("@/lib/analysis/analyze-team")]);
  localStorage.clear();
  history.replaceState(null, "", "/?draft=draft-a");
  requests = [];
  vi.stubGlobal("fetch", (url: string) => {
    if (String(url) !== "/api/user/drafts?id=draft-a") return Promise.resolve(new Response(null, { status: 404 }));
    const account = visitor.userId;
    // The abort signal is ignored: an answer can already be on its way when the account changes.
    return new Promise<Response>((resolve) => {
      requests.push({
        account,
        answer: async (response) => {
          const drafts = account === "user_a" ? [{ id: "draft-a", data: { paste: DRAFT, teamSummary: "Draft summary", notes: {}, matchupPlans: [] } }] : [];
          resolve(response ?? Response.json({ drafts }));
          await settle();
        },
      });
    });
  });
  const Observer = class { observe() {} unobserve() {} disconnect() {} };
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("EventSource", class { addEventListener() {} close() {} });
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal("scrollTo", () => {});
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe.each([["", false], [" in Strict Mode", true]])("a draft from the dashboard%s", (_name, strict) => {
  it.each([["was ready at the start", false], ["answers later", true]])("opens when Clerk %s", async (_clerk, later) => {
    if (later) {
      await as(undefined, strict);
      expect(requests).toHaveLength(0);
    }
    await as("user_a", strict);
    await answerAll();
    await until(() => isOpen("Draft summary"));
    expect(location.search).toBe("");
  });

  it.each([["an owner", "user_a"], ["no owner", undefined]])("replaces a stored team with %s, and both keep their own fields", async (_owner, owner) => {
    storeLocalTeam(owner);
    await as(undefined, strict);
    await as("user_a", strict);
    await until(() => isOpen("Local summary"));
    await answerAll();
    await until(() => isOpen("Draft summary"));
    expect(localStorage.getItem(STORAGE_KEYS.teamPaste)).toBe(DRAFT);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY_BUILDERS.meta(["Pikachu"]))!)).toMatchObject(JSON.parse(LOCAL_META));
    expect(container.textContent).not.toContain("Your team is restored");
  });

  it("opens once, so a later answer does not undo an edit", async () => {
    await as("user_a", strict);
    await requests.at(-1)!.answer();
    await until(() => isOpen("Draft summary"));
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(summary(), "Edited");
      summary()!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await answerAll();
    await as("user_a", strict);
    expect(isOpen("Edited")).toBe(true);
    expect(requests).toHaveLength(strict ? 2 : 1);
  });
});

// Regression: the draft of the last account opened in the page of the next one.
describe("a draft of another account", () => {
  it.each([["another account", "user_b"], ["a signed-out visitor", null]])("does not open for %s", async (_name, next) => {
    await as("user_a");
    await as(next);
    await answerAll();
    await settle();
    expect(requests.map((request) => request.account)).toEqual(next ? ["user_a", "user_b"] : ["user_a"]);
    expect(summary()).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.teamPaste)).toBeNull();
  });

  it("is not asked for before Clerk says who is here", async () => {
    await as(undefined);
    expect(requests).toHaveLength(0);
    await as("user_b");
    expect(requests.map((request) => request.account)).toEqual(["user_b"]);
  });
});

it("asks for nothing when the visitor is signed out, and a later sign-in keeps the guest's team", async () => {
  storeLocalTeam();
  await as(undefined);
  await as(null);
  await until(() => isOpen("Local summary"));
  await as("user_a");
  expect(requests).toHaveLength(0);
  expect(isOpen("Local summary")).toBe(true);
});

it("keeps the stored team and does not ask again when the draft is not found", async () => {
  storeLocalTeam("user_a");
  await as("user_a");
  await requests[0].answer(new Response(null, { status: 404 }));
  await as("user_a");
  expect(isOpen("Local summary")).toBe(true);
  expect(requests).toHaveLength(1);
  expect(location.search).toBe("?draft=draft-a");
});
