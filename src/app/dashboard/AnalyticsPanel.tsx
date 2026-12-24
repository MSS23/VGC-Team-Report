import { DashboardSprite } from "./DashboardSprite";
import type { AnalyticsData } from "./dashboard-types";

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-xs font-bold uppercase tracking-wider text-text-tertiary">{children}</h3>;
}

export function AnalyticsPanel({ data }: { data: AnalyticsData }) {
  const { overview, topByViews, monthlyActivity, topReactions, engagement } = data;
  const maxMonthCount = Math.max(...monthlyActivity.map((m) => m.count), 1);
  const counts = [
    ["Reactions", overview.totalReactions, `on ${plural(engagement.reportsWithReactions, "report")}`],
    ["Comments", overview.totalComments, `on ${plural(engagement.reportsWithComments, "report")}`],
    ["Saves", overview.totalSaves, `${plural(engagement.reportsSaved, "report")} saved`],
    ["Followers", overview.followers, null],
  ] as const;

  return (
    <div className="divide-y divide-border">
      {/* The one number this view is for */}
      <section className="pb-6">
        <p className="text-5xl sm:text-6xl font-extrabold tracking-[-0.03em] text-text-primary tabular-nums">
          {overview.totalViews.toLocaleString()}
        </p>
        <p className="mt-2 text-sm text-text-secondary">
          views across {plural(overview.totalReports, "report")} ({overview.publicReports} public, {overview.privateReports} private)
        </p>
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
          {counts.map(([label, value, sub]) => (
            <div key={label}>
              <dt className="text-xs text-text-tertiary">{label}</dt>
              <dd className="text-lg font-extrabold text-text-primary tabular-nums">
                {value.toLocaleString()}
                {sub && <span className="ml-1.5 text-xs font-medium text-text-tertiary">{sub}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {monthlyActivity.length > 0 && (
        <section className="py-6">
          <SectionTitle>Reports created, last 6 months</SectionTitle>
          <div className="mt-4 flex items-end gap-2 h-24">
            {monthlyActivity.map((m) => (
              <div key={m.month} className="flex-1 flex h-full flex-col items-center justify-end gap-1">
                <span className="text-[10px] font-bold text-text-secondary tabular-nums">{m.count}</span>
                <div
                  className="w-full rounded-t-md bg-accent"
                  style={{ height: `${Math.max((m.count / maxMonthCount) * 100, 4)}%` }}
                />
                <span className="text-[10px] text-text-tertiary font-bold">
                  {new Date(m.month + "-01").toLocaleDateString("en-GB", { month: "short" })}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {topByViews.length > 0 && (
        <section className="py-6">
          <SectionTitle>Most viewed</SectionTitle>
          <ol className="mt-2">
            {topByViews.map((report) => (
              <li key={report.id}>
                <a
                  href={`/s/${report.id}`}
                  className="-mx-2 flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-surface-alt/60 transition-colors"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="hidden sm:flex items-center gap-0.5">
                      {report.species.slice(0, 6).map((s, j) => (
                        <DashboardSprite key={j} species={s} />
                      ))}
                    </div>
                    <span className="truncate text-sm font-bold text-text-primary">
                      {report.tournamentName || report.species.join(" / ")}
                    </span>
                  </div>
                  <span className="flex-shrink-0 whitespace-nowrap text-sm font-extrabold text-text-secondary tabular-nums">
                    {report.viewCount.toLocaleString()}
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </section>
      )}

      {topReactions.length > 0 && (
        <section className="pt-6">
          <SectionTitle>Reactions</SectionTitle>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
            {topReactions.map((r) => (
              <span key={r.type} className="inline-flex items-center gap-1.5">
                <span className="text-base">{r.type}</span>
                <span className="text-sm font-extrabold text-text-secondary tabular-nums">{r.count}</span>
              </span>
            ))}
          </p>
        </section>
      )}
    </div>
  );
}
