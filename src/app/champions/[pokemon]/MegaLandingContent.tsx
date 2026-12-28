"use client";

import Link from "next/link";
import { motion } from "motion/react";

import { useMotionSafe } from "@/hooks/useMotionSafe";

import { PageFooter } from "@/components/layout/PageFooter";
import { ReportCard, type ExploreReport } from "@/components/explore/ReportCard";
import { FallbackSprite } from "@/components/report/FallbackSprite";
import { championsTypeStyle } from "@/components/champions/type-colors";
import type { MegaPokemonEntry } from "@/lib/data/mega-pokemon";
import type { MegaSpreadsSummary, MegaSpreadUsage } from "@/lib/spreads/mega-spreads";
import type { StatSpread } from "@/lib/types/pokemon";

const STAT_LABELS: { key: keyof StatSpread; label: string; color: string }[] = [
  { key: "hp", label: "HP", color: "#FF5959" },
  { key: "atk", label: "Atk", color: "#F5AC78" },
  { key: "def", label: "Def", color: "#FAE078" },
  { key: "spa", label: "SpA", color: "#9DB7F5" },
  { key: "spd", label: "SpD", color: "#A7DB8D" },
  { key: "spe", label: "Spe", color: "#FA92B2" },
];

function StatBar({ label, value, color, max = 230 }: { label: string; value: number; color: string; max?: number }) {
  const pct = Math.min((value / max) * 100, 100);
  const motionSafe = useMotionSafe();
  return (
    <div className="flex items-center gap-2">
      <span className="w-8 text-xs font-bold text-text-secondary text-right">{label}</span>
      <div className="flex-1 h-3 bg-surface-alt rounded-full overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: color }}
          {...motionSafe({
            initial: { width: 0 },
            animate: { width: `${pct}%` },
            transition: { duration: 0.6, ease: "easeOut" },
          })}
        />
      </div>
      <span className="w-8 text-xs font-bold text-text-primary text-right">{value}</span>
    </div>
  );
}

/** `SP` for Champions reports, `EVs` for classic VGC ones. Never pooled. */
function unitLabel(unit: MegaSpreadUsage["unit"]): string {
  return unit === "sp" ? "SP" : "EVs";
}

/**
 * Share-of-reports bar. Decorative: the figure is printed beside it and spelled
 * out in the sentence below, so announcing the bar too would just repeat.
 */
function UsageBar({ percentage }: { percentage: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-alt" aria-hidden="true">
      <div
        className="h-full rounded-full bg-accent"
        style={{ width: `${Math.min(percentage, 100)}%` }}
      />
    </div>
  );
}

/** `207 HP / 194 Atk / …` — the level-50 stats a spread actually produces. */
function statLine(stats: StatSpread): string {
  return STAT_LABELS.map(({ key, label }) => `${stats[key]} ${label}`).join(" / ");
}

