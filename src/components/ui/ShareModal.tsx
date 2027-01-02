"use client";

import { useState, useEffect, useRef } from "react";
import { buttonClass } from "@/components/ui/Button";
import { createPortal } from "react-dom";
import { usePostHog } from "@/components/providers/PostHogProvider";
import { TeamCardExport } from "@/components/ui/TeamCardExport";
import { teamCardMembers, type TeamCardSource } from "@/lib/utils/team-card";
import { CollaboratorPanel } from "@/components/social/CollaboratorPanel";
import { CopyError } from "@/components/ui/CopyError";
import { useCopy } from "@/hooks/useCopy";
import { useTranslation } from "@/lib/i18n";
import en from "@/lib/i18n/translations/en";
import type { ReportTags } from "@/lib/data/tags";
import {
  CloseIcon,
  CheckIcon,
  WarningTriangleIcon,
  LockIcon,
  ShareIcon,
  ExternalLinkIcon,
  CopyIcon,
  GlobeIcon,
  LinkIcon,
} from "@/components/ui/icons";

interface ShareModalProps {
  publicUrl: string;
  /** Saved report ID used for account-based private collaboration. */
  reportId?: string;
  teamSpecies: string[];
  /** The team as the report shows it, for the team card. */
  teamCard: TeamCardSource;
  /** Raw Showdown-format paste text for the "Copy Paste" action. */
  showdownPaste?: string;
  /**
   * Optional in-game rental code. When non-empty, the modal surfaces a
   * prominent "Rental code" copy block so viewers can grab the team in
   * Play! Pokémon's official rental system alongside the paste.
   */
  rentalCode?: string;
  teamName?: string;
  tournamentName?: string;
  creatorName?: string;
  placement?: string;
  isPublic: boolean;
  isUnlisted?: boolean;
  isOwner?: boolean;
  /**
   * When true, the modal is being opened by a read-only viewer of someone
   * else's report (guest or logged-in non-owner/non-collaborator). Hides
   * the visibility toggle, comments toggle, publish prompt, and edit-link
   * bookmark warning — none of which apply to viewers — and changes the
   * header copy so it doesn't imply the viewer just saved something.
   */
  viewerMode?: boolean;
  /** The report was saved, but the browser refused to copy its link. */
  linkCopyFailed?: boolean;
  onTogglePublic: (v: boolean) => void;
  /** Called when the user changes visibility to a specific (isPublic, isUnlisted) combo. */
  /** `tags` is there only when the Explore offer adds the tag that the report did not have. */
  onSetVisibility?: (isPublic: boolean, isUnlisted: boolean, tags?: ReportTags) => void;
  allowComments: boolean;
  onToggleComments: (v: boolean) => void;
  onClose: () => void;
  tags?: ReportTags;
  warnings?: string[];
  /** Error returned from the server when a visibility toggle fails (e.g. 403 owner mismatch). */
  publishError?: string | null;
  /** The regulation that a report without a tag gets when the author shows it on Explore. */
  suggestedRegulation?: string;
  /** Called after the user dismisses or the UI consumes a publishError. */
  onClearPublishError?: () => void;
}

