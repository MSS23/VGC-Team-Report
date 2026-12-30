"use client";

import { Card } from "@/components/ui/Card";
import { useEffect, useState } from "react";

interface MetaEntry {
  name: string;
  count: number;
  percentage: number;
}

interface ChampionsMetaResult {
  entries: MetaEntry[];
  totalReports: number;
  hasEnoughData: boolean;
}

/** The most used Pokémon of the public reports. Renders nothing until there are enough reports. */
export function MetaSnapshot() {
  const [data, setData] = useState<ChampionsMetaResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/champions/meta")
      .then((res) => (res.ok ? (res.json() as Promise<ChampionsMetaResult>) : null))
      .then((json) => { if (!cancelled) setData(json); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  if (!data?.hasEnoughData || data.entries.length === 0) return null;

  // The top 10 for the bar chart
  const top10 = data.entries.slice(0, 10);
  const maxPct = top10[0].percentage;

  return (
    <section className="page-container py-12">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-text-primary tracking-tight">
            Champions meta snapshot
          </h2>
          <p className="text-base text-text-tertiary mt-1">
            Based on{" "}
            <span className="font-bold text-text-secondary">{data.totalReports}</span>{" "}
            public Champions team report{data.totalReports !== 1 ? "s" : ""}
          </p>
        </div>
      </div>

      <Card>
        <div role="list" aria-label="Top 10 most-used Pokémon in Champions format">
          <div className="space-y-3">
            {top10.map((entry, i) => {
              const barWidth = maxPct > 0 ? (entry.percentage / maxPct) * 100 : 0;
              return (
                <div
                  key={entry.name}
                  role="listitem"
                  className="flex items-center gap-3 group"
                >
                  {/* Rank */}
                  <span
                    className="text-xs font-bold text-text-tertiary w-5 text-right shrink-0"
                    aria-label={`Rank ${i + 1}`}
                  >
                    {i + 1}
                  </span>

                  {/* Name */}
                  <span
                    className="text-sm font-semibold text-text-primary w-28 sm:w-40 shrink-0 break-words capitalize"
                    title={entry.name}
                  >
                    {entry.name.replace(/-/g, " ")}
                  </span>

                  {/* Bar */}
                  <div
                    className="flex-1 h-3 bg-surface-alt rounded-full overflow-hidden"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full bg-accent/70 rounded-full transition-all duration-500"
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>

                  {/* Percentage */}
                  <span
                    className="text-xs font-bold text-text-secondary w-10 text-right shrink-0 tabular-nums"
                    aria-label={`${entry.percentage}% usage`}
                  >
                    {entry.percentage}%
                  </span>

                  {/* Count */}
                  <span
                    className="text-xs text-text-tertiary w-10 shrink-0 tabular-nums hidden sm:block"
                    aria-label={`${entry.count} teams`}
                  >
                    {entry.count}×
                  </span>
                </div>
              );
            })}
          </div>

          {/* Footer note */}
          <p className="mt-4 text-base text-text-tertiary text-right">
            Showing top 10 of {data.entries.length} Pokémon · updates every 5 min
          </p>
        </div>
      </Card>
    </section>
  );
}
