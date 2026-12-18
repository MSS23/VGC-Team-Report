"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { motion } from "motion/react";
import { useAuth, useUser, SignInButton } from "@clerk/nextjs";
import { useSessionId } from "@/hooks/useSessionId";
import { useMotionSafe } from "@/hooks/useMotionSafe";
import { useTranslation } from "@/lib/i18n";
import { relativeTime } from "@/lib/utils/relative-time";
import { FallbackSprite } from "@/components/report/FallbackSprite";

export interface ExploreReport {
  id: string;
  species: string[];
  tournamentName?: string;
  creatorName?: string;
  placement?: string;
  teamSummary?: string;
  createdAt: string;
  updatedAt: string;
  viewCount?: number;
  likeCount?: number;
  reactionCounts?: Record<string, number>;
  commentCount?: number;
  isVerified?: boolean;
  tags?: { archetype?: string[]; regulation?: string; eventType?: string; regulationAutoDetected?: boolean };
  collaborators?: string[];
  /** Whether the report's owner provided a rental code. Powers the "Rental code" filter
   *  on /explore and a small badge on the card so viewers can spot ready-to-import teams. */
  hasRental?: boolean;
  /** Original creator's display name when this report was forked from another. Renders
   *  a "Duplicated from @X" credit line so the original builder gets visible attribution. */
  forkedFromCreator?: string;
}

function getPlacementStyle(placement: string): string {
  if (placement === "1st") {
    return "bg-amber-500/20 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/30";
  }
  if (placement === "Top 4") {
    return "bg-slate-400/15 text-slate-600 dark:text-slate-300 ring-1 ring-slate-400/30";
  }
  if (placement === "Top 8") {
    return "bg-orange-500/15 text-orange-600 dark:text-orange-400 ring-1 ring-orange-500/25";
  }
  return "bg-accent-surface text-accent";
}