export function ShareModal({
  publicUrl,
  reportId,
  teamSpecies,
  teamCard,
  showdownPaste,
  rentalCode,
  teamName,
  tournamentName,
  creatorName,
  placement,
  isPublic,
  isUnlisted = false,
  isOwner = true,
  viewerMode = false,
  linkCopyFailed = false,
  onTogglePublic,
  onSetVisibility,
  allowComments,
  onToggleComments,
  onClose,
  tags,
  warnings = [],
  publishError = null,
  suggestedRegulation,
  onClearPublishError,
}: ShareModalProps) {
  const posthog = usePostHog();
  const team = teamCardMembers(teamCard);
  const { t: tRaw } = useTranslation();
  // Fall back to English for any untranslated (empty string) keys
  const t = new Proxy(tRaw, {
    get(target, key: string) {
      const val = target[key as keyof typeof tRaw];
      return val !== "" ? val : en[key as keyof typeof en];
    },
  }) as typeof en;
  const link = useCopy(linkCopyFailed ? "error" : "idle");
  const discord = useCopy();
  const embed = useCopy();
  const teamPaste = useCopy();
  const rental = useCopy();
  // Screen-reader announcement for copy actions — the visual "Copied!" flips
  // are invisible to assistive tech without a live region.
  // It names the latest copy: an earlier button can still show its own.
  const [lastCopy, setLastCopy] = useState<{ button: "link" | "discord" | "embed" | "teamPaste" | "rental"; text: string }>({ button: "link", text: "" });
  const copyAnnouncement = { link, discord, embed, teamPaste, rental }[lastCopy.button].status === "copied" ? lastCopy.text : "";
  const [publicConfirmDismissed, setPublicConfirmDismissed] = useState(false);
  const [tagError, setTagError] = useState(false);
  const [creatorError, setCreatorError] = useState(false);
  const [justPublished, setJustPublished] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  // Detect Web Share API support client-side only (SSR-safe)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- navigator is client-only; reading it in render would break hydration
    setCanNativeShare(typeof navigator !== "undefined" && "share" in navigator);
  }, []);

  const modalRef = useRef<HTMLDivElement>(null);
  const titleId = "share-modal-title";

  // A short URL is backed by the database. The long one carries the team itself.
  const isShortUrl = publicUrl.includes("/s/") && !publicUrl.includes("#data=");
  const hasTags = !!(tags?.regulation || tags?.eventType || (tags?.archetype && tags.archetype.length > 0));
  const hasCreator = !!creatorName?.trim();

  // An error stops showing as soon as its requirement is met while the modal is open.
  const showTagError = tagError && !hasTags;
  const showCreatorError = creatorError && !hasCreator;

  const hasWarnings = warnings.length > 0;
  const isPrivate = !viewerMode && !isPublic && !isUnlisted;

  // Link-only stays the default. This only shortens the way to Explore: the name and the tag that the
  // report needs are already filled in and shown, and nothing is published before the tap.
  const showExploreOffer = isOwner && !viewerMode && !isPublic && isShortUrl && !!onSetVisibility;
  const offerTag = tags?.regulation || tags?.eventType || tags?.archetype?.[0] || suggestedRegulation;
  const offerBlocker = hasWarnings
    ? "Fix the warnings on this report first. Then you can show it on Explore."
    : !hasCreator ? "Add your name in the \"By\" field first. Then you can show this report on Explore."
    : !offerTag ? "Add a tag to this report first. Then you can show it on Explore."
    : null;
  const showOnExplore = () => {
    if (offerBlocker) return;
    onClearPublishError?.();
    setJustPublished(true);
    setPublicConfirmDismissed(true);
    onSetVisibility?.(true, false, hasTags ? undefined : { ...tags, regulation: offerTag, regulationAutoDetected: true });
    posthog?.capture("share_explore_offer_accepted", { tag_prefilled: !hasTags });
  };

  const handleTogglePublic = (v: boolean) => {
    // Block publishing to Explore when team has warnings/errors
    if (v && hasWarnings) return;
    if (v && !hasCreator) {
      setCreatorError(true);
      return;
    }
    if (v && !hasTags) {
      setTagError(true);
      return;
    }
    setTagError(false);
    setCreatorError(false);
    // Celebrate the transition from private → public
    if (v && !isPublic) {
      setJustPublished(true);
    } else if (!v) {
      setJustPublished(false);
    }
    onTogglePublic(v);
  };

  // Focus trap + Escape handler
  useEffect(() => {
    const modal = modalRef.current;
    if (!modal) return;

    // Remember the element that had focus before the modal opened so we can restore it on close
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const focusableSelectors =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    // Focus first focusable element on mount
    const firstFocusable = modal.querySelector<HTMLElement>(focusableSelectors);
    firstFocusable?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab") return;

      const focusable = Array.from(modal.querySelectorAll<HTMLElement>(focusableSelectors));
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      // Restore focus to the element that triggered the modal
      previouslyFocused?.focus();
    };
  }, [onClose]);

  // Extract share ID for embed snippet (only available for short /s/ URLs)
  const shareIdMatch = publicUrl.match(/\/s\/([^/?#]+)/);
  const shareId = shareIdMatch ? shareIdMatch[1] : null;
  // The embed page shows public reports only.
  const embedUrl = shareId && isPublic ? `https://pokemonvgcteamreport.com/embed/${shareId}` : null;
  const embedSnippet = embedUrl
    ? `<iframe src="${embedUrl}" width="100%" height="500" style="border:none;border-radius:8px;" title="VGC Team Report" loading="lazy"></iframe>`
    : null;

  const handleCopyEmbed = async () => {
    if (!embedSnippet || !(await embed.copy(embedSnippet))) return;
    setLastCopy({ button: "embed", text: "Embed code copied to clipboard" });
    posthog?.capture("share_embed_copied", { has_tournament: !!tournamentName });
  };

  const displayUrl = isShortUrl
    ? publicUrl
    : publicUrl.replace(/^https?:\/\//, "").split("#")[0] + "/...";

  const speciesText = teamSpecies.join(" / ");

  const achievementHeadline = (() => {
    if (placement && tournamentName) return `${placement} at ${tournamentName} with ${speciesText}`;
    if (tournamentName) return `${tournamentName}: ${speciesText}`;
    if (placement) return `${placement} — ${speciesText}`;
    return speciesText;
  })();

  const twitterText = `${achievementHeadline}\n\n${publicUrl}\n\n#PokemonChampions #VGC\nMade with @VGCTeamReport`;

  const redditTitle = tournamentName
    ? `[Team Report] ${tournamentName}${placement ? ` - ${placement}` : ""}: ${speciesText}`
    : `[Team Report] ${speciesText}`;

  const discordText = `**${achievementHeadline}**${creatorName ? `\nby ${creatorName}` : ""}\n${publicUrl}`;

  const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(twitterText)}`;
  const redditUrl = `https://www.reddit.com/r/VGC/submit?type=link&title=${encodeURIComponent(redditTitle)}&url=${encodeURIComponent(publicUrl)}`;

  const handleCopyLink = async () => {
    if (!(await link.copy(publicUrl))) return;
    setLastCopy({ button: "link", text: "Link copied to clipboard" });
    posthog?.capture("share_link_copied", { is_short_url: isShortUrl });
  };

  const handleCopyDiscord = async () => {
    if (!(await discord.copy(discordText))) return;
    setLastCopy({ button: "discord", text: "Discord message copied to clipboard" });
    posthog?.capture("share_discord_copied", { has_tournament: !!tournamentName });
  };

  const handleCopyPaste = async () => {
    if (!showdownPaste || !(await teamPaste.copy(showdownPaste))) return;
    setLastCopy({ button: "teamPaste", text: "Team paste copied to clipboard" });
    posthog?.capture("share_paste_copied", { has_tournament: !!tournamentName });
  };

  const trimmedRentalCode = rentalCode?.trim() ?? "";
  const hasRentalCode = trimmedRentalCode.length > 0;

  const handleCopyRental = async () => {
    if (!hasRentalCode || !(await rental.copy(trimmedRentalCode))) return;
    setLastCopy({ button: "rental", text: "Rental code copied to clipboard" });
    posthog?.capture("share_rental_code_copied", { has_tournament: !!tournamentName });
  };

  const handleNativeShare = async () => {
    const title = tournamentName
      ? `${tournamentName}${placement ? ` (${placement})` : ""} VGC Team Report`
      : "VGC Team Report";
    try {
      await navigator.share({ title, url: publicUrl });
      posthog?.capture("share_native_used", { has_tournament: !!tournamentName });
    } catch {
      // User cancelled or share failed — silently no-op
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bg-surface border border-border rounded-t-2xl sm:rounded-2xl shadow-2xl max-w-md w-full sm:mx-4 animate-[sheet-up_0.3s_ease-out] sm:animate-fade-in overflow-hidden max-h-[calc(90*var(--dvh))] overflow-y-auto"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {/* Live region: announces copy confirmations to screen readers */}
        <div aria-live="polite" aria-atomic="true" className="sr-only">{copyAnnouncement}</div>

        {/* Drag handle (mobile only) */}
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-border" />
        </div>

        {/* Header */}
        <div className="px-6 pt-3 sm:pt-6 pb-4">
          <div className="flex items-center justify-between mb-1">
            <h3 id={titleId} className="text-lg font-extrabold text-text-primary tracking-tight">
              {viewerMode ? t.shareModalTitleViewer : isPrivate ? t.shareModalTitlePrivate : t.shareModalTitleOwner}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-alt transition-colors cursor-pointer"
              aria-label="Close"
            >
              <CloseIcon width="16" height="16" />
            </button>
          </div>
          {isPrivate ? (
            <>
              <p className="text-sm text-text-secondary">{t.shareModalSubtitlePrivate}</p>
              {isOwner && onSetVisibility && (
                <button type="button" onClick={() => onSetVisibility(false, true)} className={buttonClass({ variant: "secondary", className: "mt-3 w-full" })}>
                  <LinkIcon width="16" height="16" aria-hidden="true" />
                  {t.shareModalMakeLinkOnly}
                </button>
              )}
            </>
          ) : (
            <p className="text-sm text-text-secondary">
              {viewerMode || linkCopyFailed || link.status === "error"
                ? t.shareModalSubtitleViewer
                : t.shareModalSubtitleOwner}
            </p>
          )}
        </div>

        {/* Thank you banner — shown when user just published the team */}
        {justPublished && isPublic && (
          <div className="mx-6 mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 animate-fade-in">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center flex-shrink-0">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-success">
                  <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-extrabold text-text-primary mb-1">
                  {t.shareModalThankYouTitle}
                </p>
                <p className="text-sm text-text-secondary leading-relaxed">
                  {t.shareModalThankYouBody}
                </p>
                <button
                  type="button"
                  onClick={() => setJustPublished(false)}
                  className="mt-2 text-sm font-bold text-accent hover:underline cursor-pointer"
                >
                  {t.shareModalGotIt}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setJustPublished(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-alt transition-colors cursor-pointer flex-shrink-0"
                aria-label="Dismiss thank you message"
              >
                <CloseIcon width="14" height="14" />
              </button>
            </div>
          </div>
        )}

        {/* Team card preview — shown FIRST so users see what they're sharing
            before any URL/social actions. Download button stays in the social
            grid below (full TeamCardExport with capture node). */}
        {teamSpecies.length > 0 && (
          <div className="px-6 pb-4">
            <TeamCardExport
              compact
              teamName={teamName}
              playerName={creatorName}
              tournamentName={tournamentName}
              placement={placement}
              format={tags?.regulation}
              team={team}
            />
          </div>
        )}

        {/* URL display */}
        <div className="px-6 pb-4">
          <div
            className="flex min-h-11 items-center gap-2 bg-surface-alt border border-border rounded-xl px-4 py-3 cursor-pointer hover:border-accent/40 transition-colors"
            onClick={handleCopyLink}
            role="button"
            tabIndex={0}
            aria-label="Copy link"
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleCopyLink(); } }}
          >
            <span className="min-w-0 text-sm text-text-secondary break-all flex-1 font-[family-name:var(--font-mono)]">
              {displayUrl}
            </span>
            <span className="text-xs font-bold text-accent flex-shrink-0">
              {link.status === "copied" ? t.copied : t.copy}
            </span>
          </div>
          <CopyError status={link.status} className="mt-2" />
          <p className="mt-2 text-sm leading-relaxed text-text-secondary" aria-live="polite">
            {isPublic
              ? t.shareModalVisibilityPublicActive
              : isUnlisted
                ? t.shareModalVisibilityUnlistedActive
                : t.shareModalVisibilityPrivateActive}
          </p>
          {!isShortUrl && (
            <p className="text-sm text-warning mt-2 flex items-center gap-2">
              <WarningTriangleIcon width="12" height="12" className="flex-shrink-0" />
              {t.shareModalLongLinkWarning}
            </p>
          )}
        </div>

        {showExploreOffer && (
          <section aria-labelledby="explore-offer" className="mx-6 mb-4 rounded-xl border border-border bg-surface-alt p-4">
            <h4 id="explore-offer" className="text-sm font-bold text-text-primary">Want other players to find this team?</h4>
            {offerBlocker ? (
              <p className="mt-1 text-sm leading-relaxed text-text-secondary">{offerBlocker}</p>
            ) : (
              <>
                <p className="mt-1 wrap-break-word text-sm leading-relaxed text-text-secondary">
                  Explore lists it under your name, <strong className="text-text-primary">{creatorName?.trim()}</strong>, with the tag <strong className="text-text-primary">{offerTag}</strong>. You can undo this below at any time.
                </p>
                <button type="button" onClick={showOnExplore} className={buttonClass({ variant: "secondary", className: "mt-3 w-full" })}>
                  <GlobeIcon width="16" height="16" aria-hidden="true" />
                  Show this report on Explore
                </button>
              </>
            )}
            {publishError && <p role="alert" className="mt-3 text-sm font-semibold text-danger">{publishError}</p>}
          </section>
        )}

        {/* Rental code — surfaced prominently when present; the most viral
            sharing mechanic in VGC (paste + rental code together = instant
            Play! Pokémon use). Shown above all social/share actions. */}
        {hasRentalCode && (
          <div className="px-6 pb-4">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center flex-shrink-0">
                  <LockIcon width="18" height="18" className="text-warning" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-warning mb-1">
                    Rental code
                  </p>
                  <p className="text-base font-mono font-bold text-text-primary tracking-wide break-all">
                    {trimmedRentalCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyRental}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg bg-amber-500 text-[#0B0B1A] text-sm font-bold hover:bg-amber-600 active:scale-95 transition-all cursor-pointer flex-shrink-0 px-3"
                  aria-label={rental.status === "copied" ? "Rental code copied" : "Copy rental code"}
                >
                  {rental.status === "copied" ? (
                    <CheckIcon width="16" height="16" strokeWidth="2.5" aria-hidden="true" />
                  ) : (
                    <span>Copy</span>
                  )}
                </button>
              </div>
            </div>
            <CopyError status={rental.status} className="mt-2" />
          </div>
        )}

        {/* Native share — PRIMARY action on mobile (shown first, full-width, above all other options) */}
        {canNativeShare && (
          <div className="sm:hidden px-6 pb-4">
            <button
              type="button"
              onClick={handleNativeShare}
              className={buttonClass({ className: "w-full" })}
            >
              <ShareIcon width="18" height="18" />
              {t.shareModalNativeShare}
            </button>
            <p className="text-sm text-text-tertiary text-center mt-2">{t.shareModalNativeShareSubtitle}</p>
          </div>
        )}

        {/* Social buttons — only shown for short URLs */}
        <div className={`px-6 pb-6 grid grid-cols-1 gap-2 ${!isShortUrl ? "opacity-40 pointer-events-none" : ""}`}>
          {/* "Or share to:" section label — shown on mobile when native share is available */}
          {canNativeShare && (
            <p className="sm:hidden text-sm font-semibold text-text-tertiary mb-1">Or share to:</p>
          )}
          {/* Twitter/X */}
          <a
            href={twitterUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              posthog?.capture("share_twitter_clicked", { has_tournament: !!tournamentName, has_placement: !!placement });
            }}
            className="flex items-center gap-3 px-4 py-3 bg-surface-alt border border-border rounded-xl hover:border-accent/40 hover:bg-accent-surface/30 transition-all group"
          >
            <div className="w-9 h-9 rounded-lg bg-[#000] flex items-center justify-center flex-shrink-0">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="white">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                {t.shareModalPostOnTwitter}
              </div>
              <div className="text-xs text-text-tertiary">
                {t.shareModalTwitterSubtitle}
              </div>
            </div>
            <ExternalLinkIcon width="14" height="14" className="text-text-tertiary group-hover:text-accent transition-colors flex-shrink-0" />
          </a>

          {/* Reddit */}
          <a
            href={redditUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              posthog?.capture("share_reddit_clicked", { has_tournament: !!tournamentName });
            }}
            className="flex items-center gap-3 px-4 py-3 bg-surface-alt border border-border rounded-xl hover:border-accent/40 hover:bg-accent-surface/30 transition-all group"
          >
            <div className="w-9 h-9 rounded-lg bg-[#FF4500] flex items-center justify-center flex-shrink-0">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="white">
                <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                {t.shareModalPostOnReddit}
              </div>
              <div className="text-xs text-text-tertiary">
                {t.shareModalRedditSubtitle}
              </div>
            </div>
            <ExternalLinkIcon width="14" height="14" className="text-text-tertiary group-hover:text-accent transition-colors flex-shrink-0" />
          </a>

          {/* Discord */}
          <button
            type="button"
            onClick={handleCopyDiscord}
            className="flex items-center gap-3 px-4 py-3 bg-surface-alt border border-border rounded-xl hover:border-accent/40 hover:bg-accent-surface/30 transition-all group cursor-pointer text-left w-full"
          >
            <div className="w-9 h-9 rounded-lg bg-[#5865F2] flex items-center justify-center flex-shrink-0">
              <svg width="18" height="14" viewBox="0 0 24 18" fill="white">
                <path d="M20.317 1.492a19.7 19.7 0 0 0-4.885-1.516.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.7 19.7 0 0 0 3.677 1.492.07.07 0 0 0 3.642 1.52C.533 6.093-.319 10.555.099 14.961a.08.08 0 0 0 .031.055 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.227-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.01c3.927 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .079.009c.12.099.245.198.372.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.06.06 0 0 0-.031-.02zM8.02 12.278c-1.183 0-2.157-1.086-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.332-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.086-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.332-.946 2.418-2.157 2.418z" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                {discord.status === "copied" ? t.shareModalCopiedForDiscord : t.shareModalCopyForDiscord}
              </div>
              <div className="text-xs text-text-tertiary">
                {t.shareModalDiscordSubtitle}
              </div>
            </div>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-text-tertiary group-hover:text-accent transition-colors flex-shrink-0">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
            </svg>
          </button>
          <CopyError status={discord.status} />

          {/* Copy Paste — shown only when showdownPaste is available */}
          {showdownPaste && (
            <button
              type="button"
              onClick={handleCopyPaste}
              className="flex items-center gap-3 px-4 py-3 bg-surface-alt border border-border rounded-xl hover:border-accent/40 hover:bg-accent-surface/30 transition-all group cursor-pointer text-left w-full"
            >
              <div className="w-9 h-9 rounded-lg bg-surface border border-border flex items-center justify-center flex-shrink-0">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-text-secondary group-hover:text-accent transition-colors">
                  <polyline points="16 18 22 12 16 6" />
                  <polyline points="8 6 2 12 8 18" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                  {teamPaste.status === "copied" ? t.shareModalPasteCopied : t.shareModalCopyPaste}
                </div>
                <div className="text-xs text-text-tertiary">
                  {t.shareModalPasteSubtitle}
                </div>
              </div>
              <CopyIcon width="14" height="14" className="text-text-tertiary group-hover:text-accent transition-colors flex-shrink-0" />
            </button>
          )}
          <CopyError status={teamPaste.status} />

          {/* Native share — shown in the list on desktop only; on mobile the primary version is shown above */}
          {canNativeShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="hidden sm:flex items-center gap-3 px-4 py-3 bg-surface-alt border border-border rounded-xl hover:border-accent/40 hover:bg-accent-surface/30 transition-all group cursor-pointer text-left w-full"
            >
              <div className="w-9 h-9 rounded-lg bg-accent flex items-center justify-center flex-shrink-0">
                <ShareIcon width="16" height="16" stroke="white" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                  {t.shareModalNativeShare}
                </div>
                <div className="text-xs text-text-tertiary">
                  {t.shareModalNativeShareSubtitle}
                </div>
              </div>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-text-tertiary group-hover:text-accent transition-colors flex-shrink-0">
                <line x1="7" y1="17" x2="17" y2="7" />
                <polyline points="7 7 17 7 17 17" />
              </svg>
            </button>
          )}

          {/* Download Team Card */}
          {teamSpecies.length > 0 && (
            <div className="relative">
              <TeamCardExport
                teamName={teamName}
                playerName={creatorName}
                tournamentName={tournamentName}
                placement={placement}
                format={tags?.regulation}
                team={team}
                onExported={() => posthog?.capture("team_card_downloaded", { has_tournament: !!tournamentName })}
              />
            </div>
          )}
        </div>

        {/* Embed snippet — only for a public report with a short /s/ URL */}
        {embedSnippet && (
          <div className="px-6 pb-6 border-t border-border pt-4">
            <p className="text-sm font-semibold text-text-secondary mb-2">
              {t.shareModalEmbedLabel}
            </p>
            <div
              className="flex items-start gap-2 bg-surface-alt border border-border rounded-xl px-4 py-3 cursor-pointer hover:border-accent/40 transition-colors group"
              onClick={handleCopyEmbed}
              role="button"
              tabIndex={0}
              aria-label="Copy embed code"
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleCopyEmbed(); } }}
            >
              <code className="text-xs text-text-secondary font-[family-name:var(--font-mono)] break-all flex-1 leading-relaxed select-all">
                {embedSnippet}
              </code>
              <span className="text-xs font-bold text-accent flex-shrink-0 group-hover:text-accent transition-colors mt-1">
                {embed.status === "copied" ? t.copied : t.copy}
              </span>
            </div>
            <CopyError status={embed.status} className="mt-2" />
            <p className="text-sm text-text-tertiary mt-2 leading-relaxed">
              {t.shareModalEmbedNote}
            </p>
          </div>
        )}

        {/* Public confirmation prompt — shown when sharing publicly, asks user to confirm */}
        {!viewerMode && isPublic && !publicConfirmDismissed && isOwner && (
          <div className={`mx-6 mb-4 rounded-xl border p-4 ${hasWarnings || !hasCreator || !hasTags ? "border-amber-500/30 bg-amber-500/5" : "border-accent/30 bg-accent-surface/20"}`}>
            {hasWarnings ? (
              <>
                <p className="text-sm font-semibold text-text-primary mb-1">
                  {t.shareModalFixWarningsTitle}
                </p>
                <p className="text-sm text-text-secondary mb-1">
                  Your report has {warnings.length} warning{warnings.length > 1 ? "s" : ""}. Resolve them to publish on Explore. You can still share privately and collaborate.
                </p>
              </>
            ) : !hasCreator || !hasTags ? (
              <>
                <p className="text-sm font-semibold text-text-primary mb-1">
                  {t.shareModalAlmostReadyTitle}
                </p>
                <p className="text-sm text-text-secondary mb-1">
                  Public reports need {!hasCreator && !hasTags ? "an author name and at least one tag" : !hasCreator ? "an author name in the \"By\" field" : "at least one tag (regulation, event type, or archetype)"}. Add {!hasCreator && !hasTags ? "them" : "it"} and your team will appear on Explore.
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-text-primary mb-1">
                  {t.shareModalPublicConfirmTitle}
                </p>
                <p className="text-sm text-text-secondary mb-3">
                  {t.shareModalPublicConfirmBody}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPublicConfirmDismissed(true)}
                    className={buttonClass()}
                  >
                    {t.shareModalYesPublish}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleTogglePublic(false);
                      setPublicConfirmDismissed(true);
                    }}
                    className="px-4 py-3 text-sm font-bold rounded-lg text-text-tertiary hover:text-text-secondary hover:bg-surface-alt transition-colors cursor-pointer"
                  >
                    {t.shareModalKeepPrivate}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Visibility picker — only owner can change; blocked when warnings exist.
            Hidden entirely in viewer mode since it's irrelevant to someone
            who's just sharing someone else's report. */}
        {!viewerMode && (
        <div className="px-6 py-4 border-t border-border">
          <p id="share-visibility-label" className="text-sm font-semibold text-text-tertiary mb-3">{t.shareModalVisibilityLabel}</p>
          {/* 3-state picker: Private | Unlisted | Public */}
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="share-visibility-label">
            {/* Private */}
            <button
              type="button"
              role="radio"
              aria-checked={!isPublic && !isUnlisted}
              disabled={!isOwner}
              onClick={() => {
                if (!isOwner) return;
                if (onSetVisibility) onSetVisibility(false, false);
                else handleTogglePublic(false);
              }}
              className={`flex flex-col items-center gap-2 px-3 py-3 rounded-xl border transition-all ${
                !isPublic && !isUnlisted
                  ? "bg-surface border-accent/50 shadow-sm shadow-accent/10"
                  : isOwner ? "bg-surface-alt border-border hover:border-accent/30 cursor-pointer" : "bg-surface-alt border-border cursor-not-allowed opacity-50"
              }`}
            >
              <LockIcon width="18" height="18" className={!isPublic && !isUnlisted ? "text-accent" : "text-text-tertiary"} />
              <span className={`text-xs font-bold leading-none ${!isPublic && !isUnlisted ? "text-accent" : "text-text-tertiary"}`}>{t.shareModalPrivate}</span>
              <span className="text-xs text-text-tertiary leading-tight text-center">{t.shareModalPrivateDesc}</span>
            </button>
            {/* Unlisted */}
            <button
              type="button"
              role="radio"
              aria-checked={isUnlisted && !isPublic}
              disabled={!isOwner}
              onClick={() => {
                if (!isOwner) return;
                if (onSetVisibility) onSetVisibility(false, true);
                else handleTogglePublic(false);
              }}
              className={`flex flex-col items-center gap-2 px-3 py-3 rounded-xl border transition-all ${
                isUnlisted && !isPublic
                  ? "bg-surface border-amber-500/50 shadow-sm shadow-amber-500/10"
                  : isOwner ? "bg-surface-alt border-border hover:border-amber-500/30 cursor-pointer" : "bg-surface-alt border-border cursor-not-allowed opacity-50"
              }`}
            >
              <LinkIcon width="18" height="18" className={isUnlisted && !isPublic ? "text-warning" : "text-text-tertiary"} />
              <span className={`text-xs font-bold leading-none ${isUnlisted && !isPublic ? "text-warning" : "text-text-tertiary"}`}>{t.shareModalUnlisted}</span>
              <span className="text-xs text-text-tertiary leading-tight text-center">{t.shareModalUnlistedDesc}</span>
            </button>
            {/* Public */}
            <button
              type="button"
              role="radio"
              aria-checked={isPublic}
              disabled={!isOwner || hasWarnings}
              onClick={() => {
                if (!isOwner || hasWarnings) return;
                if (!hasCreator) { setCreatorError(true); return; }
                if (!hasTags) { setTagError(true); return; }
                setTagError(false);
                setCreatorError(false);
                if (!isPublic) setJustPublished(true);
                if (onSetVisibility) onSetVisibility(true, false);
                else handleTogglePublic(true);
              }}
              className={`flex flex-col items-center gap-2 px-3 py-3 rounded-xl border transition-all ${
                isPublic
                  ? "bg-surface border-emerald-500/50 shadow-sm shadow-emerald-500/10"
                  : isOwner && !hasWarnings ? "bg-surface-alt border-border hover:border-emerald-500/30 cursor-pointer" : "bg-surface-alt border-border cursor-not-allowed opacity-50"
              }`}
            >
              <GlobeIcon width="18" height="18" className={isPublic ? "text-success" : "text-text-tertiary"} />
              <span className={`text-xs font-bold leading-none ${isPublic ? "text-success" : "text-text-tertiary"}`}>{t.shareModalPublicOption}</span>
              <span className="text-xs text-text-tertiary leading-tight text-center">{t.shareModalPublicOptionDesc}</span>
            </button>
          </div>
          {/* Description line */}
          <p className="text-sm text-text-tertiary mt-3 leading-relaxed">
            {!isOwner
              ? t.shareModalVisibilityOwnerOnly
              : hasWarnings && !isPublic
              ? t.shareModalVisibilityFixWarnings
              : isPublic
              ? t.shareModalVisibilityPublicActive
              : isUnlisted
              ? t.shareModalVisibilityUnlistedActive
              : t.shareModalVisibilityPrivateActive}
          </p>

          {isOwner && reportId && !isPublic && !isUnlisted && (
            <div className="mt-4 rounded-xl border border-accent/20 bg-accent-surface/20 p-3">
              <div className="flex items-start gap-3">
                <LockIcon width="16" height="16" className="mt-1 flex-shrink-0 text-accent" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-text-primary">Private account access</p>
                  <p className="mt-1 text-sm leading-relaxed text-text-secondary">
                    Only you and accepted collaborators can open this report. Invite trusted people by account; the bare link stays inaccessible to everyone else.
                  </p>
                  <CollaboratorPanel shareId={reportId} panelId="manage-access-modal" />
                </div>
              </div>
            </div>
          )}

          {/* Creator name error message */}
          {showCreatorError && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-3">
              <WarningTriangleIcon width="14" height="14" className="text-danger flex-shrink-0 mt-1" />
              <p className="text-sm font-semibold text-danger">
                {t.shareModalCreatorError}
              </p>
            </div>
          )}

          {/* Tag error message */}
          {showTagError && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-3">
              <WarningTriangleIcon width="14" height="14" className="text-danger flex-shrink-0 mt-1" />
              <p className="text-sm font-semibold text-danger">
                {t.shareModalTagError}
              </p>
            </div>
          )}

          {/* Server-side publish error (e.g. 403 owner mismatch, 500, network) */}
          {publishError && !showExploreOffer && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-3">
              <WarningTriangleIcon width="14" height="14" className="text-danger flex-shrink-0 mt-1" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-danger">
                  {publishError}
                </p>
                {onClearPublishError && (
                  <button
                    type="button"
                    onClick={onClearPublishError}
                    className="mt-1 text-sm font-semibold text-danger hover:underline"
                  >
                    {t.shareModalDismiss}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
        )}

        {/* Comments toggle — only meaningful for the owner. Viewers can't
            persist this setting, so the toggle is hidden in viewer mode. */}
        {!viewerMode && (
        <div className="px-6 py-3 border-t border-border">
          <button
            type="button"
            role="switch"
            aria-checked={allowComments}
            onClick={() => onToggleComments(!allowComments)}
            className="flex items-center gap-3 w-full text-left group cursor-pointer"
          >
            <div className={`relative inline-flex h-[24px] w-[42px] items-center rounded-full transition-all duration-300 flex-shrink-0 ${
              allowComments ? "bg-accent shadow-md shadow-accent/30" : "bg-border"
            }`}>
              <span className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-all duration-300 ${
                allowComments ? "translate-x-[20px] scale-110" : "translate-x-[3px]"
              }`} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors">
                {allowComments ? t.shareModalCommentsEnabled : t.shareModalEnableComments}
              </div>
              <div className="text-xs text-text-tertiary">
                {allowComments
                  ? t.shareModalCommentsEnabledDesc
                  : t.shareModalCommentsDisabledDesc}
              </div>
            </div>
          </button>
        </div>
        )}

        {/* Footer CTA */}
        <div className="px-6 py-4 bg-surface-alt/50 border-t border-border space-y-3">
          {/* Reinforce that report editing is tied to account access, not a
              browser-stored or copied secret link. */}
          {!viewerMode && (
            <div className="flex items-start gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-3 py-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-success flex-shrink-0 mt-1" aria-hidden="true">
                <rect x="3" y="11" width="18" height="10" rx="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <p className="text-sm text-text-secondary leading-relaxed">
                <span className="font-bold text-text-primary">{t.shareModalBookmarkBold}</span> {t.shareModalBookmarkDesc}
              </p>
            </div>
          )}
          <p className="text-sm text-text-tertiary text-center">
            {t.shareModalGrowthNote}
            <br />
            <span className="font-semibold text-text-secondary">pokemonvgcteamreport.com</span>
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}
