type PrintModule = typeof import("@/components/ui/PdfExport");

let loaded: PrintModule | null = null;

/** The printable report, once `loadPrintModule` has finished. */
export const printModule = () => loaded;

/** Load the printable report. Resolves without it when the download fails. */
export const loadPrintModule = (): Promise<void> =>
  import("@/components/ui/PdfExport").then((m) => { loaded = m; }, () => {});