export function ReportCard({
  report,
  initialLiked,
  initialSaved,
}: {
  report: ExploreReport;
  /** Server-truth liked/saved state, resolved by a single batched fetch in
   *  ExploreContent and passed down — replaces the old per-card GET requests
   *  (2 serverless invocations per card → ~2 per page load total). */
  initialLiked?: boolean;
  initialSaved?: boolean;
}) {
  const { t } = useTranslation();
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const sessionId = useSessionId();

  const initialLikes = report.likeCount ?? (report.reactionCounts
    ? Object.values(report.reactionCounts).reduce((sum, c) => sum + c, 0)
    : 0);
  const [likeCount, setLikeCount] = useState(initialLikes);
  const [liked, setLiked] = useState(false);

  const [bookmarked, setBookmarked] = useState(false);
  const [bookmarkLoading, setBookmarkLoading] = useState(false);

  const isOwnReport = !!(user && report.creatorName && (
    user.username === report.creatorName ||
    user.fullName === report.creatorName ||
    `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() === report.creatorName
  ));

  // Sync from the batched lookups once they resolve (undefined while pending).
  // Once the user has toggled a control themselves, stop syncing: the batched
  // refetch that "Load more" triggers can race a just-committed like and
  // would visibly un-fill the heart the user just tapped.
  const likeTouchedRef = useRef(false);
  const saveTouchedRef = useRef(false);
  useEffect(() => {
    if (initialLiked !== undefined && !likeTouchedRef.current) setLiked(initialLiked);
  }, [initialLiked]);
  useEffect(() => {
    if (initialSaved !== undefined && !saveTouchedRef.current) setBookmarked(initialSaved);
  }, [initialSaved]);

  const toggleLike = useCallback(async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!sessionId || !isSignedIn) return;

    likeTouchedRef.current = true;
    const wasLiked = liked;
    setLiked(!wasLiked);
    setLikeCount((c) => Math.max(0, c + (wasLiked ? -1 : 1)));

    try {
      const res = await fetch(`/api/reactions/${report.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reactionType: "heart", sessionId }),
      });
      // fetch only rejects on network failure — a 429/500 resolves fine and
      // would leave the optimistic heart filled with nothing written.
      if (!res.ok) throw new Error("reaction failed");
    } catch {
      setLiked(wasLiked);
      setLikeCount((c) => Math.max(0, c + (wasLiked ? 1 : -1)));
    }
  }, [report.id, sessionId, liked, isSignedIn]);

  const toggleBookmark = useCallback(async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (bookmarkLoading) return;
    saveTouchedRef.current = true;
    setBookmarkLoading(true);
    const wasSaved = bookmarked;
    setBookmarked(!wasSaved);
    try {
      const res = await fetch("/api/user/saved", {
        method: wasSaved ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shareId: report.id }),
      });
      if (!res.ok) throw new Error("save failed");
    } catch {
      setBookmarked(wasSaved);
    } finally {
      setBookmarkLoading(false);
    }
  }, [report.id, bookmarked, bookmarkLoading]);

  const motionSafe = useMotionSafe();

  const archetypes = report.tags?.archetype ?? [];
  const visibleArchetypes = archetypes.slice(0, 3);
  const overflowArchetypes = archetypes.length > 3 ? archetypes.length - 3 : 0;

  const hasTagsSection = !!report.tags?.eventType;

  return (
    <motion.article
      className="relative flex flex-col bg-surface rounded-2xl [&_button]:relative [&_span[title]]:relative border border-border shadow-sm hover:shadow-md hover:border-accent/30 overflow-hidden group card-hover"
      {...motionSafe({
        // Driven by the stagger container that renders the grid (/explore,
        // the Mega guides): the card only animates when the parent runs its
        // "visible" variant, and motionSafe zeroes the transition so the
        // cards are simply there under prefers-reduced-motion.
        variants: {
          hidden: { opacity: 0, y: 12 },
          visible: { opacity: 1, y: 0 },
        },
      })}
    >
      <a
        href={`/s/${report.id}`}
        aria-label={report.tournamentName || report.species.join(" / ")}
        className="absolute inset-0 rounded-2xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      />
      <div className="px-2 py-4 border-b border-border/60 bg-linear-to-br from-accent/10 via-surface-alt/50 to-surface-alt">
        <div className="mx-auto max-w-xs">
          <div className="grid grid-cols-6 place-items-center">
            {report.species.map((species, i) => (
              <FallbackSprite key={i} species={species} size={48} className="w-full max-w-12 aspect-square h-auto object-contain" loading="lazy" />
            ))}
            {Array.from({ length: Math.max(0, 6 - report.species.length) }).map(
              (_, i) => (
                <div
                  key={`empty-${i}`}
                  className="w-full max-w-12 aspect-square h-auto rounded-full bg-surface-alt"
                />
              ),
            )}
          </div>
        </div>
      </div>

      <div className="p-4 pb-2 flex flex-col flex-1 gap-2">
        <div className="flex items-start justify-between gap-1.5">
          <h3 className="text-base font-bold text-text-primary leading-snug group-hover:text-accent transition-colors line-clamp-2 break-words">
            {report.tournamentName || report.species.join(" / ")}
          </h3>
          {report.placement && (
            <span className={`flex-shrink-0 inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 text-[10px] font-extrabold rounded-md tracking-wide ${getPlacementStyle(report.placement)}`}>
              {(report.placement === "1st" || report.placement === "Top 4") && (
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" stroke="none" className="flex-shrink-0" aria-hidden="true">
                  <path d="M12 2l2.4 7.4h7.6l-6 4.6 2.3 7.4L12 16.8l-6.3 4.6 2.3-7.4-6-4.6h7.6z" />
                </svg>
              )}
              {report.placement}
            </span>
          )}
        </div>

        {visibleArchetypes.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {visibleArchetypes.map((a) => (
              <span key={a} className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-accent/10 text-accent">{a}</span>
            ))}
            {overflowArchetypes > 0 && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-surface-alt text-text-tertiary">+{overflowArchetypes}</span>
            )}
          </div>
        )}

        {report.creatorName && (
          <p className="text-xs text-text-secondary flex items-center gap-1 flex-wrap">
            <span>{t.byCreator}</span>
            <a
              href={`/creator/${encodeURIComponent(report.creatorName!)}`}
              className="relative font-semibold text-text-secondary hover:text-accent hover:underline transition-colors inline-flex items-center gap-1"
              onClick={(e) => e.stopPropagation()}
            >
              {report.creatorName}
              {report.isVerified && (
                <span title="Verified creator">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" className="text-blue-500 flex-shrink-0" aria-hidden="true">
                    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" />
                    <circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" strokeWidth="2" />
                  </svg>
                </span>
              )}
            </a>
            {report.collaborators && report.collaborators.length > 0 && (
              <>
                <span className="text-text-tertiary">collabed with</span>
                {report.collaborators.slice(0, 2).map((name, i) => (
                  <span key={name}>
                    {i > 0 && <span className="text-text-tertiary">, </span>}
                    <a
                      href={`/creator/${encodeURIComponent(name)}`}
                      className="relative font-semibold hover:text-accent transition-colors"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {name}
                    </a>
                  </span>
                ))}
                {report.collaborators.length > 2 && (
                  <span className="text-text-tertiary">+{report.collaborators.length - 2}</span>
                )}
              </>
            )}
          </p>
        )}

        {report.forkedFromCreator && (
          <p className="text-[10px] text-text-tertiary inline-flex items-center gap-1">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0" aria-hidden="true">
              <circle cx="12" cy="18" r="3" />
              <circle cx="6" cy="6" r="3" />
              <circle cx="18" cy="6" r="3" />
              <path d="M18 9v1a2 2 0 01-2 2H8a2 2 0 01-2-2V9" />
              <line x1="12" y1="12" x2="12" y2="15" />
            </svg>
            <span>Duplicated from</span>
            <a
              href={`/creator/${encodeURIComponent(report.forkedFromCreator)}`}
              className="relative font-semibold text-text-secondary hover:text-accent transition-colors"
              onClick={(e) => e.stopPropagation()}
            >
              {report.forkedFromCreator}
            </a>
          </p>
        )}

        {(report.tags?.regulation || hasTagsSection || report.hasRental) && (
          <div className="flex flex-wrap gap-1">
            {report.tags?.regulation && (
              <span
                className={`text-[11px] font-bold px-2 py-1 rounded-md bg-surface-alt text-text-secondary inline-flex items-center gap-1 ${
                  report.tags.regulationAutoDetected ? "border border-dashed border-text-secondary" : ""
                }`}
                title={report.tags.regulationAutoDetected
                  ? "Auto-detected from team composition — not confirmed by the creator"
                  : undefined}
              >
                {report.tags.regulation}
                {report.tags.regulationAutoDetected && (
                  <span className="text-[8px] opacity-70 uppercase">auto</span>
                )}
              </span>
            )}
            {hasTagsSection && (
              <span className="text-[11px] font-semibold px-2 py-1 rounded-md bg-surface-alt text-text-secondary">{report.tags!.eventType}</span>
            )}
            {report.hasRental && (
              <span
                className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-0.5"
                title="Rental code available"
              >
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="11" width="18" height="11" rx="2" />
                  <path d="M7 11V7a5 5 0 0110 0v4" />
                </svg>
                Rental
              </span>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 mt-auto pt-2 border-t border-border/60">
          <div className="flex items-center gap-2.5">
            {isSignedIn ? (
              <button
                type="button"
                onClick={toggleLike}
                aria-label={liked ? "Unlike report" : "Like report"}
                aria-pressed={liked}
                className="inline-flex items-center justify-center gap-1 min-h-[44px] min-w-[44px] -my-1.5 -mx-1 text-[10px] cursor-pointer hover:scale-110 active:scale-95 transition-transform"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill={liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={liked ? "text-red-500" : "text-text-tertiary hover:text-red-400 transition-colors"} aria-hidden="true">
                  <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" />
                </svg>
                <span className={`font-bold ${liked || likeCount > 0 ? "text-text-secondary" : "text-text-tertiary"}`} aria-hidden="true">{likeCount}</span>
              </button>
            ) : (
              <SignInButton mode="modal">
                <button
                  type="button"
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
                  aria-label="Like report (sign in required)"
                  aria-pressed={false}
                  className="inline-flex items-center justify-center gap-1 min-h-[44px] min-w-[44px] -my-1.5 -mx-1 text-[10px] cursor-pointer hover:scale-110 active:scale-95 transition-transform"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill={likeCount > 0 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={likeCount > 0 ? "text-red-500" : "text-text-tertiary hover:text-red-400 transition-colors"} aria-hidden="true">
                    <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" />
                  </svg>
                  <span className={`font-bold ${likeCount > 0 ? "text-text-secondary" : "text-text-tertiary"}`} aria-hidden="true">{likeCount}</span>
                </button>
              </SignInButton>
            )}
            {!isOwnReport && (
              isSignedIn ? (
                <button
                  type="button"
                  onClick={toggleBookmark}
                  disabled={bookmarkLoading}
                  className="inline-flex items-center justify-center gap-0.5 min-h-[44px] min-w-[44px] -my-1.5 -mx-1 text-[10px] cursor-pointer hover:scale-110 active:scale-95 transition-transform"
                  aria-label={bookmarked ? "Unsave report" : "Save report"}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill={bookmarked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={bookmarked ? "text-accent" : "text-text-tertiary hover:text-accent transition-colors"} aria-hidden="true">
                    <path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z" />
                  </svg>
                </button>
              ) : (
                <SignInButton mode="modal">
                  <button
                    type="button"
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
                    className="inline-flex items-center justify-center gap-0.5 min-h-[44px] min-w-[44px] -my-1.5 -mx-1 text-[10px] cursor-pointer hover:scale-110 active:scale-95 transition-transform"
                    aria-label="Save report"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-text-tertiary hover:text-accent transition-colors" aria-hidden="true">
                      <path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z" />
                    </svg>
                  </button>
                </SignInButton>
              )
            )}
            {(report.commentCount ?? 0) > 0 && (
              <span className="inline-flex items-center gap-0.5 text-text-tertiary" aria-label={`${report.commentCount} comments`}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
                </svg>
                <span className="text-[10px] font-bold" aria-hidden="true">{report.commentCount}</span>
              </span>
            )}
          </div>
          <span className="text-xs text-text-secondary font-medium">
            {relativeTime(report.createdAt)}
          </span>
        </div>
      </div>
    </motion.article>
  );
}
