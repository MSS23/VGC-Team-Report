// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.setConfig({ testTimeout: 20_000 }); // it loads the whole report page

const visitor = vi.hoisted(() => ({ signedIn: false, path: "/s/abcd1234" }));
vi.mock("@clerk/nextjs", () => {
  const Child = ({ children }: { children?: ReactNode }) => children ?? null;
  return {
    SignInButton: ({ children, forceRedirectUrl }: { children?: ReactNode; forceRedirectUrl?: string }) => <span data-return-to={forceRedirectUrl}>{children}</span>,
    SignUpButton: Child, Show: () => null, UserButton: () => null,
    useAuth: () => ({ isLoaded: true, isSignedIn: visitor.signedIn, userId: visitor.signedIn ? "user_1" : null }),
    useUser: () => ({ isLoaded: true, isSignedIn: visitor.signedIn, user: null }),
    useClerk: () => ({}),
  };
});
vi.mock("next/navigation", () => ({
  usePathname: () => visitor.path,
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
// jsdom cannot run the decompression stream. No test here needs a link that decodes.
vi.mock("@/lib/sharing/url-codec", async (original) => ({ ...await original<object>(), decodeShareState: async () => null }));

import HomePageClient from "@/components/home/HomePageClient";
import { I18nProvider } from "@/lib/i18n";

const REPORT = { paste: "Incineroar @ Sitrus Berry\n- Fake Out", notes: {}, matchupPlans: [], _version: 1 };
let container: HTMLDivElement;
let root: Root;
const requests: string[] = [];
const text = () => container.textContent ?? "";
const settle = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 50); }));
async function until(done: () => boolean) {
  for (let i = 0; i < 300 && !done(); i++) await act(() => new Promise<void>((resolve) => { setTimeout(resolve, 10); }));
  expect(done()).toBe(true);
}
async function open(share: Response, signedIn: boolean, hash = "") {
  visitor.signedIn = signedIn;
  visitor.path = hash ? "/" : "/s/abcd1234";
  history.replaceState(null, "", visitor.path + hash);
  vi.stubGlobal("fetch", async (url: string) => {
    requests.push(String(url));
    return String(url) === "/api/share/abcd1234" ? share : new Response(null, { status: 404 });
  });
  await act(async () => root.render(<I18nProvider><HomePageClient preview={null} tournamentTeams={null} steps={null} about={null} /></I18nProvider>));
}
const openReport = async (fields: object, signedIn: boolean) => {
  await open(Response.json({ ...REPORT, ...fields }), signedIn);
  await until(() => !!container.querySelector("[data-walkthrough='pokemon-grid']"));
  await settle();
};

beforeEach(async () => {
  // The lazy parts are there at once, so a part that is missing was not asked for.
  await Promise.all([import("@/components/report/TeamReport"), import("@/components/social/CollaborationWorkspace")]);
  localStorage.clear();
  requests.length = 0;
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

// Regression: a teammate without access read that the link was corrupted or expired.
describe("a report that does not open", () => {
  const missing = () => new Response("{}", { status: 404 });

  it("asks a signed-out visitor to sign in, and comes back to this report", async () => {
    await open(missing(), false);
    await until(() => text().includes("This report isn't available"));
    expect(text()).toContain("If you were invited, sign in with that account.");
    expect(container.querySelector("[data-return-to]")?.textContent).toBe("Sign in");
    expect(container.querySelector("[data-return-to]")?.getAttribute("data-return-to")).toBe("/s/abcd1234");
    expect(text()).toContain("Build Your Own");
    expect(text()).not.toContain("corrupted");
  });

  it("sends a signed-in visitor to the invites", async () => {
    await open(missing(), true);
    await until(() => text().includes("This report isn't available"));
    expect(text()).toContain("If you were invited, accept the invite first.");
    expect(container.querySelector("a[href='/dashboard?tab=collab']")?.textContent).toBe("Check invites");
    expect(text()).not.toContain("Sign in");
  });

  it("still says that an old link with the team inside is corrupted", async () => {
    await open(missing(), false, "#data=broken");
    await until(() => text().includes("The link may be corrupted"));
    expect(text()).not.toContain("This report isn't available");
  });
});

it.each([
  ["a public report", { _isPublic: true, _isUnlisted: false }, true],
  ["a link-only report, which the fork API refuses", { _isPublic: false, _isUnlisted: true }, false],
])("Duplicate prompt on %s", async (_name, fields, shown) => {
  await openReport(fields, false);
  await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "F5" })); }); // leave presentation mode
  await settle();
  expect(text()).toContain("Comments are turned off"); // the section below the prompt is there
  expect(text().includes("Like this team?")).toBe(shown);
});

it.each([
  ["an owner without collaborators", { _isOwner: true, _collaborators: [] }, false],
  ["an owner with an accepted collaborator", { _isOwner: true, _collaborators: ["Jo"] }, true],
  ["a collaborator", { _isOwner: false, _collaborators: ["Jo"] }, true],
])("Team collaboration card for %s", async (_name, fields, shown) => {
  await openReport({ _editable: true, _editToken: "token", _isPublic: false, _isUnlisted: false, ...fields }, true);
  expect(!!container.querySelector("[aria-label='Team collaboration']")).toBe(shown);
  expect(requests.some((url) => url.startsWith("/api/collaboration/"))).toBe(shown);
});
