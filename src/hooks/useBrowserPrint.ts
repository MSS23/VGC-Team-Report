"use client";

import { useEffect, useState, type ComponentType } from "react";
import { flushSync } from "react-dom";
import type { PdfExportProps } from "@/components/ui/PdfExport";
import type { TeamAnalysis } from "@/lib/types/analysis";
import type { MatchupPlan } from "@/hooks/useMatchupPlans";
import { loadPrintModule, printModule } from "@/lib/utils/print-module";

/** The longest that a shared report waits for the printable report and its pictures together. */
export const PRINT_WAIT_MS = 1500;

/**
 * The printable report, and whether the browser itself is printing (Ctrl+P or
 * the browser menu, not the export button).
 *
 * The browser reads the page as soon as `beforeprint` returns, so nothing can
 * load at that point. A shared report therefore stays on its loading screen
 * until `printReady`: the component and its pictures have loaded, one of them
 * failed, or `PRINT_WAIT_MS` has passed. Once true it stays true. Without the
 * component the browser prints the slide on screen.
 */
export function useBrowserPrint(
  analysis: TeamAnalysis | null,
  plans: MatchupPlan[],
  genTheme: string,
  isShiny: (index: number) => boolean,
  exporting: boolean,
): { PrintableReport: ComponentType<PdfExportProps> | null; browserPrinting: boolean; printReady: boolean } {
  const [, setLoaded] = useState(false); // renders again when the component is there
  const [printReady, setPrintReady] = useState(false);
  const [browserPrinting, setBrowserPrinting] = useState(false);

  // One deadline from the moment there is a report. Edits and new plans do not start it again.
  const hasReport = !!analysis;
  useEffect(() => {
    if (!hasReport || printReady) return;
    const timer = setTimeout(() => setPrintReady(true), PRINT_WAIT_MS);
    return () => clearTimeout(timer);
  }, [hasReport, printReady]);

  useEffect(() => {
    if (!analysis) return;
    let cancelled = false;
    const prepare = async () => {
      if (!printModule()) await loadPrintModule();
      const print = printModule();
      if (cancelled || !print) return;
      setLoaded(true);
      await print.preloadPrintImages(analysis, plans, genTheme, isShiny);
    };
    const ready = () => { if (!cancelled) setPrintReady(true); };
    prepare().then(ready, ready);
    return () => { cancelled = true; };
    // `exporting`: the export button tries again after a failed download.
  }, [analysis, plans, genTheme, isShiny, exporting]);

  useEffect(() => {
    const before = () => flushSync(() => setBrowserPrinting(true));
    const after = () => setBrowserPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  return { PrintableReport: printModule()?.PrintableReport ?? null, browserPrinting, printReady };
}
