"use client";

// Pieces of the shared-report social section, moved verbatim out of
// HomePageClient.tsx. CommentSection and TeamCardCTA stay there (dynamic imports).
import { SignInButton } from "@clerk/nextjs";
import { buttonClass } from "@/components/ui/Button";
import { ForkIcon } from "@/components/ui/icons";
import { CreatorLink } from "@/components/social/CreatorLink";
import { ViewCount } from "@/components/social/ViewCount";

interface SharedReportActionsProps {
  creatorName: string | undefined;
  collaboratorNames: string[];
  viewCount: number;
  isOwner: boolean;
  isPublic: boolean;
  isSignedIn: boolean | undefined;
  forkStatus: "idle" | "forking" | "error";
  onFork: () => void;
}

/** Creator info + secondary actions (fork). Owners and collaborators get the editor with the Share dialog instead. */
export function SharedReportActions({
  creatorName,
  collaboratorNames,
  viewCount,
  isOwner,
  isPublic,
  isSignedIn,
  forkStatus,
  onFork,
}: SharedReportActionsProps) {
  return (
    <div className="flex items-center gap-2 sm:gap-4 flex-wrap">
      {creatorName && (
        <div className="flex items-center gap-1 flex-wrap">
          <CreatorLink name={creatorName} />
          {collaboratorNames && collaboratorNames.length > 0 && (
            <>
              <span className="text-xs text-text-tertiary">&amp;</span>
              {collaboratorNames.map((name, i) => (
                <span key={name} className="flex items-center gap-1">
                  {i > 0 && <span className="text-xs text-text-tertiary">,</span>}
                  <a
                    href={`/creator/${encodeURIComponent(name)}`}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center text-sm font-semibold text-text-secondary hover:text-accent transition-colors"
                  >
                    {name}
                  </a>
                </span>
              ))}
            </>
          )}
        </div>
      )}
      <ViewCount count={viewCount} />
      {/* Fork button — only on public reports, and only for non-owners.
          Unlisted reports cannot be forked: possession of the link grants
          view, not the right to copy the team into a new report. */}
      {isPublic && !isOwner && (
        isSignedIn ? (
          <button
            type="button"
            onClick={onFork}
            disabled={forkStatus === "forking"}
            className={buttonClass({ variant: "secondary", size: "sm", className: forkStatus === "error" ? "border-danger text-danger" : "disabled:cursor-wait" })}
            title="Fork this report — copy the team, notes, calcs, and matchup plans into a new report you own. The new report will link back to this one."
          >
            <ForkIcon width="14" height="14" />
            {forkStatus === "forking"
              ? "Forking…"
              : forkStatus === "error"
                ? "Fork failed"
                : "Fork report"}
          </button>
        ) : (
          <SignInButton mode="modal">
            <button
              type="button"
              className={buttonClass({ variant: "secondary", size: "sm" })}
              title="Sign in to fork this report into your own editable copy"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="18" r="3" />
                <circle cx="6" cy="6" r="3" />
                <circle cx="18" cy="6" r="3" />
                <path d="M18 9v1a2 2 0 01-2 2H8a2 2 0 01-2-2V9" />
                <line x1="12" y1="12" x2="12" y2="15" />
              </svg>
              Fork report
            </button>
          </SignInButton>
        )
      )}
      {/* Save toggle lives in the Navbar overflow menu (single source
          of truth) — having two copies fired /api/user/saved twice on
          mount and the late initial fetch could overwrite the user's
          optimistic toggle. */}
    </div>
  );
}

/** Shown in place of the comment section when the creator turned comments off. */
export function CommentsDisabledNotice() {
  return (
    <div className="flex items-center gap-2 px-4 py-3 bg-surface-alt/50 border border-border rounded-xl text-xs text-text-tertiary">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
        <line x1="9" y1="9" x2="15" y2="15" />
        <line x1="15" y1="9" x2="9" y2="15" />
      </svg>
      <span>Comments are turned off by the creator.</span>
    </div>
  );
}
