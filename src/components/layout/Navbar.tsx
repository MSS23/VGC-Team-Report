"use client";

import { useState, useRef, useEffect, useId, useMemo } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/Button";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { Toggle } from "@/components/ui/Toggle";
import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import { useTranslation } from "@/lib/i18n";
import { GEN_THEMES } from "@/hooks/useTheme";
import type { GenTheme } from "@/hooks/useTheme";
import type { DraftSaveStatus } from "@/hooks/useAutoDraft";
import { NotificationBell } from "@/components/ui/NotificationBell";
import { hapticLight } from "@/lib/utils/haptics";
import {
  CheckIcon,
  ClockIcon,
  KeyboardIcon,
  PlusIcon,
  EditIcon,
  DumbbellIcon,
  CopyIcon,
  LinkIcon,
  WarningTriangleIcon,
} from "@/components/ui/icons";

// Only rendered in shared/edit views — keep its 379 lines out of the Navbar's
// initial chunk (Finding 3.12).
const VersionHistoryPanel = dynamic(
  () => import("@/components/social/VersionHistoryPanel").then((m) => ({ default: m.VersionHistoryPanel })),
  { ssr: false },
);

interface NavbarProps {
  // Mode flags
  isPresentationStyle: boolean;
  isSharedView: boolean;
  isEditingUnlocked: boolean;
  creatorMode: boolean;

  // Slide info
  currentSlide: number;
  totalSlides: number;
  slideLabels: string[];

  // Tournament info
  tournamentName?: string;
  placement?: string;
  record?: string;

  // Dark mode
  darkMode: boolean;
  onDarkModeChange: (v: boolean) => void;

  // Theme
  genTheme: GenTheme;
  onGenThemeChange: (id: GenTheme) => void;

  // Warnings / save indicator
  warnings: string[];
  saveFlash: boolean;
  autoSaveStatus?: "idle" | "saving" | "saved" | "error";
  draftSaveStatus?: DraftSaveStatus;
  draftSaveError?: string | null;
  onSaveDraft?: () => void | Promise<unknown>;

  // Collaborative sync
  collaborators?: number;
  syncStatus?: string;

  // Share
  isSampleTeam?: boolean;
  shareStatus: string;
  shareButtonText: string;
  lastShareResult?: { updated?: boolean; publicUrl?: string } | null;
  onShareClick: () => void;
  onReshare: () => void;
  onViewerShare?: () => void;
  creatorRequired?: boolean;

  // Ownership
  isOwner: boolean;
  activeShareId?: string | null;
  sessionShareId?: string | null;

  // Undo / redo
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: () => boolean;
  canRedo?: () => boolean;

  // Version comparison
  comparingVersion?: number | null;
  onCompareVersion?: (version: number) => void;
  onClearCompareVersion?: () => void;
  compareLoading?: boolean;

  // Export
  onExportPdf?: (mode?: "all-slides" | "tournament-evs" | "tournament-stats") => void;
  onExportPokepaste?: () => void;
  onCreatePokepaste?: (mode: "ots" | "cts") => void;
  pokepasteCreating?: null | "ots" | "cts";
  onOpenOTSSheet?: () => void;

  // Tournament mode
  tournamentMode?: boolean;
  onSetTournamentMode?: (v: boolean) => void;

  // Actions
  onShowShortcuts: (v: boolean) => void;
  onSetCreatorMode: (v: boolean) => void;
  onSetPresentationMode: (v: boolean) => void;
  /** Owner-only: exit presentation mode AND unlock editing in one tap.
   *  Surfaced as the pencil icon in the top-right while presenting. */
  onEditPresentation?: () => void;
  onReset: () => void;

  // Tour
  onStartTour?: () => void;
}

function getWarningFix(warning: string): string {
  if (warning.includes("EV total") && warning.includes("exceeds")) {
    return "Reduce EVs so the total is 508 or less. Each stat only gains from multiples of 4 EVs, so the usable max is 508 (e.g. 252/252/4).";
  }
  if (warning.includes("No moves found")) {
    return "Add moves to this Pokemon in your PokePaste (lines starting with \"- \").";
  }
  if (warning.includes("No ability specified")) {
    return "Add an \"Ability:\" line to this Pokemon in your PokePaste.";
  }
  return "Check your PokePaste for formatting issues.";
}

/**
 * Parse/validation warnings, on demand.
 *
 * `audience` decides the wording, not whether the warnings exist (VGC-432):
 * the author can go back and fix the paste, so they get the count plus a fix
 * per line; a viewer of a shared report cannot, so they get a quiet marker
 * that the report may be incomplete and the unreadable lines themselves.
 */
