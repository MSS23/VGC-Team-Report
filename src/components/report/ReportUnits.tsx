"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { championsSpToEv, convertToChampionsSp, evToChampionsSp, isSpFormSpread, evDisplayLimit, CHAMPIONS_TOTAL_SP } from "@/lib/analysis/stat-calculator";
import type { StatSpread } from "@/lib/types/pokemon";
import { cn } from "@/lib/utils/cn";
import { StatColorNote } from "./StatColorNote";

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
  const native = champions ? "SP" : "EV";
  const unit = useUnit(champions);
  const values = spreadInUnit(raw, champions, explicitSp, unit);
  const total = Object.values(values).reduce((a, b) => a + b, 0);
  return { values, total, unit, native };
}

type ReportSpread = ReturnType<typeof useReportSpread>;

const spreadLimit = ({ unit, total }: ReportSpread) => (unit === "SP" ? CHAMPIONS_TOTAL_SP : evDisplayLimit(total));

/** One Pokémon's total, for example "66/66 SP". */
export function SpreadTotal({ spread, className }: { spread: ReportSpread; className?: string }) {
  const { total, unit } = spread;
  const limit = spreadLimit(spread);
  return (
    <span
      aria-label={`${unit === "SP" ? "Stat Points" : "Effort Values"}: ${total} of ${limit}`}
      className={cn("text-sm font-semibold tabular-nums", total > limit ? "text-danger" : "text-text-secondary", className)}
    >
      {total}/{limit} {unit}{total > limit && unit !== spread.native && " (over the limit)"}
    </span>
  );
}

/** The report's one EV/SP switch, above the team, with the note that explains the bar colours. */
export function ReportUnitsBar({ champions }: { champions: boolean }) {
  const controls = useContext(Units);
  const unit = useUnit(champions);
  const native: Unit = champions ? "SP" : "EV";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-secondary print:hidden">
      {controls && (
        <div role="group" aria-label="Investment units for all Pokémon" className="inline-flex flex-shrink-0 rounded-lg border border-border bg-surface-alt">
          {(["EV", "SP"] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={choice === unit}
              aria-label={choice === "EV" ? "EV — Show Effort Values" : "SP — Show Stat Points"}
              onClick={() => controls.setFlipped(choice !== native)}
              className="size-11 cursor-pointer rounded-lg font-semibold text-text-secondary hover:text-text-primary aria-pressed:bg-text-primary aria-pressed:text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {choice}
            </button>
          ))}
        </div>
      )}
      <StatColorNote />
      {unit !== native && <p className="w-full">Preview only. Battle stats stay in the report format.</p>}
    </div>
  );
}
