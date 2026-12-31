"use client";
import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useTranslation } from "@/lib/i18n";
import { hapticLight } from "@/lib/utils/haptics";
import { cn } from "@/lib/utils/cn";
import { FieldDiffHighlight } from "../TeamReport";
import { encodeSectionKey } from "@/lib/utils/version-diff";
export function PokemonDetailLayout({ header, moves, stats, notes, calcs, pokemonIndex, isPresentationMode = false }: { header: ReactNode; moves: ReactNode; stats: ReactNode; notes: ReactNode; calcs: ReactNode; pokemonIndex?: number; isPresentationMode?: boolean }) {
const { t } = useTranslation();
  // ── Mobile card tabs ──────────────────────────────────────────────
  const MOBILE_TABS = ["set", "stats", "notes", "calcs"] as const;
  type MobileTab = typeof MOBILE_TABS[number];
  const [mobileTab, setMobileTab] = useState<MobileTab>("set");

  const handleTabChange = useCallback((tab: MobileTab) => {
    setMobileTab(tab);
    hapticLight();
  }, []);

  // Listen for walkthrough tab switch events
  useEffect(() => {
    const handler = (e: Event) => {
      const tab = (e as CustomEvent).detail as MobileTab;
      if (MOBILE_TABS.includes(tab)) setMobileTab(tab);
    };
    window.addEventListener("walkthrough-tab", handler);
    return () => window.removeEventListener("walkthrough-tab", handler);
  }, []);

  const mobileTabLabels: Record<MobileTab, string> = {
    set: t.moves ?? "Set",
    stats: t.stats ?? "Stats",
    notes: t.notes ?? "Notes",
    // The panel has the full heading. Four tabs fit on one line at 390 px only with short names and no icons.
    calcs: t.calcsTab,
  };

  // In presentation mode, which is also how a reader sees a shared report, the calcs stand below the tabs, so nobody has to tap for them.
  const tabs = MOBILE_TABS.filter((tab) => (tab !== "notes" || notes) && (tab !== "calcs" || (calcs && !isPresentationMode)));
  // The next Pokémon can have no note or calcs while that tab is open.
  const activeTab = tabs.includes(mobileTab) ? mobileTab : "set";

  const hasSide = !!(notes || calcs);

  // ── Single return: mobile tabs + desktop two-column via CSS ─────
  return (
    <div className="animate-fade-in">
      {/* ── Mobile: card-based tabbed layout (< 640px) ── */}
      <div className="sm:hidden flex flex-col gap-3">
        <FieldDiffHighlight field={pokemonIndex !== undefined ? [encodeSectionKey({ kind: "pokemon", index: pokemonIndex })] : []} label="Set changed">
          {header}
        </FieldDiffHighlight>

        {/* Tab bar */}
        <div className="flex flex-wrap gap-1 bg-surface-alt/60 rounded-xl p-1" style={{ touchAction: "pan-x" }}>
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => handleTabChange(tab)}
              aria-pressed={activeTab === tab}
              className={`flex-auto px-1 min-h-11 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${
                activeTab === tab
                  ? "bg-surface text-text-primary shadow-sm"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {mobileTabLabels[tab]}
            </button>
          ))}
        </div>

        <div className={isPresentationMode ? undefined : "min-h-[200px]"}>
          {activeTab === "set" && <div className="flex flex-col gap-3">{moves}</div>}
          {activeTab === "stats" && <div className="flex flex-col gap-3">{stats}</div>}
          {activeTab === "notes" && notes}
          {activeTab === "calcs" && <div className="pb-16">{calcs}</div>}
        </div>
        {isPresentationMode && calcs}
      </div>

      {/* ── Desktop: two-column layout (>= 640px). On paper the stats stand beside the moves
          and the notes below, so two or three Pokémon share a page. Without notes and calcs
          the screen uses the same layout, so no column is empty. ── */}
      <div className={cn("hidden gap-6 lg:gap-12 items-start print:block", hasSide ? "sm:grid sm:grid-cols-[9fr_11fr]" : "sm:block")}>
        <FieldDiffHighlight field={pokemonIndex !== undefined ? [encodeSectionKey({ kind: "pokemon", index: pokemonIndex })] : []} label="Set changed">
        <div className={cn("print-keep-together gap-6 min-w-0 print:grid print:grid-cols-2", hasSide ? "flex flex-col" : "grid grid-cols-2 lg:gap-x-12")}>
          <div className={cn("print:flex print:flex-col print:gap-4", hasSide ? "contents" : "flex min-w-0 flex-col gap-6")}>
            {header}
            {moves}
          </div>
          {stats}
        </div>
        </FieldDiffHighlight>

        {hasSide && <div className={cn("flex flex-col gap-6 min-w-0 print:mt-4 print:max-h-none print:overflow-visible", !isPresentationMode && "sm:max-h-[calc(100*var(--dvh)-12rem)] sm:overflow-y-auto sm:scrollbar-thin sm:pr-1")}>
          {notes}
          {calcs}
        </div>}
      </div>
    </div>
  );
}
