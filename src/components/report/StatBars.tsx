import { cn } from "@/lib/utils/cn";
import type { StatSpread } from "@/lib/types/pokemon";

export const STATS = ["hp", "atk", "def", "spa", "spd", "spe"] as const satisfies readonly (keyof StatSpread)[];
export type StatKey = (typeof STATS)[number];

export const STAT_COLORS: Record<StatKey, string> = {
  hp: "var(--stat-hp)",
  atk: "var(--stat-atk)",
  def: "var(--stat-def)",
  spa: "var(--stat-spa)",
  spd: "var(--stat-spd)",
  spe: "var(--stat-spe)",
};

export interface StatBar {
  stat: StatKey;
  label: string;
  value: number;
  /** EVs or SP put into the stat. */
  invested: number;
  /** Written after the investment, for example "SP". */
  unit?: string;
  natureUp?: boolean;
  natureDown?: boolean;
  itemBoosted?: boolean;
  /** The investment is over the limit for one stat. */
  overLimit?: boolean;
  /** Shown only when it is not the usual value. */
  iv?: number;
}

const maxFor = (stat: StatKey) => (stat === "hp" ? 300 : 250);

/** The stat rows of the team, detail and matchup slides. The bar colour names the stat, the number stays ink. */
export function StatBars({ bars, label, className }: { bars: StatBar[]; label: string; className?: string }) {
  // One IV label takes its column on every row, so that all bars keep the same length.
  const hasIvColumn = bars.some((bar) => bar.iv !== undefined);
  return (
    <div className={cn("space-y-1 stagger-stats", className)} role="list" aria-label={label}>
      {bars.map(({ stat, label: name, value, invested, unit = "", natureUp, natureDown, itemBoosted, overLimit, iv }) => (
        <div
          key={stat}
          role="listitem"
          aria-label={`${name}: ${value}${natureUp ? ", boosted by nature" : ""}${natureDown ? ", reduced by nature" : ""}${itemBoosted ? ", boosted by item" : ""}${invested > 0 ? `, ${invested} ${unit || "EVs"}` : ""}${iv === undefined ? "" : `, ${iv} IV`}`}
          className="flex items-center gap-2 text-sm"
        >
          <span className="flex w-12 flex-shrink-0 items-center justify-end gap-1 font-semibold text-text-secondary">
            {natureUp && <span className="text-xs leading-none text-success" aria-label="boosted by nature">{"\u25B2"}</span>}
            {natureDown && <span className="text-xs leading-none text-danger" aria-label="reduced by nature">{"\u25BC"}</span>}
            {name}
          </span>
          <div
            className="h-2 flex-1 overflow-hidden rounded-full bg-surface-alt presenting:h-3"
            role="progressbar"
            aria-valuenow={value}
            aria-valuemin={0}
            aria-valuemax={maxFor(stat)}
            aria-label={`${name} stat bar${itemBoosted ? " (item boosted)" : ""}`}
          >
            <div
              className={cn("h-full rounded-full animate-bar-fill", itemBoosted && "bar-boosted")}
              style={{
                width: `${Math.min((value / maxFor(stat)) * 100, 100)}%`,
                backgroundColor: itemBoosted ? "#f59e0b" : STAT_COLORS[stat],
              }}
            />
          </div>
          <span className="w-8 flex-shrink-0 text-right font-[family-name:var(--font-mono)] font-semibold tabular-nums text-text-primary">
            {value}
          </span>
          <span className={cn("w-12 flex-shrink-0 text-right font-semibold tabular-nums", overLimit ? "text-warning" : "text-text-secondary")}>
            {invested > 0 && <>+{invested}{unit && <span className="ml-px text-xs">{unit}</span>}</>}
          </span>
          {hasIvColumn && (
            <span className="w-8 flex-shrink-0 text-xs font-semibold text-text-secondary" title={iv === undefined ? undefined : `${iv} IV`}>{iv !== undefined && `${iv}iv`}</span>
          )}
        </div>
      ))}
    </div>
  );
}
