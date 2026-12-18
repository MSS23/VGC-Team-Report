"use client";

import { useState, useEffect } from "react";
import { relativeTime } from "@/lib/utils/relative-time";
import { FallbackSprite } from "@/components/report/FallbackSprite";
import type { ExploreReport } from "./ReportCard";

// (reaction emojis removed — using unified like system)

export function SpotlightCard({ report }: { report: ExploreReport }) {

  const likeCount = report.likeCount ?? (report.reactionCounts
    ? Object.values(report.reactionCounts).reduce((sum, c) => sum + c, 0)
    : 0);

  return (
    <a
      href={`/s/${report.id}`}
      className="grid lg:grid-cols-[2fr_3fr] items-center bg-linear-to-r from-surface to-accent-surface rounded-2xl border border-accent/20 shadow-sm hover:shadow-md hover:border-accent/40 transition-all duration-300 overflow-hidden group"



    >
      {/* Top bar: badge + author + placement */}
      <div className="px-5 pt-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-extrabold rounded-full bg-accent text-accent-foreground shadow-sm shadow-accent/30 uppercase tracking-widest">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
            Spotlight
          </span>
          {report.creatorName && (
            <div className="flex items-center gap-1.5">
              <div className="w-6 h-6 rounded-full bg-accent-surface flex items-center justify-center flex-shrink-0">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-accent">
                  <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </div>
              <span className="text-sm font-bold text-text-primary">{report.creatorName}</span>
              {report.isVerified && (
                <span title="Verified creator" className="flex-shrink-0">
                  <svg width="14" height="14" viewBox="0 0 24 24" className="text-blue-500">
                    <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.15" />
                    <path d="M9 12l2 2 4-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
                  </svg>
                </span>
              )}
              {report.collaborators && report.collaborators.length > 0 && (
                <span className="text-xs text-text-tertiary flex items-center gap-1 flex-wrap">
                  <span>collabed with</span>
                  {report.collaborators.slice(0, 2).map((name, i) => (
                    <span key={name}>
                      {i > 0 && <span>, </span>}
                      <span className="font-semibold text-text-secondary">{name}</span>
                    </span>
                  ))}
                  {report.collaborators.length > 2 && (
                    <span>+{report.collaborators.length - 2}</span>
                  )}
                </span>
              )}
            </div>
          )}
        </div>
        {report.placement && (
          <span className="inline-flex items-center px-2.5 py-1 text-xs font-extrabold rounded-lg tracking-wide bg-accent-surface text-accent">
            {report.placement}
          </span>
        )}
      </div>

      {/* Animated team sprites with species names */}
      <div className="lg:col-start-2 lg:row-start-1 lg:row-span-2 px-4 py-4">
        <div className="grid grid-cols-6 items-end gap-1">
          {report.species.map((species, i) => (
            <div
              key={i}
              className="flex min-w-0 flex-col items-center gap-1"



            >
              <FallbackSprite species={species} size={52} className="w-full h-16 object-contain" loading="lazy" />
              <span className="text-[10px] font-semibold text-text-secondary text-center leading-tight break-words w-full h-7 line-clamp-2">
                {species}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Title + View Report */}
      <div className="px-5 py-4 space-y-2">
        {report.tournamentName && (
          <div className="break-words">
            <h3 className="text-base sm:text-lg font-extrabold text-text-primary leading-tight group-hover:text-accent transition-colors">
              {report.tournamentName}
            </h3>
          </div>
        )}

        {/* Footer: social stats + CTA */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-3 flex-wrap">
            {likeCount > 0 && (
              <span className="inline-flex items-center gap-1 text-xs">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="none" className="text-red-500">
                  <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" />
                </svg>
                <span className="font-bold text-text-secondary">{likeCount}</span>
              </span>
            )}
            {(report.commentCount ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 text-text-tertiary text-xs">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
                </svg>
                <span className="font-bold">{report.commentCount}</span>
              </span>
            )}
            {(report.viewCount ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 text-text-tertiary text-xs">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <span className="font-bold">{report.viewCount}</span>
              </span>
            )}
            <span className="text-[10px] text-text-tertiary font-medium">
              {relativeTime(report.createdAt)}
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-accent group-hover:underline flex-shrink-0">
            View Report
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </span>
        </div>
      </div>
    </a>
  );
}

/** Fetches and renders the spotlight card. Returns null if no spotlight available. */
export function SpotlightSection() {
  const [report, setReport] = useState<ExploreReport | null>(null);

  useEffect(() => {
    fetch("/api/spotlight")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.spotlight) setReport(data.spotlight);
      })
      .catch(() => {});
  }, []);

  if (!report) return null;

  return (
    <div className="mb-5">
      <h2 className="sr-only">Featured Team Report</h2>
      <SpotlightCard report={report} />
    </div>
  );
}
