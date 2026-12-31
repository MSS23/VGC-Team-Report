// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "./render-hook";
import { analyzeTeam, parseShowdownPaste } from "@/lib/analysis/analyze-team";
import { PRINT_WAIT_MS, useBrowserPrint } from "../useBrowserPrint";
import { loadPrintModule } from "@/lib/utils/print-module";

const PLAN = { id: "p", opponentLabel: "Mirror", opponentPaste: "Pikachu @ Assault Vest\n- Protect", gamePlans: [], showSlide: true };
const plans = [PLAN] as unknown as Parameters<typeof useBrowserPrint>[1];
const notShiny = () => false;
const report = (paste: string) => {
  const analysis = analyzeTeam(parseShowdownPaste(paste));
  return renderHook(() => useBrowserPrint(analysis, plans, "gen9", notShiny, false));
};
type Picture = { url: string; onload: () => void; onerror: () => void };
let pictures: Picture[];

beforeEach(async () => {
  await loadPrintModule();
  vi.useFakeTimers();
  pictures = [];
  vi.stubGlobal("Image", class { url = ""; set src(url: string) { this.url = decodeURIComponent(url); pictures.push(this as unknown as Picture); } });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

// Regression (post-release): Ctrl+P gave one blank page, because only the export button made the printable report.
// Regression (review 1): it was made two seconds after the report appeared, so an earlier print had one page.
it("is ready to print when every picture has loaded or has no source left", async () => {
  const hook = report("Kangaskhan @ Kangaskhanite\n- Fake Out");
  for (const name of ["kangaskhan.png", "kangaskhan-mega.png", "pikachu.png", "itemicons-sheet.png"]) {
    expect(pictures.filter(({ url }) => url.startsWith("/api/sprite?u=") && url.endsWith("/" + name)), name).toHaveLength(1);
  }
  const [first, ...rest] = [...pictures];
  await act(async () => rest.forEach((picture) => picture.onload()));
  expect(hook.current.printReady).toBe(false);

  await act(async () => first.onerror()); // the next source of the same sprite
  expect(hook.current.printReady).toBe(false);
  await act(async () => pictures.at(-1)!.onload());
  expect(hook.current.printReady).toBe(true);
  expect(hook.current.PrintableReport).not.toBeNull();

  act(() => {
    window.dispatchEvent(new Event("beforeprint"));
    expect(hook.current.browserPrinting).toBe(true);
  });
  act(() => { window.dispatchEvent(new Event("afterprint")); });
  expect(hook.current.browserPrinting).toBe(false);
});

it("keeps no timer once the report is ready to print, or gone", async () => {
  const hook = report("Incineroar @ Sitrus Berry\n- Fake Out");
  expect(vi.getTimerCount()).toBe(1);
  await act(async () => pictures.forEach((picture) => picture.onload()));
  expect(hook.current.printReady).toBe(true);
  expect(vi.getTimerCount()).toBe(0);

  const gone = report("Incineroar @ Sitrus Berry\n- Fake Out");
  expect(vi.getTimerCount()).toBe(1);
  gone.unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it("does not wait longer than the limit for a slow picture", () => {
  const hook = report("Incineroar @ Sitrus Berry\n- Fake Out");
  act(() => { vi.advanceTimersByTime(PRINT_WAIT_MS - 1); });
  expect(hook.current.printReady).toBe(false);
  act(() => { vi.advanceTimersByTime(1); });
  expect(hook.current.printReady).toBe(true);
});