function SpreadRow({
  spread,
  rank,
  totalReports,
  displayName,
}: {
  spread: MegaSpreadUsage;
  rank: number;
  totalReports: number;
  displayName: string;
}) {
  return (
    <li className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-text-tertiary">
          #{rank}
        </span>
        <h3 className="font-mono text-base font-bold text-text-primary sm:text-lg">
          {spread.label}
        </h3>
        <span className="rounded-md bg-surface-alt px-2 py-0.5 text-xs font-bold text-text-secondary">
          {unitLabel(spread.unit)}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <UsageBar percentage={spread.percentage} />
        <span className="shrink-0 text-sm font-bold text-text-primary">{spread.percentage}%</span>
      </div>
      <p className="mt-2 text-sm text-text-secondary">
        {spread.count} of {totalReports} report{totalReports === 1 ? "" : "s"}
        {spread.nature ? ` · ${spread.nature} Nature` : ""}
        {spread.item ? ` · ${spread.item}` : ""}
      </p>

      {/* Derived, not reported: the Champions SP formula at level 50 with IVs
          31 and this group's most common nature. Only ever shown for SP
          groups — the EV formula needs per-report IVs and levels this
          aggregate does not keep. */}
      {spread.stats && (
        <p className="mt-1 font-mono text-xs text-text-tertiary">
          Level 50 with {spread.nature} Nature: {statLine(spread.stats)}
        </p>
      )}

      {spread.examples.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {spread.examples.map((example) => (
            <Link
              key={example.id}
              href={`/s/${example.id}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-semibold text-text-primary transition-colors duration-200 hover:border-accent hover:text-accent"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="h-4 w-4 shrink-0"
              >
                <path d="M5 4.5h7l3 3v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1Z" />
                <path d="M11.5 4.5v3.5H15" />
              </svg>
              <span className="truncate">
                {example.tournamentName || example.creatorName || `Report ${example.id.slice(0, 8)}`}
              </span>
              {example.placement && (
                <span className="truncate text-xs font-medium text-text-tertiary">
                  {example.placement}
                </span>
              )}
              <span className="sr-only">
                — {displayName} report using {spread.label} {unitLabel(spread.unit)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </li>
  );
}

interface MegaLandingContentProps {
  mega: MegaPokemonEntry;
  baseStats: StatSpread;
  teams: ExploreReport[];
  /**
   * Spreads and move usage counted from the public reports that field this
   * Mega (VGC-430). Every figure comes from a parsed paste — when the
   * aggregate is empty the page says so rather than showing a placeholder.
   */
  spreads: MegaSpreadsSummary;
  relatedMegas: { slug: string; displayName: string; types: string[] }[];
  /**
   * Human-readable legality, derived server-side from the Mega's actual
   * regulation (e.g. "Regulation M-A, M-B, M-C and M-D" vs "Regulation M-D").
   * Never hard-code this — M-B-only Megas are not M-A legal.
   */
  regulationLabel: string;
  /** Matching `regulation` filter value for /explore deep links. */
  exploreRegulation: string;
  // faqs removed from the visible UI; the FAQPage JSON-LD was removed with
  // it (VGC-317) — see the note in the render body below.
}

export function MegaLandingContent({
  mega,
  baseStats,
  teams,
  spreads,
  relatedMegas,
  regulationLabel,
  exploreRegulation,
}: MegaLandingContentProps) {
  const bst = Object.values(baseStats).reduce((a, b) => a + b, 0);
  const motionSafe = useMotionSafe();
  const hasSpreads = spreads.spreads.length > 0;

  return (
    <>
      <main className="min-h-screen bg-background pb-24 sm:pb-0">
        {/* Hero */}
        <section className="relative overflow-hidden py-12 sm:py-20 px-4">
          <div className="relative max-w-5xl mx-auto">
            {/* Breadcrumb */}
            <nav className="flex items-center gap-1.5 text-xs text-text-tertiary mb-6">
              <Link href="/champions" className="hover:text-accent transition-colors">Champions</Link>
              <span>/</span>
              <span className="text-text-secondary font-medium">{mega.displayName}</span>
            </nav>

            <div className="flex flex-col sm:flex-row items-center gap-6 sm:gap-8">
              {/* Sprite */}
              <div className="flex-shrink-0">
                <div className="relative">
                  <FallbackSprite
                    species={mega.dataKey}
                    size={120}
                    className="w-24 h-24 sm:w-32 sm:h-32 object-contain drop-shadow-lg"
                    loading="eager"
                    fetchPriority="high"
                  />
                </div>
              </div>

              {/* Info */}
              <div className="text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-2">
                  {mega.types.map((t) => (
                    <span
                      key={t}
                      className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                      style={championsTypeStyle(t)}
                    >
                      {t}
                    </span>
                  ))}
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
                  {mega.displayName}
                </h1>
                <p className="mt-1 text-sm text-accent font-bold">{mega.ability}</p>
                <p className="mt-2 text-sm text-text-secondary max-w-lg leading-relaxed">
                  {mega.description}
                </p>
                <p className="mt-2 text-xs text-text-tertiary">
                  Mega Stone: <span className="font-medium text-text-secondary">{mega.megaStone}</span>
                </p>
                <p className="mt-1 text-xs text-text-tertiary">
                  Legal in: <span className="font-medium text-text-secondary">{regulationLabel}</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Base Stats */}
        <section className="max-w-5xl mx-auto px-4 py-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-extrabold text-text-primary">Base Stats</h2>
            <span className="text-xs font-bold text-text-tertiary">BST: {bst}</span>
          </div>
          <div className="bg-surface rounded-xl border border-border p-4 sm:p-6 space-y-2.5">
            {STAT_LABELS.map(({ key, label, color }) => (
              <StatBar key={key} label={label} value={baseStats[key]} color={color} />
            ))}
          </div>
        </section>

        {/* Spreads from public reports — the page's actual data payload.
            Everything here is counted from parsed Showdown pastes in published
            public reports; there is no estimate, no "best spread" verdict and
            no imported usage data. When there is nothing to count the section
            says so plainly (VGC-430). */}
        <section className="max-w-5xl mx-auto px-4 py-8" aria-labelledby="mega-spreads">
          <h2 id="mega-spreads" className="text-xl font-extrabold text-text-primary">
            {mega.displayName} Spreads From Public Reports
          </h2>

          {hasSpreads ? (
            <>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-text-secondary">
                The most-used {mega.displayName} stat spreads across {spreads.totalReports}{" "}
                public team report{spreads.totalReports === 1 ? "" : "s"} on VGC Team Report that
                field it. Percentages are the share of those reports running exactly that
                spread — open any report to see the full build.
              </p>
              <ol className="mt-4 space-y-3">
                {spreads.spreads.map((spread, i) => (
                  <SpreadRow
                    key={`${spread.unit}-${spread.label}`}
                    spread={spread}
                    rank={i + 1}
                    totalReports={spreads.totalReports}
                    displayName={mega.displayName}
                  />
                ))}
              </ol>
              <p className="mt-3 max-w-2xl text-xs leading-relaxed text-text-tertiary">
                Spreads marked <strong className="text-text-secondary">SP</strong> come from
                Pokémon Champions reports, which spend 66 Stat Points (max 32 per stat) instead
                of EVs. Spreads marked <strong className="text-text-secondary">EVs</strong> come
                from classic VGC reports and are that paste&apos;s own EV numbers. The two are
                never pooled together.
              </p>
            </>
          ) : (
            <p className="mt-2 max-w-2xl rounded-xl border border-border bg-surface p-4 text-sm leading-relaxed text-text-secondary">
              {spreads.unavailable
                ? `Spread data for ${mega.displayName} is temporarily unavailable. These numbers are rebuilt from public reports every hour — please check back shortly.`
                : `No public team report on VGC Team Report fields ${mega.displayName} yet, so there is no spread data to count. Everything in this section is counted from real published reports — nothing here is estimated.`}
            </p>
          )}
        </section>

        {/* Move usage — the same reports, counted once per report. */}
        {spreads.moves.length > 0 && (
          <section className="max-w-5xl mx-auto px-4 py-8" aria-labelledby="mega-moves">
            <h2 id="mega-moves" className="text-xl font-extrabold text-text-primary">
              Moves {mega.displayName} Reports Run
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-text-secondary">
              How often each move appears on the {mega.displayName} sets in those{" "}
              {spreads.totalReports} report{spreads.totalReports === 1 ? "" : "s"}, counted once
              per report.
            </p>
            <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {spreads.moves.map((move) => (
                <li
                  key={move.move}
                  className="rounded-xl border border-border bg-surface p-3 sm:p-4"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-sm font-bold text-text-primary">{move.move}</h3>
                    <span className="shrink-0 text-sm font-bold text-text-primary">
                      {move.percentage}%
                    </span>
                  </div>
                  <div className="mt-2">
                    <UsageBar percentage={move.percentage} />
                  </div>
                  <p className="mt-1.5 text-xs text-text-tertiary">
                    {move.count} of {spreads.totalReports} report
                    {spreads.totalReports === 1 ? "" : "s"}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Teams Using This Pokemon */}
        <section className="max-w-5xl mx-auto px-4 py-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-extrabold text-text-primary">
              Competitive Teams Using {mega.displayName}
            </h2>
            <Link
              href={`/explore?species=${encodeURIComponent(mega.baseName)}&regulation=${encodeURIComponent(exploreRegulation)}`}
              className="text-xs font-bold text-accent hover:brightness-110 transition-all"
            >
              View all &rarr;
            </Link>
          </div>

          {teams.length > 0 ? (
            <motion.div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              {...motionSafe({
                initial: "hidden",
                animate: "visible",
                variants: { visible: { transition: { staggerChildren: 0.05 } } },
              })}
            >
              {teams.map((report) => (
                <ReportCard key={report.id} report={report} />
              ))}
            </motion.div>
          ) : (
            <div className="text-center py-12 bg-surface rounded-xl border border-border">
              <p className="text-sm text-text-secondary mb-3">
                No public team reports featuring {mega.displayName} yet.
              </p>
              <Link
                href="/"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-accent text-accent-foreground text-sm font-bold rounded-xl hover:brightness-110 shadow-lg shadow-accent/30 transition-all"
              >
                Be the first to build one
              </Link>
            </div>
          )}
        </section>

        {/* "Using X in VGC" and visible FAQ sections were removed — generic
            filler that duplicated hero info (types, ability, stone, BST)
            and pushed the actually useful Featured Teams section down.
            Google deprecated FAQ rich snippets for non-authoritative sites
            in Aug 2023, so the SEO justification is gone. The FAQPage
            JSON-LD was deleted alongside it (VGC-317): Google's
            structured-data policy requires FAQPage markup to describe Q&A
            that is visible on the page, so emitting it for a section that
            isn't rendered is a manual-action risk. /faq is the canonical
            home for visible Q&A. Do not re-add the schema without also
            rendering the questions here. */}

        {/* Related Megas */}
        {relatedMegas.length > 0 && (
          <section className="max-w-5xl mx-auto px-4 py-8">
            <h2 className="text-xl font-extrabold text-text-primary mb-4">
              Other Mega Evolutions
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {relatedMegas.map((m) => (
                <Link
                  key={m.slug}
                  href={`/champions/${m.slug}`}
                  className="rounded-xl border border-border bg-surface p-3 hover:border-accent/30 transition-colors group"
                >
                  <h3 className="text-xs font-bold text-text-primary group-hover:text-accent transition-colors">
                    {m.displayName}
                  </h3>
                  <div className="flex gap-1 mt-1.5">
                    {m.types.map((t) => (
                      <span
                        key={t}
                        className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                        style={championsTypeStyle(t)}
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* CTA */}
        <section className="max-w-5xl mx-auto px-4 py-12 text-center">
          <h2 className="text-xl font-extrabold text-text-primary mb-3">
            Build a {mega.displayName} Team Report
          </h2>
          <p className="text-sm text-text-secondary mb-6 max-w-md mx-auto">
            Create a detailed team report featuring {mega.displayName} with matchup plans,
            damage calcs, and one-click sharing.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-6 py-3 bg-accent text-accent-foreground text-sm font-bold rounded-xl hover:brightness-110 shadow-lg shadow-accent/30 transition-all"
            >
              Start Building
            </Link>
            <Link
              href="/champions"
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold text-text-secondary hover:text-text-primary bg-surface border-2 border-border hover:border-accent/30 rounded-xl transition-all"
            >
              All Mega Evolutions
            </Link>
          </div>
        </section>
      </main>

      <PageFooter />
    </>
  );
}
