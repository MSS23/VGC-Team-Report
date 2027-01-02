// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Exercise the real report loader, settings menu and reader controls without
// waiting on slide bundles or the print exporter's image downloads in jsdom.
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/hooks/useBrowserPrint", () => ({
  PRINT_WAIT_MS: 1500,
  useBrowserPrint: () => ({ printReady: true, PrintableReport: null, browserPrinting: false }),
}));

vi.mock("@clerk/nextjs", () => {
  const Child = ({ children }: { children?: ReactNode }) => children ?? null;
  return {
    SignInButton: Child, SignUpButton: Child, Show: () => null, UserButton: () => null,
    useAuth: () => ({ isLoaded: true, isSignedIn: false, userId: null }),
    useUser: () => ({ isLoaded: true, isSignedIn: false, user: null }),
    useClerk: () => ({}),
  };
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/s/abcd1234",
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import HomePageClient from "@/components/home/HomePageClient";
import { I18nProvider } from "@/lib/i18n";

let container: HTMLDivElement;
let root: Root;
const text = () => container.textContent!;
const button = (name: string) => [...container.querySelectorAll("button")].find((el) => el.textContent?.trim() === name);
const until = (check: () => void) => vi.waitFor(async () => { await act(async () => {}); check(); }, { timeout: 5000 });

beforeAll(async () => {
  await Promise.all([
    import("@/lib/sharing/url-codec.schemas"),
    import("@/lib/analysis/analyze-team"),
    import("@/lib/analysis/detect-archetype"),
    import("@/lib/analysis/detect-regulation"),
  ]);
}, 90_000);

async function open(share: () => Response) {
  vi.stubGlobal("fetch", async (url: string) => String(url) === "/api/share/abcd1234" ? share() : new Response(null, { status: 404 }));
  await act(async () => root.render(<I18nProvider><HomePageClient preview={null} tournamentTeams={null} steps={null} about={null} /></I18nProvider>));
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("scrollTo", vi.fn());
  history.replaceState(null, "", "/s/abcd1234");
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  const Observer = class { observe() {} unobserve() {} disconnect() {} };
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("IntersectionObserver", Observer);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it("a report that does not load says it may be private, and offers another try", async () => {
  await open(() => new Response(null, { status: 404 }));
  await until(() => expect(text()).toContain("may be private, or the connection failed"));
  expect(text()).not.toContain("corrupted");
  expect(button("Try Again")).toBeDefined();
  expect(button("Sign in")).toBeDefined();
});

// The fork API answers 403 for a report that is not public.
it.each([[true, false], [false, true]])("with isPublic %s, a reader who leaves presentation mode is offered a copy only of a public report", async (_isPublic, _isUnlisted) => {
  await open(() => Response.json({ paste: "Incineroar @ Sitrus Berry\n- Fake Out", notes: {}, matchupPlans: [], _version: 1, _isPublic, _isUnlisted }));
  await until(() => expect(container.querySelector("button[aria-label='Settings']")).not.toBeNull());
  await act(async () => container.querySelector<HTMLButtonElement>("button[aria-label='Settings']")!.click());
  await act(async () => button("Exit presentation")!.click());
  await until(() => expect(text()).toContain("Comments are"));
  expect(text().includes("Duplicate it to your account")).toBe(_isPublic);
});
