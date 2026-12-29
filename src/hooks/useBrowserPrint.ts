"use client";

import { useEffect, useState, type ComponentType } from "react";
import { flushSync } from "react-dom";
import type { PdfExportProps } from "@/components/ui/PdfExport";
import type { TeamAnalysis } from "@/lib/types/analysis";
import type { MatchupPlan } from "@/hooks/useMatchupPlans";
import { loadPrintModule, printModule } from "@/lib/utils/print-module";

/** The longest that a shared report waits for its print pictures. */
export const PICTURE_WAIT_MS = 1000;

/**
 * The printable report, and whether the browser itself is printing (Ctrl+P or
 * the browser menu, not the export button).
 *
 * The browser reads the page as soon as `beforeprint` returns, so nothing can
 * load at that point. A shared report therefore stays on its loading screen
 * until `printReady`: the component is there, and its pictures have loaded or
 * took longer than `PICTURE_WAIT_MS`. Once true it stays true.
 */
export function useBrowserPrint(
  analysis: TeamAnalysis | null,
  plans: MatchupPlan[],
  genTheme: string,
  isShiny: (index: number) => boolean,
  exporting: boolean,
): { PrintableReport: ComponentType<PdfExportProps> | null; browserPrinting: boolean; printReady: boolean } {
  const [loaded, setLoaded] = useState(false);
  const [printReady, setPrintReady] = useState(false);
  const [browserPrinting, setBrowserPrinting] = useState(false);

  useEffect(() => {
    if (!analysis) return;
    let cancelled = false;
    const ready = () => { if (!cancelled) setPrintReady(true); };
    const start = () => {
      if (cancelled) return;
      const print = printModule();
      if (!print) return ready(); // offline: the browser then prints the slide on screen
      setLoaded(true);
      void print.preloadPrintImages(analysis, plans, genTheme, isShiny).then(ready);
    };
    if (printModule()) start();
    else void loadPrintModule().then(start);
    return () => { cancelled = true; };
    // `exporting`: the export button tries again after a failed download.
  }, [analysis, plans, genTheme, isShiny, exporting]);

  useEffect(() => {
    if (!loaded || printReady) return;
    const timer = setTimeout(() => setPrintReady(true), PICTURE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [loaded, printReady]);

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
