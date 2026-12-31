"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { I18nProvider } from "@/lib/i18n";
import HomePageClient from "@/components/home/HomePageClient";
import { loadPrintModule } from "@/lib/utils/print-module";

const subscribe = () => () => {};

/**
 * The interactive report. The server and the first client render show
 * `children` (the hero), because the report itself reads the URL, the account
 * and local storage, which exist only in the browser.
 */
export function SharedReportClient({ children }: { children: ReactNode }) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  // The report waits for both. Load them beside its data, not after it.
  useEffect(() => {
    void import("@/lib/analysis/analyze-team");
    void loadPrintModule();
  }, []);
  if (!hydrated) return children;
  return (
    <I18nProvider>
      <HomePageClient preview={null} tournamentTeams={null} steps={null} about={null} />
    </I18nProvider>
  );
}
