// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "./render-hook";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";

const CHUNK = "@/components/ui/PdfExport";
const analysis = analyzeTeam(parseShowdownPaste("Incineroar @ Sitrus Berry\n- Fake Out"));
const notShiny = () => false;
const realTimeout = setTimeout;
/** Let a real import settle. The fake clock does not move. */
const settle = () => act(() => new Promise<void>((resolve) => { realTimeout(resolve, 50); }));
const unhandled = vi.fn();

/** The hook with its own copy of the print module, so that no test finds it loaded already. */
async function report() {
  const { PRINT_WAIT_MS, useBrowserPrint } = await import("../useBrowserPrint");
  vi.useFakeTimers();
  const props = { plans: [] as Parameters<typeof useBrowserPrint>[1], exporting: false };
  const hook = renderHook(() => useBrowserPrint(analysis, props.plans, "gen9", notShiny, props.exporting));
  return { hook, props, PRINT_WAIT_MS };
}

beforeEach(() => { vi.resetModules(); unhandled.mockClear(); process.on("unhandledRejection", unhandled); });
afterEach(() => {
  vi.useRealTimers();
  vi.doUnmock(CHUNK);
  process.off("unhandledRejection", unhandled);
  expect(unhandled).not.toHaveBeenCalled();
});

// Regression (critic pass 8): the wait began only after the import, so a chunk that never came hid a loaded report.
it("shows the report at the deadline when the print chunk hangs, and prints in full once it comes", async () => {
  let arrive!: (chunk: object) => void;
  vi.doMock(CHUNK, () => new Promise<object>((resolve) => { arrive = resolve; }));
  const { hook, props, PRINT_WAIT_MS } = await report();
  await settle();
  act(() => { vi.advanceTimersByTime(PRINT_WAIT_MS - 500); });
  props.plans = []; // new notes or plans do not start the wait again
  hook.rerender();
  act(() => { vi.advanceTimersByTime(499); });
  expect(hook.current.printReady).toBe(false);
  act(() => { vi.advanceTimersByTime(1); });
  expect(hook.current).toMatchObject({ printReady: true, PrintableReport: null });

  const PrintableReport = () => null;
  arrive({ PrintableReport, preloadPrintImages: () => Promise.resolve() });
  await settle();
  expect(hook.current).toMatchObject({ printReady: true, PrintableReport });
});

it("shows the report at once when the print chunk fails, and the export button loads it again", async () => {
  vi.doMock(CHUNK, () => { throw new Error("ChunkLoadError"); });
  const { hook, props } = await report();
  await settle();
  expect(hook.current).toMatchObject({ printReady: true, PrintableReport: null });

  const PrintableReport = () => null;
  vi.doMock(CHUNK, () => ({ PrintableReport, preloadPrintImages: () => Promise.resolve() }));
  props.exporting = true;
  hook.rerender();
  // A second import can take longer than one settle on a busy machine.
  for (let i = 0; i < 40 && !hook.current.PrintableReport; i++) await settle();
  expect(hook.current.PrintableReport).toBe(PrintableReport);
});

it("shows the report when loading the print pictures fails", async () => {
  const PrintableReport = () => null;
  vi.doMock(CHUNK, () => ({ PrintableReport, preloadPrintImages: () => Promise.reject(new Error("no pictures")) }));
  const { hook } = await report();
  await settle();
  expect(hook.current).toMatchObject({ printReady: true, PrintableReport });
});
