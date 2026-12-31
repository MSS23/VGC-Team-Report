// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.setConfig({ testTimeout: 20_000 }); // it loads the whole report page

// A file of the print chunk. Mocked after the report has its own copy, it holds up or breaks only the real `PdfExport`.
// `PdfExport` itself cannot be mocked: the hook asks for it twice at once, and vitest then gives the second one the real file.
const CHUNK_PART = "@/components/report/MatchupSheet";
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

const LOADING = "Loading shared team...";
const realTimeout = setTimeout;
/** Let real downloads and renders finish until `done`. The fake clock stands still. */
async function until(done: () => boolean) {
  for (let i = 0; i < 500 && !done(); i++) await act(() => new Promise<void>((resolve) => { realTimeout(resolve, 10); }));
  expect(done()).toBe(true);
}
const loading = () => container.textContent!.includes(LOADING);
const reportShown = () => !!container.querySelector("[data-walkthrough='pokemon-grid']")?.textContent?.includes("Incineroar");
let container: HTMLDivElement;
let root: Root;
const unhandled = vi.fn();

/** Open /s/abcd1234 with this print chunk, and stop when its team is analyzed and the chunk has been asked for. */
async function openReport(chunk: () => Promise<object>) {
  const { default: HomePageClient } = await import("@/components/home/HomePageClient");
  const { I18nProvider } = await import("@/lib/i18n");
  await import("@/components/report/TeamReport");
  const load = vi.fn(chunk);
  vi.doMock(CHUNK_PART, load);
  let answer!: (share: Response) => void;
  const share = new Promise<Response>((resolve) => { answer = resolve; });
  vi.stubGlobal("fetch", async (url: string) => String(url) === "/api/share/abcd1234" ? share : new Response(null, { status: 404 }));
  vi.useFakeTimers();
  await act(async () => root.render(<I18nProvider><HomePageClient preview={null} tournamentTeams={null} steps={null} about={null} /></I18nProvider>));
  expect(loading()).toBe(true);
  expect(reportShown()).toBe(false);
  answer(Response.json({ paste: "Incineroar @ Sitrus Berry\n- Fake Out", notes: {}, matchupPlans: [], _version: 1 }));
  await until(() => load.mock.calls.length > 0);
}

beforeEach(() => {
  vi.resetModules(); // no test finds the chunk loaded already
  unhandled.mockClear();
  process.on("unhandledRejection", unhandled);
  localStorage.clear();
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock(CHUNK_PART);
  process.off("unhandledRejection", unhandled);
  expect(unhandled).not.toHaveBeenCalled();
});

// Regression (critic pass 8): a print chunk that never came kept the loading screen up until a reload.
it("replaces the loading screen with the report at the deadline when the print chunk hangs", async () => {
  await openReport(() => new Promise(() => {}));
  await act(async () => { vi.advanceTimersByTime(1499); });
  expect(loading()).toBe(true);
  expect(reportShown()).toBe(false);

  await act(async () => { vi.advanceTimersByTime(1); });
  expect(loading()).toBe(false);
  await until(reportShown);
});

it("replaces the loading screen with the report at once when the print chunk fails", async () => {
  await openReport(() => { throw new Error("ChunkLoadError"); });
  await until(() => !loading()); // the fake clock has not moved, so this is not the deadline
  await until(reportShown);
});

const press = async (text: string) => {
  const button = [...container.querySelectorAll<HTMLElement>("button")].find((el) => el.getAttribute("aria-label") === text || el.textContent === text)!;
  await act(async () => button.click());
};
const exportAll = async () => { await press("Settings"); await press("Export All Slides"); };
const message = () => container.querySelector("[role=alert]")?.textContent ?? "";

// Regression (print gate review): Export All waited without an end or a word when the print chunk hung.
it("stops Export All at the deadline when the print chunk hangs, and the next click exports", async () => {
  const print = vi.fn();
  vi.stubGlobal("print", print);
  let arrive!: (part: object) => void;
  await openReport(() => new Promise((resolve) => { arrive = resolve; }));
  await act(async () => { vi.advanceTimersByTime(1500); });
  await until(reportShown);

  await exportAll();
  await act(async () => { vi.advanceTimersByTime(1499); });
  expect(message()).toBe("");
  await act(async () => { vi.advanceTimersByTime(1); });
  expect(message()).toContain("Couldn't export");

  const { printModule } = await import("@/lib/utils/print-module");
  arrive({ MatchupSheet: () => null });
  await until(() => !!printModule());
  await act(async () => { vi.advanceTimersByTime(10_000); });
  expect(print).not.toHaveBeenCalled(); // the late chunk prints nothing by itself

  await exportAll();
  expect(message()).toBe("");
  await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
  expect(print).toHaveBeenCalledOnce();
  expect(message()).toBe("");
});

it("stops Export All at once when the print chunk fails", async () => {
  await openReport(() => { throw new Error("ChunkLoadError"); });
  await until(reportShown);
  await exportAll();
  await until(() => message().includes("Couldn't export")); // the fake clock has not moved
});
