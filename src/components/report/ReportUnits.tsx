"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { championsSpToEv, convertToChampionsSp, evToChampionsSp, isSpFormSpread, evDisplayLimit, CHAMPIONS_TOTAL_SP } from "@/lib/analysis/stat-calculator";
import type { StatSpread } from "@/lib/types/pokemon";

type Unit = "EV" | "SP";
const Units = createContext<{ flipped: boolean; setFlipped: (value: boolean) => void } | null>(null);

export function ReportUnits({ children }: { children: ReactNode }) {
  const [flipped, setFlipped] = useState(false);
  return <Units.Provider value={{ flipped, setFlipped }}>{children}</Units.Provider>;
}

/** What a tournament sheet lists for each stat. Its label and its values both come from this. */
export type StatView = "evs" | "sp" | "stats";
export const STAT_VIEW_LABELS: Record<StatView, string> = { evs: "EVs", sp: "SP", stats: "Stats" };

function useUnit(champions: boolean): Unit {
  const flipped = useContext(Units)?.flipped ?? false;
  return champions !== flipped ? "SP" : "EV";
}

/** The sheet that matches the unit the report shows now. */
export const useSpreadView = (champions: boolean): StatView => (useUnit(champions) === "SP" ? "sp" : "evs");

// Keep the pasted spread intact. In particular, 252 EV becomes 32 SP,
// but the minimum EV equivalent of 32 SP is 248 in the converter.
export function spreadInUnit(raw: StatSpread, champions: boolean, explicitSp: boolean, unit: Unit): StatSpread {
  const sourceSp = explicitSp || (champions && isSpFormSpread(raw));
  const convert = unit === "SP" ? evToChampionsSp : championsSpToEv;
  // The native Champions view must match the spread used for battle stats,
  // including its proportional trim if conversion would exceed 66 SP.
  const nativeSp = champions && unit === "SP";
  const values = nativeSp && !explicitSp ? convertToChampionsSp(raw) : { ...raw };
  if (!nativeSp && (unit === "SP") !== sourceSp) {
    for (const key of Object.keys(values) as (keyof StatSpread)[]) {
      values[key] = convert(raw[key]);
    }
  }
  return values;
}

export function useReportSpread(raw: StatSpread, champions: boolean, explicitSp = false) {
  const controls = useContext(Units);
  const native = champions ? "SP" : "EV";
  const unit = useUnit(champions);
  const values = spreadInUnit(raw, champions, explicitSp, unit);
  const total = Object.values(values).reduce((a, b) => a + b, 0);
  return { values, total, unit, native, select: controls ? (choice: Unit) => controls.setFlipped(choice !== native) : undefined };
}

export function SpreadUnits({ spread }: { spread: ReturnType<typeof useReportSpread> }) {
  const { select, total, unit, native } = spread;
  const sp = unit === "SP";
  const limit = sp ? CHAMPIONS_TOTAL_SP : evDisplayLimit(total);
  const over = total > limit;
  return (
    <>
      {select && (
        <div role="group" aria-label="Investment units for all Pokémon" className="inline-flex rounded-lg bg-surface-alt print:hidden">
          {(["EV", "SP"] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={choice === unit}
              aria-label={choice === "EV" ? "EV — Show Effort Values" : "SP — Show Stat Points"}
              onClick={(event) => { event.stopPropagation(); select(choice); }}
              className="size-11 cursor-pointer rounded-lg text-xs font-bold text-text-secondary hover:text-text-primary aria-pressed:underline underline-offset-4 aria-pressed:bg-accent aria-pressed:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {choice}
            </button>
          ))}
        </div>
      )}
      <span
        aria-label={`${sp ? "Stat Points" : "Effort Values"}: ${total} of ${limit}`}
        className={`ml-auto text-xs font-bold tabular-nums ${over ? "text-danger" : "text-text-secondary"}`}
      >
        {total}/{limit} {unit}
      </span>
      {unit !== native && (
        <span className="w-full text-xs text-text-secondary">
          {over ? `Over the ${unit} limit. ` : ""}Preview only. Battle stats stay in the report format.
        </span>
      )}
    </>
  );
}
