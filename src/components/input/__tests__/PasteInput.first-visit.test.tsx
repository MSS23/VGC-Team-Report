// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HomePageServer } from "@/components/home/HomePageServer";
import { CONSENT_PENDING_ATTR } from "@/lib/consent";
import { STORAGE_KEYS } from "@/lib/utils/safe-storage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
  useUser: () => ({ isLoaded: true, isSignedIn: false, user: null }),
  useClerk: () => ({}),
  SignInButton: ({ children }: { children: ReactNode }) => children,
  SignUpButton: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("next/dynamic", () => ({
  // Load dynamic components through React, so a rendered modal really mounts here.
  default: (load: () => Promise<{ default?: unknown }>) => {
    let Loaded: React.ComponentType | null = null;
    void load().then((m) => { Loaded = (m.default ?? m) as React.ComponentType; });
    return function Dynamic(props: object) { return Loaded ? <Loaded {...props} /> : null; };
  },
}));

let container: HTMLDivElement;
let root: Root;
const answerCookies = () => act(async () => document.documentElement.removeAttribute(CONSENT_PENDING_ATTR));
const modal = () => document.querySelector("[role='dialog']");
async function visit() {
  await act(async () => root.render(<HomePageServer />));
  await act(async () => { await vi.dynamicImportSettled(); });
}

beforeEach(() => {
  document.documentElement.setAttribute(CONSENT_PENDING_ATTR, ""); // what the head script does
  localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("scrollTo", vi.fn());
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it("never shows What's new on a first visit, even after the cookie answer and a remount", async () => {
  await visit();
  await answerCookies();
  expect(modal()).toBeNull();

  await act(async () => root.unmount());
  root = createRoot(container);
  await visit();
  expect(modal()).toBeNull();
});

it("shows a returning visitor What's new only after the cookie notice is answered", async () => {
  localStorage.setItem(STORAGE_KEYS.hasVisited, "1");
  await visit();
  expect(modal()).toBeNull();
  await answerCookies();
  expect(modal()).not.toBeNull();
});