function WarningPopover({
  warnings,
  label,
  ariaLabel,
  note,
  audience = "author",
}: {
  warnings: string[];
  label: string;
  /** Accessible name — "3 warnings" alone says nothing about what it belongs to. */
  ariaLabel?: string;
  /** Viewer-facing lead-in shown above the list, in place of the per-line fixes. */
  note?: string;
  audience?: "author" | "viewer";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const isViewer = audience === "viewer";
  const renderedWarnings = useMemo(
    () => warnings.map((w) => ({ w, fix: isViewer ? null : getWarningFix(w) })),
    [warnings, isViewer]
  );

  return (
    // The viewer marker stays visible at 390px: most shared reports are read
    // on a phone, and that reader is the one the dropped lines mislead.
    <div className={`relative ${isViewer ? "inline-block" : "hidden sm:inline-block"}`} ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-label={ariaLabel ?? label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={
          isViewer
            ? "inline-flex min-h-11 items-center gap-1.5 px-2 rounded-lg text-xs font-semibold text-text-secondary hover:text-text-primary hover:bg-surface-alt/60 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-1"
            : "inline-flex min-h-11 items-center text-xs font-bold text-warning hover:text-warning/80 cursor-pointer underline decoration-dotted underline-offset-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-1 rounded-sm"
        }
      >
        {isViewer && <WarningTriangleIcon width="14" height="14" className="text-warning shrink-0" />}
        {label}
      </button>
      {open && (
        <div
          id={panelId}
          // The viewer trigger sits ~6rem in from the left edge, so the panel
          // is clamped below sm to keep it inside a 360px viewport.
          className="absolute top-full left-0 mt-1.5 z-50 w-72 max-w-[calc(100vw-6.5rem)] sm:max-w-none rounded-lg border border-border bg-surface shadow-lg p-3 space-y-2.5"
        >
          {note && <p className="text-xs text-text-secondary">{note}</p>}
          {renderedWarnings.map(({ w, fix }, i) => (
            <div key={i} className="text-xs">
              <div className="flex items-start gap-1.5">
                <WarningTriangleIcon width="12" height="12" className="text-warning shrink-0 mt-0.5" />
                <span className="font-semibold text-text-primary">{w}</span>
              </div>
              {fix && <p className="text-text-tertiary mt-0.5 ml-5">{fix}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Navbar(props: NavbarProps) {
  const {
    isPresentationStyle, isSharedView, isEditingUnlocked, creatorMode,
    currentSlide, totalSlides, slideLabels,
    tournamentName, placement, record,
    darkMode, onDarkModeChange,
    genTheme, onGenThemeChange,
    warnings, saveFlash, autoSaveStatus, draftSaveStatus, draftSaveError, onSaveDraft,
    // syncStatus stays in NavbarProps (callers pass it) but is not yet
    // rendered anywhere, so it is deliberately left undestructured.
    collaborators,
    isSampleTeam,
    shareStatus, shareButtonText, lastShareResult,
    onShareClick, onReshare, onViewerShare, creatorRequired,
    isOwner, activeShareId, sessionShareId,
    onUndo, onRedo, canUndo, canRedo,
    comparingVersion, onCompareVersion, onClearCompareVersion, compareLoading,
    onExportPdf, onExportPokepaste, onCreatePokepaste, pokepasteCreating, onOpenOTSSheet,
    tournamentMode, onSetTournamentMode,
    onShowShortcuts, onSetCreatorMode, onSetPresentationMode, onEditPresentation,
    onReset, onStartTour,
  } = props;

  const { t } = useTranslation();
  const { isLoaded, isSignedIn } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [versionPanelOpen, setVersionPanelOpen] = useState(false);
  const [pasteCopied, setPasteCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // ── Save toggle for shared-view non-owner menu item ───────────────
  // Replaces the deleted FloatingReactionDock's bookmark control AND the
  // duplicate <SaveButton> that previously lived inline near the
  // comments section. Single source of truth so /api/user/saved fires
  // at most once per share view.
  const [saved, setSaved] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  // True once the user has manually toggled — blocks the initial fetch's
  // .then() from racing in afterwards and overwriting the optimistic state.
  const savedTouchedRef = useRef(false);
  const canSave = isSharedView && !isOwner && isSignedIn && !!activeShareId;
  useEffect(() => {
    if (!canSave || !activeShareId) return;
    // Reset the touched guard for each new share view.
    savedTouchedRef.current = false;
    const ac = new AbortController();
    fetch("/api/user/saved", { signal: ac.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        // If the user has already toggled (or we unmounted) drop the
        // late initial-fetch result — it would otherwise overwrite the
        // optimistic state with stale data.
        if (savedTouchedRef.current || ac.signal.aborted) return;
        if (data?.reports?.some((r: { id: string }) => r.id === activeShareId)) {
          setSaved(true);
        } else {
          setSaved(false);
        }
      })
      .catch(() => {});
    return () => ac.abort();
  }, [canSave, activeShareId]);
  const toggleSaved = async () => {
    if (saveLoading || !activeShareId) return;
    savedTouchedRef.current = true;
    setSaveLoading(true);
    const wasSaved = saved;
    // Optimistic — rollback on failure.
    setSaved(!wasSaved);
    try {
      const res = await fetch("/api/user/saved", {
        method: wasSaved ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shareId: activeShareId }),
      });
      if (!res.ok) setSaved(wasSaved);
    } catch {
      setSaved(wasSaved);
    } finally {
      setSaveLoading(false);
    }
  };

  // Derive the effective share ID for version history
  const versionShareId = (activeShareId && isOwner) ? activeShareId : sessionShareId;
  const canShowVersionHistory = !!versionShareId;

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [menuOpen]);

  const isLocalDraft = !isSharedView && !isPresentationStyle;
  // Author-facing count ("3 warnings"); the viewer wording is in t.mayBeIncomplete*.
  const warningCountLabel = `${warnings.length} ${warnings.length > 1 ? t.warningsPlural : t.warnings}`;
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Wait for Clerk to load before showing auth UI to prevent flash
  const showSignIn = isLoaded && !isSignedIn;
  const showUser = isLoaded && isSignedIn;
  const draftSaveLabel = draftSaveStatus === "saving"
    ? "Saving draft…"
    : draftSaveStatus === "saved"
      ? "Saved for later"
      : draftSaveStatus === "error"
        ? "Try saving again"
        : "Save for later";

  return (
    <>
    <header
      className={`sticky top-0 z-40 backdrop-blur-2xl backdrop-saturate-150 border-b transition-all duration-200 sticky-header-standalone ${
        isPresentationStyle
          ? "bg-transparent border-transparent"
          : scrolled
            ? "bg-surface/90 border-border/60 shadow-lg shadow-black/5"
            : "bg-surface/80 border-border/60 shadow-[0_1px_12px_rgba(0,0,0,0.04)]"
      }`}
    >
      <div className="max-w-5xl mx-auto px-2.5 sm:px-6 py-1 sm:py-2.5 flex items-center justify-between gap-1 sm:gap-2">

        {/* ── Left ── */}
        <div className="flex items-center gap-1 sm:gap-2 min-w-0 flex-shrink-0">
          {isLocalDraft ? (
            <>
              <Button variant="ghost" size="sm" onClick={onReset}>
                <span className="hidden sm:inline">&larr; {t.newTeam}</span>
                <span className="sm:hidden">&larr;</span>
              </Button>
              {warnings.length > 0 && (
                <WarningPopover warnings={warnings} label={warningCountLabel} />
              )}
              <span className={`text-xs font-bold text-emerald-500 hidden sm:inline transition-opacity duration-300 ${saveFlash ? "opacity-100" : "opacity-0"}`}>
                {t.saved}
              </span>
              {creatorMode && onUndo && onRedo && (
                <span className="hidden sm:inline-flex items-center gap-0.5 ml-1">
                  <button
                    type="button"
                    onClick={onUndo}
                    disabled={canUndo ? !canUndo() : true}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-alt/60 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default"
                    title="Undo (Ctrl+Z)"
                    aria-label="Undo (Ctrl+Z)"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 10h10a5 5 0 015 5v0a5 5 0 01-5 5H8" /><polyline points="7 14 3 10 7 6" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={onRedo}
                    disabled={canRedo ? !canRedo() : true}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-alt/60 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default"
                    title="Redo (Ctrl+Shift+Z)"
                    aria-label="Redo (Ctrl+Shift+Z)"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 10H11a5 5 0 00-5 5v0a5 5 0 005 5h5" /><polyline points="17 14 21 10 17 6" />
                    </svg>
                  </button>
                </span>
              )}
            </>
          ) : isSharedView && !isPresentationStyle ? (
            <>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- shared reports render on "/?s=…", so going home needs a full load to reset the report state */}
              <a href="/" className="flex min-h-11 items-center gap-1 font-bold text-xs sm:text-sm hover:opacity-80 active:opacity-70 transition-opacity">
                <span className="text-text-primary">VGC</span>
                <span className="text-accent">Report</span>
              </a>
              {/* VGC-432: the shared report is the artefact other people act
                  on, so the viewer — who cannot fix the paste — needs to know
                  lines were dropped on import before they copy the team. An
                  owner with editing unlocked still gets the author wording,
                  because for them the paste is fixable. */}
              {warnings.length > 0 && (
                isEditingUnlocked ? (
                  <WarningPopover warnings={warnings} label={warningCountLabel} />
                ) : (
                  <WarningPopover
                    warnings={warnings}
                    audience="viewer"
                    label={t.mayBeIncomplete}
                    ariaLabel={t.mayBeIncompleteAria}
                    note={t.mayBeIncompleteNote}
                  />
                )
              )}
            </>
          ) : isPresentationStyle ? (
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 text-sm text-text-secondary">
              {/* Home — reports open straight into presentation, so this is the
                  only way back out to the rest of the app from the deck. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- shared reports render on "/?s=…", so going home needs a full load to reset the report state */}
              <a
                href="/"
                aria-label="Home"
                title="Home"
                className="flex-shrink-0 flex items-center justify-center min-w-[44px] min-h-[44px] sm:min-w-0 sm:w-9 sm:h-9 -ml-1.5 sm:-ml-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-alt/60 transition-colors"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" /><polyline points="9 22 9 12 15 12 15 22" />
                </svg>
              </a>
              {tournamentName && (
                <>
                  <span className="font-extrabold text-text-primary truncate tracking-tight">{tournamentName}</span>
                  {placement && (
                    <span className="text-xs font-extrabold text-accent bg-accent-surface px-2.5 py-0.5 rounded-md flex-shrink-0">{placement}</span>
                  )}
                </>
              )}
              <span className="font-semibold text-text-primary truncate hidden sm:inline">{slideLabels[currentSlide]}</span>
              <span className="text-text-tertiary font-[family-name:var(--font-mono)] font-bold tabular-nums flex-shrink-0">{currentSlide + 1}/{totalSlides}</span>
            </div>
          ) : null}
        </div>

        {/* ── Center: slide info (not presentation) ── */}
        {!isPresentationStyle && (
          <>
            {/* Persistent live region so screen readers hear autosave
                outcomes — the visual indicators (desktop pill, mobile
                spinner/check) carry no accessible text. Must live outside
                the hidden/md:hidden responsive wrappers (display:none
                silences live regions) and render whenever editing is
                unlocked so the region exists before the status changes.
                Announces only terminal states to avoid chatter from the
                debounced autosave. */}
            {isSharedView && isEditingUnlocked && (
              <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                {autoSaveStatus === "saved" ? "Changes saved" : autoSaveStatus === "error" ? "Save failed" : ""}
              </span>
            )}
            {isLocalDraft && showUser && (
              <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                {draftSaveStatus === "saved" ? "Draft saved for later" : draftSaveStatus === "error" ? `Draft save failed. ${draftSaveError ?? "Try again."}` : ""}
              </span>
            )}
            {/* Desktop center */}
            <div className="hidden md:flex items-center gap-2 text-sm text-text-secondary min-w-0">
              {tournamentName && (
                <>
                  <span className="font-extrabold text-text-primary truncate tracking-tight">{tournamentName}</span>
                  {placement && (
                    <span className="text-xs font-extrabold text-accent bg-accent-surface px-2.5 py-0.5 rounded-md flex-shrink-0">{placement}</span>
                  )}
                  {record && (
                    <span className="text-text-tertiary font-semibold flex-shrink-0">({record})</span>
                  )}
                  <span className="text-text-tertiary">&middot;</span>
                </>
              )}
              <span className="font-semibold text-text-primary truncate">{slideLabels[currentSlide]}</span>
              <span className="text-text-tertiary font-[family-name:var(--font-mono)] font-bold tabular-nums">{currentSlide + 1}/{totalSlides}</span>
              {isSharedView && isEditingUnlocked && (
                <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md flex-shrink-0 uppercase tracking-wider">
                  {t.editing}
                </span>
              )}
              {isSharedView && isEditingUnlocked && autoSaveStatus && autoSaveStatus !== "idle" && (
                <button
                  type="button"
                  onClick={canShowVersionHistory ? () => setVersionPanelOpen(true) : undefined}
                  className={`flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md flex-shrink-0 transition-colors ${
                    canShowVersionHistory ? "cursor-pointer hover:brightness-110" : ""
                  } ${
                    autoSaveStatus === "saving" ? "text-text-tertiary bg-surface-alt/60"
                      : autoSaveStatus === "saved" ? "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
                      : "text-red-500 bg-red-500/10"
                  }`}
                  title={canShowVersionHistory ? "Open version history" : undefined}
                >
                  {autoSaveStatus === "saving" && <span className="w-2.5 h-2.5 border-[1.5px] border-text-tertiary/30 border-t-text-tertiary rounded-full animate-spin" />}
                  {autoSaveStatus === "saving" ? "Saving..." : autoSaveStatus === "saved" ? "Saved" : "Save failed"}
                  {autoSaveStatus === "saved" && canShowVersionHistory && (
                    <ClockIcon width="10" height="10" strokeWidth="2.5" className="ml-0.5 opacity-60" />
                  )}
                </button>
              )}
              {isSharedView && isEditingUnlocked && collaborators !== undefined && collaborators > 1 && (
                <span className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md flex-shrink-0 text-blue-600 dark:text-blue-400 bg-blue-500/10">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                  {collaborators} editing
                </span>
              )}
            </div>

            {/* Mobile center */}
            <div className="md:hidden flex items-center justify-center min-w-0 overflow-hidden flex-1 gap-1.5">
              <span className="text-[11px] text-text-primary font-semibold truncate max-w-[120px]">{slideLabels[currentSlide]}</span>
              <span className="text-[11px] text-text-tertiary font-[family-name:var(--font-mono)] font-bold tabular-nums flex-shrink-0">{currentSlide + 1}/{totalSlides}</span>
              {isSharedView && isEditingUnlocked && autoSaveStatus === "saving" && (
                <span className="w-2 h-2 border-[1.5px] border-text-tertiary/30 border-t-text-tertiary rounded-full animate-spin flex-shrink-0" />
              )}
              {isSharedView && isEditingUnlocked && autoSaveStatus === "saved" && (
                <CheckIcon width="10" height="10" strokeWidth="3" className="text-emerald-500 flex-shrink-0" />
              )}
              {isLocalDraft && showUser && draftSaveStatus === "saving" && (
                <span className="w-2 h-2 border-[1.5px] border-text-tertiary/30 border-t-text-tertiary rounded-full animate-spin flex-shrink-0" />
              )}
              {isLocalDraft && showUser && draftSaveStatus === "saved" && (
                <CheckIcon width="10" height="10" strokeWidth="3" className="text-emerald-500 flex-shrink-0" />
              )}
            </div>
          </>
        )}

        {/* ── Right ── */}
        <div className="flex items-center gap-1 sm:gap-1.5 flex-shrink-0">

          {isLocalDraft && showUser && !isSampleTeam && onSaveDraft && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { hapticLight(); void onSaveDraft(); }}
              disabled={draftSaveStatus === "saving"}
              className={`hidden sm:inline-flex ${draftSaveStatus === "error" ? "text-red-500" : ""}`}
              title={draftSaveError ?? "Save this report to Dashboard → Drafts"}
            >
              {draftSaveStatus === "saving" ? (
                <span className="w-3 h-3 border-2 border-text-tertiary/30 border-t-text-tertiary rounded-full animate-spin" />
              ) : draftSaveStatus === "saved" ? (
                <CheckIcon width="13" height="13" />
              ) : (
                <ClockIcon width="13" height="13" />
              )}
              {draftSaveLabel}
            </Button>
          )}

          {/* Share / Re-share */}
          {isLocalDraft && (
            <>
              {isSampleTeam ? (
                <Button variant="secondary" size="sm" disabled title="Load your own team to share" data-walkthrough="share-button">
                  {shareButtonText}
                </Button>
              ) : showUser ? (
                <div className="relative">
                  <Button variant="secondary" size="sm" onClick={() => { hapticLight(); onShareClick(); }} disabled={shareStatus === "copying"} data-walkthrough="share-button">
                    {shareButtonText}
                  </Button>
                  {creatorRequired && (
                    <div className="absolute top-full right-0 mt-2 w-64 z-50 rounded-xl border border-red-500/30 bg-surface shadow-lg px-3 py-2.5 animate-fade-in">
                      <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                        Add your name in the &quot;By&quot; field before sharing.
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <SignInButton mode="modal">
                  <Button variant="secondary" size="sm" data-walkthrough="share-button">
                    Sign in to share
                  </Button>
                </SignInButton>
              )}
            </>
          )}
          {isSharedView && isEditingUnlocked && (
            <>
              <Button variant="secondary" size="sm" onClick={onReshare} disabled={shareStatus === "copying"}>
                {shareStatus === "copying" ? t.saving : shareStatus === "copied" ? (lastShareResult?.updated ? t.savedBang : t.copied) : shareStatus === "error" ? t.failed : t.reshare}
              </Button>
              {showSignIn && (
                <SignInButton mode="modal">
                  <button className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] font-bold text-accent bg-accent-surface/60 border border-accent/20 rounded-lg hover:bg-accent-surface transition-all cursor-pointer">
                    Sign in to save
                  </button>
                </SignInButton>
              )}
            </>
          )}
          {/* Read-only viewers (guests + non-owner logged-in users) can open
              the share sheet for the current report without hitting the DB. */}
          {isSharedView && !isEditingUnlocked && onViewerShare && (
            <Button variant="secondary" size="sm" onClick={() => { hapticLight(); onViewerShare(); }}>
              {t.share}
            </Button>
          )}

          {/* Creator mode toggle — in overflow menu */}

          {/* Presentation mode — top-right control is role-based, NOT a generic
              "Exit". A shared report opens straight into presentation, so for a
              viewer this mode IS the report; "exit to what?" is meaningless.
              Instead we branch on edit-capability:
                • can edit (owner or collaborator) → "Edit" (drops out of
                  presentation and unlocks editing in one tap)
                • plain viewer (can't edit) → "Build your own", the one action
                  that matters and the natural way back to the builder.
              Share + Save stay reachable in-place (viewer Share button above +
              the overflow menu), so nobody has to leave the deck to act. */}
          {isPresentationStyle && (
            <>
              <button
                onClick={() => onShowShortcuts(true)}
                className="hidden sm:flex min-w-[44px] min-h-[44px] items-center justify-center rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-alt/60 transition-colors cursor-pointer"
                title="Keyboard shortcuts (?)"
                aria-label="Keyboard shortcuts"
              >
                <KeyboardIcon width="14" height="14" />
              </button>
              {isSharedView && !isEditingUnlocked ? (
                /* Plain viewer of someone else's shared report — can't edit.
                   Surface the one action that matters (and the way back to the
                   builder) instead of a meaningless "Exit". */
                // eslint-disable-next-line @next/next/no-html-link-for-pages -- shared reports render on "/?s=…", so going home needs a full load to reset the report state
                <a
                  href="/"
                  aria-label={t.buildYourOwn}
                  className="inline-flex min-h-11 items-center gap-1.5 px-2 min-[360px]:px-3 sm:px-4 py-2 bg-accent text-accent-foreground text-xs font-bold rounded-lg hover:brightness-110 active:scale-[0.97] shadow-sm shadow-accent/30 transition-all tracking-wide"
                >
                  <PlusIcon width="12" height="12" strokeWidth="2.5" />
                  <span className="min-[430px]:hidden">Build</span>
                  <span className="hidden min-[430px]:inline">{t.buildYourOwn}</span>
                </a>
              ) : (
                /* Owner, collaborator, or the author previewing their own local
                   draft — all can edit. "Edit" drops out of presentation and
                   turns editing on in one tap. */
                onEditPresentation && (
                  <Button variant="ghost" size="sm" onClick={onEditPresentation} className="gap-1.5">
                    <EditIcon width="15" height="15" />
                    Edit
                  </Button>
                )
              )}
            </>
          )}

          {/* Build Your Own (shared read-only views) — hidden on mobile, ShareViewCTA handles it */}
          {isSharedView && !isPresentationStyle && !isEditingUnlocked && (
            // eslint-disable-next-line @next/next/no-html-link-for-pages -- shared reports render on "/?s=…", so going home needs a full load to reset the report state
            <a href="/" className="hidden sm:inline-flex min-h-11 items-center gap-1.5 px-4 py-2 bg-accent text-accent-foreground text-xs font-bold rounded-lg hover:brightness-110 active:scale-[0.97] shadow-sm shadow-accent/30 transition-all tracking-wide">
              <EditIcon width="12" height="12" strokeWidth="2.5" />
              {t.buildYourOwn}
            </a>
          )}

          {/* PDF export, version history, tournament mode — all in overflow menu now */}

          {/* ── Overflow menu (settings, auth, theme) ── */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              className="min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-alt transition-colors cursor-pointer"
              aria-label="Settings"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
            >
              {showUser ? (
                <div className="w-7 h-7 rounded-full bg-accent/15 flex items-center justify-center text-accent">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
                  </svg>
                </div>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="1" /><circle cx="12" cy="5" r="1" /><circle cx="12" cy="19" r="1" />
                </svg>
              )}
            </button>

            {menuOpen && (
              <div role="menu" className="absolute right-0 top-full mt-1.5 bg-surface border border-border rounded-xl shadow-2xl py-2 min-w-[240px] z-50 animate-fade-in">
                {/* Account section */}
                {showUser && (
                  <>
                    <div className="px-4 py-2.5 flex items-center gap-3">
                      <UserButton appearance={{ elements: { avatarBox: "w-8 h-8" } }} />
                      <div className="flex-1 min-w-0">
                        <a href="/dashboard" className="text-sm font-bold text-text-primary hover:text-accent transition-colors" onClick={() => setMenuOpen(false)}>
                          Dashboard
                        </a>
                      </div>
                      <NotificationBell enabled={true} />
                    </div>
                    <div className="border-t border-border/50 mx-3 my-1" />
                  </>
                )}
                {showSignIn && (
                  <>
                    <div className="px-4 py-2.5">
                      <SignInButton mode="modal">
                        <button
                          className="w-full px-3 py-2 text-sm font-bold text-accent-foreground bg-accent rounded-lg hover:brightness-110 transition-all cursor-pointer"
                          onClick={() => setMenuOpen(false)}
                        >
                          Sign In
                        </button>
                      </SignInButton>
                    </div>
                    <div className="border-t border-border/50 mx-3 my-1" />
                  </>
                )}

                {isLocalDraft && showUser && !isSampleTeam && onSaveDraft && (
                  <>
                    <div className="border-t border-border/50 mx-3 my-1" />
                    <button
                      type="button"
                      onClick={() => { void onSaveDraft(); }}
                      disabled={draftSaveStatus === "saving"}
                      className={`w-full min-h-11 flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold hover:bg-surface-alt/50 transition-colors disabled:opacity-60 disabled:cursor-wait ${
                        draftSaveStatus === "error" ? "text-red-500" : "text-text-secondary hover:text-accent"
                      }`}
                    >
                      {draftSaveStatus === "saving" ? (
                        <span className="w-3.5 h-3.5 border-2 border-text-tertiary/30 border-t-text-tertiary rounded-full animate-spin flex-shrink-0" />
                      ) : draftSaveStatus === "saved" ? (
                        <CheckIcon width="14" height="14" className="text-emerald-500 flex-shrink-0" />
                      ) : (
                        <ClockIcon width="14" height="14" className="flex-shrink-0" />
                      )}
                      <span className="flex-1 text-left">
                        {draftSaveLabel}
                        <span className="block text-[10px] font-medium text-text-tertiary mt-0.5">
                          {draftSaveStatus === "error" ? draftSaveError : "Available in Dashboard → Drafts"}
                        </span>
                      </span>
                    </button>
                  </>
                )}

                {/* Dark mode */}
                <div className="px-4 py-2.5 flex items-center justify-between">
                  <span className="text-sm font-semibold text-text-secondary">{darkMode ? t.dark : t.light} mode</span>
                  <Toggle checked={darkMode} onChange={(v) => { onDarkModeChange(v); }} label="Dark mode" />
                </div>

                {/* Language */}
                <div className="px-4 py-2.5 flex items-center justify-between">
                  <span className="text-sm font-semibold text-text-secondary">Language</span>
                  <LanguageSelector />
                </div>

                {/* Gen theme (only for drafts/editing) */}
                {!isPresentationStyle && (isLocalDraft || (isSharedView && isEditingUnlocked)) && (
                  <>
                    <div className="border-t border-border/50 mx-3 my-1" />
                    <div className="px-4 py-2.5">
                      <span className="text-[10px] font-extrabold text-text-tertiary uppercase tracking-widest mb-2 block">Theme</span>
                      <div className="flex items-center gap-1">
                        {GEN_THEMES.map((theme) => {
                          const isActive = genTheme === theme.id;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() => { onGenThemeChange(theme.id); }}
                              className={`relative flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg transition-all cursor-pointer ${
                                isActive ? "bg-surface-alt scale-105" : "hover:bg-surface-alt/60 opacity-50 hover:opacity-90"
                              }`}
                              style={isActive ? { boxShadow: `0 0 0 2px ${theme.badge}60` } : undefined}
                              title={theme.label}
                              aria-label={theme.label}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`https://play.pokemonshowdown.com/sprites/home/${theme.legendary}.png`}
                                alt={theme.label}
                                width={28}
                                height={28}
                                loading="lazy"
                                className={`object-contain ${isActive ? "" : "grayscale"}`}
                                style={{ maxWidth: 28, maxHeight: 28 }}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                {/* Creator mode toggle */}
                {isLocalDraft && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onSetCreatorMode(!creatorMode); }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-accent hover:bg-surface-alt/50 transition-colors"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={creatorMode ? "text-accent" : ""}>
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      {creatorMode ? <path d="M7 11V7a5 5 0 019.9-1" /> : <path d="M7 11V7a5 5 0 0110 0v4" />}
                    </svg>
                    {creatorMode ? "Lock Editing" : "Unlock Editing"}
                  </button>
                )}

                {/* Save / Unsave — shared-view non-owners only. Replaces
                    the deleted FloatingReactionDock bookmark so viewers can
                    still collect reports without an overlaid floating pill. */}
                {canSave && (
                  <button
                    type="button"
                    onClick={() => { toggleSaved(); }}
                    disabled={saveLoading}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-accent hover:bg-surface-alt/50 transition-colors disabled:opacity-60 disabled:cursor-wait"
                    aria-label={saved ? "Remove from saved" : "Save report"}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill={saved ? "currentColor" : "none"}
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={saved ? "text-accent" : ""}
                    >
                      <path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z" />
                    </svg>
                    {saved ? "Saved" : "Save to my reports"}
                  </button>
                )}

                {/* Present mode */}
                {!isPresentationStyle && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onSetPresentationMode(true); }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-accent hover:bg-surface-alt/50 transition-colors"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="5,3 19,12 5,21" fill="currentColor" stroke="none" />
                    </svg>
                    Present
                  </button>
                )}

                {/* Tournament mode */}
                {onSetTournamentMode && !isPresentationStyle && (
                  <>
                    <div className="border-t border-border/50 mx-3 my-1" />
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onSetTournamentMode(!tournamentMode); }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-accent hover:bg-surface-alt/50 transition-colors"
                    >
                      <DumbbellIcon width="14" height="14" className={tournamentMode ? "text-amber-500" : ""} />
                      {tournamentMode ? "Exit Tournament Mode" : "Tournament Mode"}
                    </button>
                  </>
                )}

                {/* Version history — opens side panel */}
                {canShowVersionHistory && (
                  <>
                    <div className="border-t border-border/50 mx-3 my-1" />
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); setVersionPanelOpen(true); }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-accent hover:bg-surface-alt/50 transition-colors"
                    >
                      <ClockIcon width="14" height="14" />
                      Version History
                    </button>
                  </>
                )}

                {/* Export Pokepaste */}
                {onExportPokepaste && !isPresentationStyle && (
                  <>
                    <div className="border-t border-border/50 mx-3 my-1" />
                    <button
                      type="button"
                      onClick={() => {
                        onExportPokepaste();
                        setPasteCopied(true);
                        setTimeout(() => setPasteCopied(false), 2000);
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-accent hover:bg-surface-alt/50 transition-colors"
                    >
                      <CopyIcon width="14" height="14" />
                      {pasteCopied ? "Copied to Clipboard!" : "Copy Paste"}
                    </button>
                  </>
                )}

                {/* Visual OTS Sheet — sprites + QR code, downloadable as PNG */}
                {onOpenOTSSheet && !isPresentationStyle && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); onOpenOTSSheet(); }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-accent hover:bg-surface-alt/50 transition-colors"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
                    </svg>
                    Visual OTS Sheet
                  </button>
                )}

                {/* Create PokéPaste — OTS (Open Team Sheet) & CTS (Closed / full spread) */}
                {onCreatePokepaste && !isPresentationStyle && (
                  <>
                    <button
                      type="button"
                      disabled={pokepasteCreating !== null && pokepasteCreating !== undefined}
                      onClick={() => { setMenuOpen(false); onCreatePokepaste("ots"); }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-accent hover:bg-surface-alt/50 transition-colors disabled:opacity-50 disabled:cursor-wait"
                    >
                      <LinkIcon width="14" height="14" />
                      {pokepasteCreating === "ots" ? "Uploading…" : "Create PokéPaste (OTS)"}
                    </button>
                    <button
                      type="button"
                      disabled={pokepasteCreating !== null && pokepasteCreating !== undefined}
                      onClick={() => { setMenuOpen(false); onCreatePokepaste("cts"); }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-accent hover:bg-surface-alt/50 transition-colors disabled:opacity-50 disabled:cursor-wait"
                    >
                      <LinkIcon width="14" height="14" />
                      {pokepasteCreating === "cts" ? "Uploading…" : "Create PokéPaste (CTS)"}
                    </button>
                  </>
                )}

                {/* PDF Export (mobile — all three options) */}
                {onExportPdf && !isPresentationStyle && (
                  <>
                    <div className="border-t border-border/50 mx-3 my-1" />
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onExportPdf("all-slides"); }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-accent hover:bg-surface-alt/50 transition-colors"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="7 10 12 15 17 10" />
                        <line x1="12" y1="15" x2="12" y2="3" />
                      </svg>
                      Export All Slides
                    </button>
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onExportPdf("tournament-evs"); }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-accent hover:bg-surface-alt/50 transition-colors"
                    >
                      <DumbbellIcon width="14" height="14" />
                      Export Tournament (EVs)
                    </button>
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onExportPdf("tournament-stats"); }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-accent hover:bg-surface-alt/50 transition-colors"
                    >
                      <DumbbellIcon width="14" height="14" />
                      Export Tournament (Stats)
                    </button>
                  </>
                )}

                {/* Tour */}
                {onStartTour && (
                  <>
                    <div className="border-t border-border/50 mx-3 my-1" />
                    <button
                      type="button"
                      onClick={() => { setMenuOpen(false); onStartTour(); }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-accent hover:bg-surface-alt/50 transition-colors"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3" />
                        <line x1="12" y1="17" x2="12.01" y2="17" />
                      </svg>
                      {t.takeATour}
                    </button>
                  </>
                )}

                {/* Links */}
                <div className="border-t border-border/50 mx-3 my-1" />
                <a
                  href="/feedback"
                  className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-text-secondary hover:text-accent hover:bg-surface-alt/50 transition-colors"
                  onClick={() => setMenuOpen(false)}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
                  </svg>
                  Feedback
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>

    {/* Version history side panel */}
    {canShowVersionHistory && (
      <VersionHistoryPanel
        shareId={versionShareId!}
        open={versionPanelOpen}
        onClose={() => setVersionPanelOpen(false)}
        comparingVersion={comparingVersion}
        onCompare={onCompareVersion}
        onClearCompare={onClearCompareVersion}
        compareLoading={compareLoading}
      />
    )}
    </>
  );
}
