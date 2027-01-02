"use client";
import { matchupSectionKey } from "@/lib/sharing/collaboration";
import { buttonClass } from "@/components/ui/Button";
import { LimitlessImport } from "@/components/input/LimitlessImport";
import { PageFooter } from "@/components/layout/PageFooter";

import { type ReactNode, useState, useCallback, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useHomePage } from "@/hooks/useHomePage";
import { useSwipeNavigation } from "@/hooks/useSwipeNavigation";
import { CHAMPIONS_SAMPLE_TEAMS } from "@/data/champions-sample-teams";
import { isPasteLengthError } from "@/lib/sharing/paste-limit";
import { PasteInput } from "@/components/input/PasteInput";
// Report-view components never render on the initial paste screen — lazy-load
// them so first paint doesn't pay for the full report bundle.
const TeamReport = dynamic(() => import("@/components/report/TeamReport").then(m => ({ default: m.TeamReport })), {
  loading: () => <div className="animate-pulse bg-surface-alt rounded-xl h-64 page-container" />,
});
const TeamPhotoImport = dynamic(() => import("@/components/input/TeamPhotoImport").then(m => ({ default: m.TeamPhotoImport })));
const TeamCardCTA = dynamic(() => import("@/components/report/TeamCardCTA").then(m => ({ default: m.TeamCardCTA })));
const TournamentMode = dynamic(() => import("@/components/report/TournamentMode").then(m => ({ default: m.TournamentMode })));
const SlideNavControls = dynamic(() => import("@/components/report/SlideNavControls").then(m => ({ default: m.SlideNavControls })));
import { isChampionsFormat } from "@/lib/data/tags";
import { isPhotoImportEnabled } from "@/lib/feature-flags";
import { WalkthroughOverlay } from "@/components/ui/WalkthroughOverlay";
import { ShortcutHintOverlay } from "@/components/ui/ShortcutHintOverlay";
import { ShareViewCTA } from "@/components/ui/ShareViewCTA";
import { EditFab } from "@/components/ui/EditFab";
import { PullToRefresh } from "@/components/ui/PullToRefresh";
import { Navbar } from "@/components/layout/Navbar";
import { UsersIcon } from "@/components/ui/icons";
import {
  WelcomeBackBanner,
  EditorNotice,
  UrlWarningBanner,
  NoVersionDiffToast,
  ForkAttributionBanner,
  HiddenSlideBanner,
  ErrorToast,
} from "@/components/home/ReportNotices";
import { GuestShareDialog } from "@/components/home/GuestShareDialog";
import { useConsentDecided } from "@/hooks/useConsentDecided";
import { SharedReportActions, CommentsDisabledNotice } from "@/components/home/SharedReportSocial";
import { ExportThemePickerModal } from "@/components/home/ExportThemePickerModal";
import { SharedReportSkeletonCards } from "@/components/home/SharedReportSkeletonCards";
import { printContainerStyle } from "@/components/home/print-container-style";
const DoubleTapLikeOverlay = dynamic(() => import("@/components/social/DoubleTapLikeOverlay").then(m => ({ default: m.DoubleTapLikeOverlay })), { ssr: false });
const CollaborationWorkspace = dynamic(() => import("@/components/social/CollaborationWorkspace").then(m => ({ default: m.CollaborationWorkspace })));
const CollaborationConflict = dynamic(() => import("@/components/social/CollaborationConflict").then(m => ({ default: m.CollaborationConflict })));
const EditChangelog = dynamic(() => import("@/components/social/EditChangelog").then(m => ({ default: m.EditChangelog })));
const CollaboratorPanel = dynamic(() => import("@/components/social/CollaboratorPanel").then(m => ({ default: m.CollaboratorPanel })));
import { getSessionId } from "@/lib/utils/session-id";
import { readStorage, writeStorage, STORAGE_KEY_BUILDERS } from "@/lib/utils/safe-storage";
import { clearRandomAccent } from "@/lib/utils/random-accent";
import { setViewOverrideTheme, reapplyCurrentTheme, type GenTheme } from "@/hooks/useTheme";
import { teamToShowdown, teamToOpenSheet } from "@/lib/utils/export-paste";
import { copyText } from "@/lib/utils/copy-text";
import { createPokePaste } from "@/lib/utils/pokepaste";
import { replacePokemonSpecies, replacePokemonSpread } from "@/lib/utils/paste-edit";
import { SignInButton, SignUpButton, useAuth } from "@clerk/nextjs";
import { FormPreview } from "@/components/report/FormPreview";
import type { AnalyzedPokemon as PreviewPokemon } from "@/lib/types/analysis";
import { ReportUnits } from "@/components/report/ReportUnits";
import { PageContainer } from "@/components/layout/PageContainer";
import { cn } from "@/lib/utils/cn";
import { VersionDiffProvider } from "@/lib/contexts/VersionDiffContext";
import { computeVersionDiff, getNavigableChanges, type VersionDiff, type DiffChange } from "@/lib/utils/version-diff";
const DiffNavigator = dynamic(() => import("@/components/ui/DiffNavigator").then(m => ({ default: m.DiffNavigator })));
import type { ShareableState } from "@/lib/sharing/url-codec";
import { parseFetchedShareState } from "@/hooks/useShareUrl";
import { usePostHog } from "@/components/providers/PostHogProvider";

// Lazy-load heavy modal and social components (only rendered conditionally)
const ShareModal = dynamic(() => import("@/components/ui/ShareModal").then(m => ({ default: m.ShareModal })));
const CommentSection = dynamic(() => import("@/components/social/CommentSection").then(m => ({ default: m.CommentSection })), {
  loading: () => <div className="animate-pulse bg-surface-alt rounded-xl h-32" />,
});
import type { ExportMode } from "@/components/ui/PdfExport";
import { PRINT_WAIT_MS, useBrowserPrint } from "@/hooks/useBrowserPrint";
import { loadPrintModule, printModule } from "@/lib/utils/print-module";
const OTSSheetModal = dynamic(() => import("@/components/ui/OTSSheetModal").then(m => ({ default: m.OTSSheetModal })), { ssr: false });

export default function HomePageClient({ preview, tournamentTeams, steps, about }: { preview: ReactNode; tournamentTeams: ReactNode; steps: ReactNode; about: ReactNode }) {
  const posthog = usePostHog();
  const {
    t,
    buildShareState,
    paste,
    setPaste,
    analysis,
    warnings,
    reorderPokemon,
    creatorMode,
    setCreatorMode,
    presentationMode,
    setPresentationMode,
    darkMode,
    setDarkMode,
    genTheme,
    setGenTheme,
    isReadOnly,
    isPresentationStyle,
    isSharedView,
    isSharePending,
    sharedState,
    shareStatus,
    urlWarning,
    decodeFailed,
    isEditingUnlocked,
    isOwner,
    sharedRedactedFields,
    lastShareResult,
    openShareSheetForUrl,
    shareButtonText,
    handleShareClick,
    handleReshare,
    isPublic,
    handleSetPublic,
    isUnlisted,
    handleSetVisibility,
    publishError,
    clearPublishError,
    creatorRequired,
    allowComments,
    handleSetAllowComments,
    autoSaveStatus,
    draftSaveStatus,
    draftSaveError, clearDraftSaveError,
    saveDraft,
    collaboratorNames,
    collaborators,
    syncStatus,
    collaborationConflict, resolveCollaborationConflict,
    activeShareId,
    sessionShareId,
    editKeyFromUrl,
    saveFlash,
    showShortcutHint,
    setShowShortcutHint,
    speciesKeys,
    wasRestored,
    dismissRestoreBanner,
    notes,
    setNote,
    calcs,
    addCalc,
    removeCalc,
    editCalc,
    roles,
    setRole,
    summary,
    setSummary,
    commonModes,
    setCommonModes,
    teamName,
    setTeamName,
    tournamentName,
    setTournamentName,
    placement,
    setPlacement,
    record,
    setRecord,
    mvpIndex,
    setMvpIndex,
    rentalCode,
    setRentalCode,
    creatorName,
    setCreatorName,
    tags,
    setTags,
    privateFields,
    setPrivateFields,
    globalMegaDefault,
    setGlobalMegaDefaultAndReset,
    effectiveMega,
    plans,
    addPlan,
    removePlan,
    addGamePlan,
    removeGamePlan,
    updateGamePlanNotes,
    updateGamePlanBring,
    reorderGamePlanBring,
    updateGamePlanResult,
    reorderPlans,
    getSpriteConfig,
    currentSlide,
    goToSlide,
    nextSlide,
    prevSlide,
    isFirst,
    isLast,
    totalSlides,
    physicalSlide,
    slideLabels,
    slideHiddenStates,
    isSlideHiddenAt,
    handleToggleCurrentSlide,
    visibleIndices,
    allSlideKeys,
    walkthroughActive,
    walkthroughStep,
    walkthroughStepIndex,
    walkthroughTotalSteps,
    walkthroughNext,
    walkthroughPrev,
    walkthroughSkip,
    startWalkthrough,
    walkthroughGuidePokemon,
    walkthroughIsFirstTime,
    dismissWalkthroughPrompt,
    canUndo,
    canRedo,
    handleUndo,
    handleRedo,
    pendingTemplateId,
    setPendingTemplateId,
    handleAnalyze,
    loadDraft,
    importTeam,
    isSampleTeam,
    handleReset,
    handleDecodeFailed,
    forkedFrom,
    forkReport,
  } = useHomePage();

  const { isLoaded: authLoaded, isSignedIn, userId } = useAuth();
  const [showShareModal, setShowShareModal] = useState(false);
  // A too long paste fails every autosave, so say so. The top bar shows other draft errors.
  const saveError = publishError ?? (isPasteLengthError(draftSaveError) ? draftSaveError : null);
  const [showGuestShare, setShowGuestShare] = useState(false);
  const consentDecided = useConsentDecided();
  const [showOTSSheet, setShowOTSSheet] = useState(false);
  const [tournamentMode, setTournamentMode] = useState(false);
  // Tracks whether the shared-view "Duplicate this team" CTA has been
  // dismissed.
  //
  // Dismissal is persisted in localStorage per share-id under the
  // SHARE_CTA_DISMISSED_KEY namespace, so a viewer who dismisses the
  // CTA once never sees it again on subsequent visits to that report.
  // Per-id keying matters: dismissing one team's CTA should NOT also
  // dismiss the next team you click through to.
  const [shareCtaDismissed, setShareCtaDismissed] = useState(false);

  // Resolve effective Mega state for every Pokemon index up front so the
  // existing TeamReport / TeamOverview / PokemonCard chain doesn't need
  // to know about the new override-vs-default split. Per-card explicit
  // values still win — that logic lives inside `effectiveMega`.
  const [previews, setPreviews] = useState(new Map<PreviewPokemon, string>());
  const selectForm = useCallback((pokemon: PreviewPokemon, species: string) => {
    setPreviews(previous => {
      const next = new Map([...previous].filter(([mon]) => analysis?.pokemon.includes(mon)));
      next.set(pokemon, species);
      return next;
    });
  }, [analysis]);
  const formPreview = useMemo(() => ({ choices: previews, select: selectForm }), [previews, selectForm]);
  const resolvedMegaStates = useMemo(() => {
    if (!analysis) return undefined;
    const out: Record<number, boolean> = {};
    for (let i = 0; i < analysis.pokemon.length; i++) {
      const choice = previews.get(analysis.pokemon[i]);
      out[i] = choice === "mega" || (choice !== "base" && effectiveMega(i));
    }
    return out;
  }, [analysis, effectiveMega, previews]);
  const previewMega = useCallback((index: number) => {
    const pokemon = analysis?.pokemon[index];
    if (pokemon) selectForm(pokemon, resolvedMegaStates?.[index] ? "base" : "mega");
  }, [analysis, resolvedMegaStates, selectForm]);

  // Whether the team contains at least one Mega-capable Pokemon, used
  // to decide if the Form segment of the floating display pill should
  // appear. Already-Mega imports (Kangaskhan-Mega, etc.) don't count
  // because they can't be flipped to base form via this control.
  // State + lazy import rather than a memo: mega-detect pulls the dex subset
  // (~130KB raw), which must stay out of the homepage's initial bundle.
  const [hasMegaCapable, setHasMegaCapable] = useState(false);
  useEffect(() => {
    // Mega Evolutions only exist in the Champions format (Reg M-A). When
    // an explicit non-M-A regulation is set (Reg F/G/H/I etc.) Megas can't
    // be used, so we hide the global Display pill and any Mega controls
    // entirely. Undefined regulation falls through to the content check
    // so legacy reports without a regulation tag don't lose Mega support.
    if (!analysis || (tags?.regulation && !isChampionsFormat(tags.regulation))) {
      setHasMegaCapable(false);
      return;
    }
    let cancelled = false;
    void import("@/lib/utils/mega-detect").then(({ detectMegaFromItem }) => {
      // The pill drives the per-card Mega flip — which itself requires an
      // actual Mega Stone equipped. An already-Mega species name without
      // its Stone (e.g. `Kangaskhan-Mega @ Sitrus Berry`) can't flip in
      // battle, so we don't surface the toggle for it here either.
      if (!cancelled) {
        setHasMegaCapable(
          analysis.pokemon.some((p) => !!detectMegaFromItem(p.parsed.item, p.parsed.species)),
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [analysis, tags?.regulation]);

  // ── Load draft from ?draft=ID ─────────────────────────────────────
  // The team that this browser restores can be here first. The draft replaces it, so `analysis` is no guard.
  const draftLoaded = useRef(false);
  useEffect(() => {
    if (draftLoaded.current || !authLoaded || isSharePending) return;
    const params = new URLSearchParams(window.location.search);
    const draftId = params.get("draft");
    if (!draftId) return;
    if (!userId) {
      draftLoaded.current = true; // a later sign-in must not replace the team that a guest made here
      return;
    }
    // The answer belongs to this account. The cleanup drops it when the account changes.
    const request = new AbortController();
    fetch(`/api/user/drafts?id=${draftId}`, { signal: request.signal })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((data) => {
        if (request.signal.aborted) return;
        draftLoaded.current = true;
        const draft = data?.drafts?.[0];
        if (draft?.data?.paste) {
          // Remove ?draft= from URL
          const url = new URL(window.location.href);
          url.searchParams.delete("draft");
          window.history.replaceState({}, "", url.pathname + url.search);
          // loadDraft restores the full draft state (paste + teamName +
          // tournamentName + summary + notes + calcs + plans + tags + …),
          // not just the paste like the old handleAnalyze path did.
          loadDraft(draft.data as import("@/lib/sharing/url-codec").ShareableState, draft.id);
          dismissRestoreBanner(); // it is about the team that the draft replaces
        }
      });
    return () => request.abort();
  }, [authLoaded, userId, isSharePending, loadDraft, dismissRestoreBanner]);

  // ── Load Champions sample team from ?sample=ID ────────────────────
  // Triggered by "Try this team" buttons on the /champions page.
  // Loads the pre-built paste directly — no server round-trip needed.
  const sampleLoaded = useRef(false);
  useEffect(() => {
    if (sampleLoaded.current || analysis || isSharePending) return;
    const params = new URLSearchParams(window.location.search);
    const sampleId = params.get("sample");
    if (!sampleId) return;
    sampleLoaded.current = true;
    const sampleTeam = CHAMPIONS_SAMPLE_TEAMS.find((t) => t.id === sampleId);
    if (!sampleTeam) return;
    // Remove ?sample= from URL so the paste can be freely edited
    const url = new URL(window.location.href);
    url.searchParams.delete("sample");
    window.history.replaceState({}, "", url.pathname + url.search);
    // Load the paste — marks it as a sample team so it doesn't persist
    // to localStorage or auto-draft (same flag as the SAMPLE_PASTE path).
    setPaste(sampleTeam.paste);
    handleAnalyze(sampleTeam.paste);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis, isSharePending]);

  // ── Version comparison state ────────────────────────────────────
  const [versionDiff, setVersionDiff] = useState<VersionDiff | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const comparingVersion = versionDiff?.version ?? null;

  const handleCompareVersion = useCallback(async (version: number) => {
    const shareId = activeShareId || sessionShareId;
    if (!shareId) return;

    setCompareLoading(true);
    try {
      const res = await fetch(`/api/share/${shareId}/versions/${version}`);
      if (!res.ok) { setCompareLoading(false); return; }
      const { data, editorName: versionEditor } = await res.json() as { data: unknown; editorName?: string | null };
      const oldData = await parseFetchedShareState(data);
      if (!oldData) return;

      // Build current state for comparison using the single canonical
      // buildShareState() from the hook. Hand-rolling it here (as before) drifted
      // from the source of truth and omitted hiddenSlides/templateId/privateFields/
      // genTheme, producing inaccurate version diffs (Finding 5.3).
      const currentState: ShareableState = buildShareState();

      const diff = computeVersionDiff(
        currentState,
        oldData,
        version,
        analysis?.pokemon.length ?? 0,
        speciesKeys,
        plans.length,
        versionEditor
      );
      setVersionDiff(diff);
    } catch {
      // ignore
    } finally {
      setCompareLoading(false);
    }
  }, [activeShareId, sessionShareId, buildShareState, plans, analysis, speciesKeys]);

  const handleClearCompare = useCallback(() => {
    setVersionDiff(null);
  }, []);

  // ── PDF Export state ─────────────────────────────────────────
  const [isPdfPrinting, setIsPdfPrinting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const [exportMode, setExportMode] = useState<ExportMode>("all-slides");
  const [exportTheme, setExportTheme] = useState<"light" | "dark">(darkMode ? "dark" : "light");
  const [showExportThemePicker, setShowExportThemePicker] = useState(false);
  const isShinyAt = useCallback((index: number) => !!getSpriteConfig(speciesKeys[index]).shiny, [getSpriteConfig, speciesKeys]);
  const { PrintableReport, browserPrinting, printReady } = useBrowserPrint(analysis, plans, genTheme, isShinyAt, isPdfPrinting);
  // The browser's own print is always the whole report, also after a tournament sheet export.
  const printMode: ExportMode = isPdfPrinting ? exportMode : "all-slides";
  const [pendingExportMode, setPendingExportMode] = useState<ExportMode | null>(null);
  const exportThemeDialogRef = useRef<HTMLDivElement>(null);

  // Move focus into the export theme modal when it opens so keyboard users
  // and screen readers start inside the dialog (WCAG 2.1 AA — focus management).
  useEffect(() => {
    if (!showExportThemePicker) return;
    const dialog = exportThemeDialogRef.current;
    if (!dialog) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const focusableSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector));
    const frame = requestAnimationFrame(() => focusable()[0]?.focus());

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setShowExportThemePicker(false);
        return;
      }
      if (event.key !== "Tab") return;

      const controls = focusable();
      if (controls.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    dialog.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      dialog.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [showExportThemePicker]);

  // ── PokéPaste creation: OTS (Open Team Sheet, no EVs/IVs/nature) and
  //    CTS (Closed Team Sheet, full spread). Both upload to pokepast.es
  //    via our API proxy and return a shareable URL.
  const [pokepasteCreating, setPokepasteCreating] = useState<null | "ots" | "cts">(null);
  const [pokepasteError, setPokepasteError] = useState<string | null>(null);

  const handleCreatePokepaste = useCallback(
    async (mode: "ots" | "cts") => {
      if (!analysis || pokepasteCreating) return;
      setPokepasteCreating(mode);
      setPokepasteError(null);
      try {
        const parsed = analysis.pokemon.map((p) => p.parsed);
        const pasteText =
          mode === "ots" ? teamToOpenSheet(parsed, tags?.regulation) : teamToShowdown(parsed);
        const baseTitle = tournamentName || teamName || "VGC Team";
        const title = mode === "ots" ? `${baseTitle} (Open Team Sheet)` : baseTitle;
        const url = await createPokePaste({
          paste: pasteText,
          title,
          author: creatorName || undefined,
        });
        posthog?.capture("report_exported", { format: `pokepaste_${mode}` });
        // The new tab can be blocked too, so the message holds the link.
        if (!(await copyText(url))) setPokepasteError(`the link was not copied. Open ${url}`);
        window.open(url, "_blank", "noopener,noreferrer");
      } catch (err) {
        setPokepasteError(
          err instanceof Error ? err.message : "Failed to create PokéPaste",
        );
      } finally {
        setPokepasteCreating(null);
      }
    },
    [analysis, tournamentName, teamName, creatorName, pokepasteCreating, posthog, tags?.regulation],
  );

  const handleExportPdf = useCallback((mode: ExportMode = "all-slides") => {
    setExportFailed(false);
    // Tournament exports get a theme picker; all-slides uses current theme
    if (mode !== "all-slides") {
      setPendingExportMode(mode);
      setExportTheme(darkMode ? "dark" : "light");
      setShowExportThemePicker(true);
      return;
    }
    setExportMode(mode);
    setIsPdfPrinting(true);
  }, [darkMode]);

  const confirmExportTheme = useCallback(() => {
    if (!pendingExportMode) return;
    setExportMode(pendingExportMode);
    setShowExportThemePicker(false);
    setPendingExportMode(null);
    setIsPdfPrinting(true);
  }, [pendingExportMode]);

  useEffect(() => {
    if (!isPdfPrinting) return;
    // Wait for the print container to render, then either trigger the
    // browser print dialog (all-slides → PDF via window.print) or capture
    // the container as a PNG (tournament-evs / tournament-sp / tournament-stats).
    let cancelled = false;

    const finish = async () => {
      if (cancelled) return;
      const container = document.getElementById("print-container");
      const mode = exportMode;
      if (mode !== "all-slides") {
        try {
          if (container) {
            const { exportAsImage } = await import("@/lib/utils/export-report");
            const stem = tournamentName || teamName || "vgc-team";
            const suffix = mode.replace("tournament", "team-sheet");
            await exportAsImage(container, `${stem}-${suffix}`);
            posthog?.capture("report_exported", { format: mode });
          }
        } catch (err) {
          console.error("Failed to export tournament sheet as PNG", err);
          if (!cancelled) setExportFailed(true);
        } finally {
          if (!cancelled) setIsPdfPrinting(false);
        }
      } else {
        window.print();
        posthog?.capture("report_exported", { format: "print" });
        if (!cancelled) setIsPdfPrinting(false);
      }
    };

    const waitForContent = () => {
      const container = document.getElementById("print-container");
      if (!cancelled && container && container.children.length > 0) {
        // Content rendered — wait for all images to finish loading
        const images = Array.from(container.querySelectorAll("img"));
        const unloaded = images.filter((img) => !img.complete);
        if (unloaded.length > 0) {
          // Wait for remaining images
          let loaded = 0;
          const checkDone = () => {
            loaded++;
            if (!cancelled && loaded >= unloaded.length) {
              setTimeout(() => { if (!cancelled) finish(); }, 200);
            }
          };
          unloaded.forEach((img) => {
            img.addEventListener("load", checkDone, { once: true });
            img.addEventListener("error", checkDone, { once: true });
          });
          // Safety timeout — finish anyway after 3s even if images fail
          setTimeout(() => { if (!cancelled) finish(); }, 3000);
        } else {
          // All images already loaded
          setTimeout(() => { if (!cancelled) finish(); }, 200);
        }
      } else if (!cancelled) {
        requestAnimationFrame(waitForContent);
      }
    };
    requestAnimationFrame(waitForContent);
    return () => { cancelled = true; };
  }, [isPdfPrinting, exportMode, tournamentName, teamName, posthog]);

  // Without the printable report the export stops with a message: at once when the download fails, or at the
  // deadline. A download that ends later prints nothing by itself. The next click tries again.
  useEffect(() => {
    if (!isPdfPrinting) return;
    let cancelled = false;
    const stopWithoutModule = () => {
      if (cancelled || printModule()) return;
      setIsPdfPrinting(false);
      setExportFailed(true);
    };
    const timer = setTimeout(stopWithoutModule, PRINT_WAIT_MS);
    void loadPrintModule().then(stopWithoutModule);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [isPdfPrinting]);

  const versionDiffContextValue = useMemo(() => ({
    diff: versionDiff,
    loading: compareLoading,
    clearDiff: handleClearCompare,
  }), [versionDiff, compareLoading, handleClearCompare]);

  const diffChanges = useMemo(() => {
    if (!versionDiff || versionDiff.changedFields.size === 0) return [];
    const pCount = analysis?.pokemon.length ?? 0;
    return getNavigableChanges(versionDiff, pCount, speciesKeys, plans.length);
  }, [versionDiff, analysis, speciesKeys, plans.length]);

  // goToSlide counts only the slides on show; the indices below count every slide.
  const goToPhysical = useCallback((physical: number) => {
    const visible = visibleIndices.indexOf(physical);
    if (visible >= 0) goToSlide(visible);
  }, [visibleIndices, goToSlide]);

  const handleDiffNavigate = useCallback((change: DiffChange) => {
    goToPhysical(change.slide);
  }, [goToPhysical]);

  // Long-press a Pokemon card in overview → jump to its detail slide.
  // Physical layout: 0 overview · 1 common-modes · 2.. pokemon.
  const handlePokemonLongPress = useCallback((index: number) => goToPhysical(index + 2), [goToPhysical]);

  // Re-import: replace team paste and re-analyze
  const handleUpdatePaste = useCallback((newPaste: string) => {
    setPaste(newPaste);
    handleAnalyze(newPaste);
  }, [setPaste, handleAnalyze]);

  // Inline replace: swap a single Pokemon's species in-place (preserves
  // moves / item / EVs / IVs / nature on that block) so users can fix a
  // typo or change one slot without re-pasting the whole team.
  const handleReplacePokemon = useCallback((index: number, newSpecies: string) => {
    const next = replacePokemonSpecies(paste, index, newSpecies);
    if (next === paste) return;
    setPaste(next);
    handleAnalyze(next);
  }, [paste, setPaste, handleAnalyze]);

  // Swipe navigation for mobile
  const swipeRef = useSwipeNavigation({
    onSwipeLeft: nextSlide,
    onSwipeRight: prevSlide,
    onDoubleTap: nextSlide,
    enabled: !!analysis,
  });

  // Restore the correct accent theme once a team is loaded. The random
  // landing-page accent and the creator-provided shared theme both get
  // reconciled here so the viewer sees the report in the appearance the
  // creator built it in — not whatever random color happened to apply
  // during the paste screen.
  useEffect(() => {
    if (!analysis) return;
    // On shared views, pin to the creator's gen theme (if saved into the
    // share). On own-view, release any prior override so the viewer's own
    // theme takes over.
    if (isSharedView && sharedState?.genTheme) {
      setViewOverrideTheme(sharedState.genTheme as GenTheme);
    } else {
      setViewOverrideTheme(null);
    }
    // Wipe inline random-accent styles from the landing page, then
    // re-apply the effective theme (creator's override or viewer's own).
    // Without this reapply the inline wipe falls through to raw CSS
    // defaults and ignores the viewer/creator theme entirely.
    clearRandomAccent();
    reapplyCurrentTheme();
  }, [analysis, isSharedView, sharedState?.genTheme]);

  // Release the theme override when the viewer leaves the shared view
  // so their own stored theme comes back.
  useEffect(() => {
    if (!isSharedView) {
      setViewOverrideTheme(null);
    }
    return () => setViewOverrideTheme(null);
  }, [isSharedView]);

  // Restore the "duplicate CTA dismissed" flag for the current share so a
  // viewer who closed the banner once never sees it again on the same
  // report. Resets when navigating to a different share id (or away from
  // a shared view) so the next team gets a fresh chance to prompt.
  useEffect(() => {
    if (!isSharedView || !activeShareId) {
      setShareCtaDismissed(false);
      return;
    }
    // localStorage may be blocked — readStorage returns null, so this falls back to in-session state.
    setShareCtaDismissed(readStorage(STORAGE_KEY_BUILDERS.shareCtaDismissed(activeShareId)) === "1");
  }, [isSharedView, activeShareId]);

  const [viewCount, setViewCount] = useState(0);
  const viewTracked = useRef(false);

  // Track view count for shared public reports (once only)
  useEffect(() => {
    if (!isSharedView || !activeShareId || viewTracked.current) return;
    viewTracked.current = true;
    posthog?.capture("report_viewed", { share_id: activeShareId });
    const sessionId = getSessionId();
    if (!sessionId) return;
    fetch(`/api/views/${activeShareId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (data?.viewCount) setViewCount(data.viewCount); })
      .catch(() => {});
  }, [isSharedView, activeShareId]);

  // Open share modal when a share completes with a public URL
  const prevShareStatus = useRef(shareStatus);
  useEffect(() => {
    if (prevShareStatus.current === "copying" && shareStatus === "copied" && lastShareResult?.publicUrl) {
      setShowShareModal(true);
    }
    prevShareStatus.current = shareStatus;
  }, [shareStatus, lastShareResult]);

  // A report needs a tag to be on Explore. For one without any, the share sheet offers the detected regulation.
  const [suggestedRegulation, setSuggestedRegulation] = useState<string>();
  const needsTag = showShareModal && !tags?.regulation && !tags?.eventType && !tags?.archetype?.length;
  useEffect(() => {
    if (!needsTag || !analysis) return;
    let cancelled = false;
    void import("@/lib/analysis/detect-regulation").then(({ detectRegulation }) => {
      if (!cancelled) setSuggestedRegulation(detectRegulation(analysis.pokemon) ?? "Custom");
    });
    return () => { cancelled = true; };
  }, [needsTag, analysis]);

  // Read-only viewers (guests or logged-in non-owners) can open the share sheet
  // for someone else's report without hitting the server. The URL comes from
  // the active share ID — no state is modified on the server.
  const isViewerOnly = isSharedView && !isEditingUnlocked;
  const handleViewerShare = useCallback(() => {
    if (!activeShareId) return;
    const url = `${window.location.origin}/s/${activeShareId}`;
    openShareSheetForUrl(url);
    setShowShareModal(true);
  }, [activeShareId, openShareSheetForUrl]);

  const teamSpecies = analysis?.pokemon.map((p) => p.parsed.species) ?? [];

  // Slide reorder logic — determine if current slide is a reorderable Pokemon or matchup plan
  const pokemonCount = analysis?.pokemon.length ?? 0;
  const plansCount = plans.length;
  // Physical slide layout (after inserting Common Modes at index 1):
  //   0 overview · 1 common-modes · 2..pokemonCount+1 pokemon ·
  //   pokemonCount+2 speed · +3 offensive · +4 defensive ·
  //   pokemonCount+5..+plans matchup plans · last matchup sheet
  const firstPokemonPhys = 2;
  const lastPokemonPhys = pokemonCount + 1;
  const firstMatchupPhys = pokemonCount + 5;
  const isPokemonSlide = physicalSlide >= firstPokemonPhys && physicalSlide <= lastPokemonPhys;
  const isMatchupPlanSlide = physicalSlide >= firstMatchupPhys && physicalSlide < firstMatchupPhys + plansCount;

  const canMoveSlideUp = creatorMode && (
    (isPokemonSlide && physicalSlide > firstPokemonPhys) ||
    (isMatchupPlanSlide && physicalSlide > firstMatchupPhys)
  );
  const canMoveSlideDown = creatorMode && (
    (isPokemonSlide && physicalSlide < lastPokemonPhys) ||
    (isMatchupPlanSlide && physicalSlide < firstMatchupPhys + plansCount - 1)
  );

  const handleMoveSlideUp = useCallback(() => {
    if (isPokemonSlide) {
      const pokemonIdx = physicalSlide - firstPokemonPhys;
      reorderPokemon(pokemonIdx, pokemonIdx - 1);
    } else if (isMatchupPlanSlide) {
      const planIdx = physicalSlide - firstMatchupPhys;
      reorderPlans(planIdx, planIdx - 1);
    }
  }, [isPokemonSlide, isMatchupPlanSlide, physicalSlide, firstPokemonPhys, firstMatchupPhys, reorderPokemon, reorderPlans]);

  const handleMoveSlideDown = useCallback(() => {
    if (isPokemonSlide) {
      const pokemonIdx = physicalSlide - firstPokemonPhys;
      reorderPokemon(pokemonIdx, pokemonIdx + 1);
    } else if (isMatchupPlanSlide) {
      const planIdx = physicalSlide - firstMatchupPhys;
      reorderPlans(planIdx, planIdx + 1);
    }
  }, [isPokemonSlide, isMatchupPlanSlide, physicalSlide, firstPokemonPhys, firstMatchupPhys, reorderPokemon, reorderPlans]);

  // Scroll to top of slide content when navigating between slides
  // Skip during walkthrough — the overlay handles its own scroll positioning
  useEffect(() => {
    if (walkthroughActive) return;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [physicalSlide, tournamentMode, walkthroughActive]);

  // Fork: server-side copy linked back to the original via forked_from_id
  const [forkStatus, setForkStatus] = useState<"idle" | "forking" | "error">("idle");
  const [forkError, setForkError] = useState<string | null>(null);
  const handleForkReport = useCallback(async () => {
    if (!activeShareId || forkStatus === "forking") return;
    if (!isSignedIn) {
      // Route to sign-in flow; Clerk modal will handle the rest.
      // After sign-in the user can click Fork again.
      posthog?.capture("fork_attempted_signed_out", { source_id: activeShareId });
      return;
    }
    setForkStatus("forking");
    setForkError(null);
    posthog?.capture("report_fork_clicked", { source_id: activeShareId });
    try {
      const result = await forkReport(activeShareId);
      if (!result || "error" in result) {
        setForkError(result?.error ?? null);
        setForkStatus("error");
        setTimeout(() => setForkStatus("idle"), 3000);
        return;
      }
      // Account ownership is sufficient; never put edit credentials in URLs.
      // Use a full navigation so useShareUrl re-runs cleanly against the new id.
      window.location.href = `/s/${result.id}`;
    } catch {
      setForkStatus("error");
      setTimeout(() => setForkStatus("idle"), 3000);
    }
  }, [activeShareId, forkStatus, isSignedIn, forkReport]);

  // Show paste input if no analysis and not loading shared view
  if (!analysis && !sharedState && !isSharePending) {
    return (
      <main className="min-h-screen">
        <PasteInput
          preview={preview}
          tournamentTeams={tournamentTeams}
          steps={steps}
          about={about}
          extraImports={<LimitlessImport onImport={importTeam} />}
          paste={paste}
          onPasteChange={setPaste}
          onAnalyze={handleAnalyze}
          selectedTemplate={pendingTemplateId}
          onTemplateSelect={setPendingTemplateId}
        />
        {isPhotoImportEnabled() && <TeamPhotoImport onImport={handleUpdatePaste} />}
        <PageFooter />
      </main>
    );
  }

  // Legacy collaboration links no longer authorize access. Prompt the visitor
  // to use the account that owns the report or has accepted an invitation.
  if (!analysis && isSharePending && editKeyFromUrl && authLoaded && !isSignedIn) {
    return (
      <main className="min-h-[calc(100*var(--dvh))] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-6 animate-fade-in text-center max-w-sm">
          <div className="w-14 h-14 rounded-full bg-accent/10 flex items-center justify-center">
            <UsersIcon width="28" height="28" className="text-accent" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-text-primary">Sign in to continue</h2>
            <p className="text-base text-text-secondary mt-2 leading-relaxed">
              Use the account that owns this report or has accepted a collaborator invitation. A link alone never grants edit access.
            </p>
          </div>
          <SignUpButton mode="modal">
            <button className={buttonClass({ className: "w-full" })}>
              Sign up to collaborate
            </button>
          </SignUpButton>
          <SignInButton mode="modal">
            <button className="text-sm font-semibold text-text-secondary hover:text-accent transition-colors cursor-pointer">
              Already have an account? Sign in
            </button>
          </SignInButton>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load resets the report state */}
          <a href="/" className="inline-flex min-h-11 items-center text-sm font-medium text-text-tertiary hover:text-text-primary transition-colors mt-1">
            or go to home page
          </a>
        </div>
      </main>
    );
  }

  // Loading / error state for shared view. The report appears when it can also be printed, or at the deadline of `useBrowserPrint`.
  if ((!analysis || !printReady) && (sharedState || isSharePending || decodeFailed)) {
    return (
      <main className="min-h-[calc(100*var(--dvh))] flex items-center justify-center p-6">
        {decodeFailed ? (
          <div className="flex flex-col items-center gap-4 animate-fade-in text-center">
            <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-danger">
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </div>
            {/* One text for a private, missing or deleted report: it must not confirm that a report exists. */}
            <p className="text-text-primary font-semibold">{activeShareId ? t.sharedUnavailableTitle : t.failedToLoadShared}</p>
            <p className="text-text-secondary text-sm max-w-xs">
              {!activeShareId ? t.sharedLinkCorrupt : isSignedIn ? t.sharedUnavailableSignedIn : t.sharedUnavailableSignedOut}
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {activeShareId && authLoaded && (isSignedIn ? (
                <Link href="/dashboard?tab=collab" className={buttonClass()}>{t.checkInvites}</Link>
              ) : (
                <SignInButton mode="modal" forceRedirectUrl={`/s/${activeShareId}`}>
                  <button type="button" className={buttonClass()}>{t.signIn}</button>
                </SignInButton>
              ))}
              {/* A link that holds the team itself fails in the same way again. */}
              {activeShareId && (
                <button type="button" onClick={() => window.location.reload()} className={buttonClass({ variant: "secondary" })}>
                  {t.tryAgain}
                </button>
              )}
              <button
                type="button"
                onClick={handleDecodeFailed}
                className={buttonClass({ variant: activeShareId ? "ghost" : "primary" })}
              >
                {t.buildYourOwn}
              </button>
            </div>
          </div>
        ) : (
          <div className="page-container animate-fade-in">
            {/* Skeleton: Tournament info */}
            <div className="flex items-center gap-3 mb-6">
              <div className="skeleton h-7 w-48" />
              <div className="skeleton h-6 w-20" />
              <div className="skeleton h-6 w-16" />
            </div>
            {/* Skeleton: Team summary */}
            <div className="skeleton h-32 w-full mb-8 rounded-xl" />
            {/* Skeleton: Pokemon grid */}
            <SharedReportSkeletonCards />
            <p className="text-center text-text-tertiary text-sm mt-6">{t.loadingSharedTeam}</p>
          </div>
        )}
      </main>
    );
  }

  const collaborationSections = [
    { key: "overview", label: "Team overview" },
    ...speciesKeys.map((key, index) => ({ key: `pokemon:${key}`, label: analysis?.pokemon[index]?.parsed.species ?? key })),
    ...plans.map((plan, index) => ({ key: matchupSectionKey(plan.opponentPaste), label: `Matchup: ${plan.opponentLabel || index + 1}` })),
  ].filter((item, index, items) => items.findIndex((other) => other.key === item.key) === index);
  const activeCollaborationSection = isPokemonSlide ? `pokemon:${speciesKeys[physicalSlide - firstPokemonPhys]}`
    : isMatchupPlanSlide ? matchupSectionKey(plans[physicalSlide - firstMatchupPhys].opponentPaste) : "overview";

  // Show report
  return (
    <ReportUnits>
    {/* While presenting, <main> and the slide scroll. In the editor only the page scrolls. The home page has the site header above the report.
        `overflow-x: hidden` on <body> (globals.css) makes it a scroll container, so nothing sticks to the window. Here the report header must
        stick, also while the tour or a dialog locks <body>, and the site header must scroll away instead of standing behind it. */}
    {!isPresentationStyle && <style>{"@media screen{body{overflow:clip!important;min-height:calc(100*var(--dvh))}header[data-site-nav]{position:relative}html{scroll-padding-bottom:calc(var(--slide-bar-height) + 1rem)}}"}</style>}
    <main className={cn("bg-background", isPresentationStyle ? "h-[calc(100*var(--dvh))] overflow-y-auto" : "flex flex-col min-h-[calc(100*var(--dvh))]", !isPresentationStyle && !isSharedView && "min-h-[calc(100*var(--dvh)-3.5rem-1px)] sm:min-h-[calc(100*var(--dvh)-4rem-1px)]")} style={{ scrollPaddingTop: "var(--nav-height)" }}>
      <Navbar
        isPresentationStyle={isPresentationStyle}
        isSharedView={isSharedView}
        isEditingUnlocked={isEditingUnlocked}
        creatorMode={creatorMode}
        tournamentName={tournamentName}
        placement={placement}
        record={record}
        darkMode={darkMode}
        onDarkModeChange={setDarkMode}
        genTheme={genTheme}
        onGenThemeChange={setGenTheme}
        warnings={warnings}
        saveFlash={saveFlash}
        autoSaveStatus={autoSaveStatus}
        draftSaveStatus={draftSaveStatus}
        draftSaveError={draftSaveError}
        onSaveDraft={saveDraft}
        collaborators={collaborators}
        syncStatus={syncStatus}
        isSampleTeam={isSampleTeam}
        shareStatus={shareStatus}
        shareButtonText={shareButtonText}
        lastShareResult={lastShareResult}
        onShareClick={handleShareClick}
        onGuestShareClick={() => setShowGuestShare(true)}
        onReshare={handleReshare}
        onViewerShare={handleViewerShare}
        creatorRequired={creatorRequired && !creatorName?.trim()}
        isOwner={isOwner}
        activeShareId={activeShareId}
        sessionShareId={sessionShareId}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={canUndo}
        canRedo={canRedo}
        comparingVersion={comparingVersion}
        onCompareVersion={handleCompareVersion}
        onClearCompareVersion={handleClearCompare}
        compareLoading={compareLoading}
        onExportPdf={analysis ? handleExportPdf : undefined}
        regulation={tags?.regulation}
        getTeamPaste={analysis ? () => teamToShowdown(analysis.pokemon.map((p) => p.parsed)) : undefined}
        onCreatePokepaste={analysis ? handleCreatePokepaste : undefined}
        pokepasteCreating={pokepasteCreating}
        onOpenOTSSheet={analysis ? () => setShowOTSSheet(true) : undefined}
        tournamentMode={tournamentMode}
        onSetTournamentMode={analysis ? setTournamentMode : undefined}
        onShowShortcuts={setShowShortcutHint}
        onSetCreatorMode={setCreatorMode}
        onSetPresentationMode={setPresentationMode}
        onEditPresentation={() => {
          // Owner pencil: leave presentation mode AND turn editing on in one
          // gesture. Without explicitly setting creator mode here, the
          // useLayoutEffect that restores creatorMode on present-exit only
          // does so when it was true before entering — but on auto-present
          // owners enter presentation before owner-edit could engage, so the
          // captured value is false. Forcing it true here is the contract.
          setPresentationMode(false);
          setCreatorMode(true);
        }}
        onReset={handleReset}
        onStartTour={!presentationMode && !isViewerOnly ? startWalkthrough : undefined}
      />

      {/* Welcome-back banner — shown when paste was restored from localStorage.
          Signed-in only: its "Get my link" CTA calls handleShareClick, which
          hard-requires an account — for guests the button silently failed AND
          dismissed the banner, while the logged-out banner below simultaneously
          said publishing needs sign-in. Guests get that banner instead. */}
      {wasRestored && !isSharedView && !presentationMode && analysis && isSignedIn && (
        <WelcomeBackBanner onShare={handleShareClick} onDismiss={dismissRestoreBanner} />
      )}

      {/* One strip for the guest's draft notice and the first-visit tour offer. An audience sees neither.
          The offer waits for the cookie choice: one prompt at a time. */}
      {!presentationMode && <EditorNotice
        signedOut={authLoaded && !isSignedIn && !!analysis && !isSharedView}
        tour={walkthroughIsFirstTime && consentDecided ? { onStart: startWalkthrough, onDismiss: dismissWalkthroughPrompt } : undefined}
      />}

      {/* URL length warning */}
      {urlWarning && (
        <UrlWarningBanner message={urlWarning} />
      )}

      {/* Version comparison floating navigator */}
      {versionDiff && diffChanges.length > 0 && (
        <DiffNavigator
          changes={diffChanges}
          onNavigate={handleDiffNavigate}
          onDismiss={handleClearCompare}
          version={versionDiff.version}
          editorName={versionDiff.editorName}
        />
      )}
      {versionDiff && diffChanges.length === 0 && (
        <NoVersionDiffToast version={versionDiff.version} onDismiss={handleClearCompare} />
      )}

      {/* Report content */}
      <FormPreview.Provider value={formPreview}>
      <VersionDiffProvider value={versionDiffContextValue}>
      <PageContainer
        ref={swipeRef}
        role="region"
        aria-roledescription="report slide"
        aria-label={`${slideLabels[currentSlide] ?? "Team report"}, slide ${currentSlide + 1} of ${totalSlides}`}
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home End"
        // The text of a team stays out of PostHog and Clarity recordings.
        data-clarity-mask="true"
        className={cn(
          "ph-mask slide-content pt-4 sm:pt-6 pb-[calc(var(--slide-bar-height)+1rem)]",
          isPresentationStyle
            ? "overflow-x-hidden min-h-[calc(100*var(--dvh)-var(--nav-height)-var(--bottom-nav-height,3.5rem))] sm:min-h-0 sm:h-[calc(100*var(--dvh)-var(--nav-height)-var(--bottom-nav-height,3.5rem))] sm:max-lg:h-[calc(100*var(--dvh)-var(--nav-height)-var(--bottom-nav-height,3.5rem)-1.25rem)] sm:overflow-y-auto sm:scrollbar-thin"
            // The scroll margin keeps a control that gets the focus clear of the header, as the scroll padding above does for the bottom bar.
            : "grow overflow-x-clip [&_:is(a,button,input,select,textarea,summary)]:scroll-mt-20",
        )}
        key={tournamentMode ? "tournament" : physicalSlide}
        style={tournamentMode ? undefined : { viewTransitionName: "slide" }}
      >
        {/*
          VGC-259: every slide needs an <h1>. TeamOverview owns the visible h1 on
          slide 0 (read-only view), so this sr-only heading covers every other
          slide — and tournament mode, which replaces the slide body entirely.
          Visually hidden on purpose: the slides already render their own visible
          titles, so a visible h1 would duplicate them on screen.
        */}
        {(tournamentMode || physicalSlide !== 0) && (
          <h1 className="sr-only">
            {`${tournamentMode ? "Tournament Mode" : (slideLabels[currentSlide] ?? "Team report")}${teamName ? ` — ${teamName}` : ""}`}
          </h1>
        )}
        {tournamentMode ? (
          <TournamentMode
            analysis={analysis!}
            speciesKeys={speciesKeys}
            getSpriteConfig={getSpriteConfig}
            regulation={tags?.regulation}
          />
        ) : (
        <>
        {/* Fork attribution banner — shown on any report that was forked from another */}
        {isSharedView && forkedFrom && (
          <ForkAttributionBanner forkedFrom={forkedFrom} />
        )}
        {/* Hidden slide banner for creator */}
        {creatorMode && isSlideHiddenAt(physicalSlide) && (
          <HiddenSlideBanner
            title={t.thisSlideIsHidden}
            description={t.hiddenSlideDescription}
            showLabel={t.showSlide}
            onShow={handleToggleCurrentSlide}
          />
        )}
        {isEditingUnlocked && activeShareId && (!isOwner || collaboratorNames.length > 0) && <CollaborationWorkspace shareId={activeShareId} activeSection={activeCollaborationSection} sections={collaborationSections} />}
        {collaborationConflict && <CollaborationConflict local={{ ...buildShareState(), allowComments }} remote={collaborationConflict.state} onResolve={resolveCollaborationConflict} />}
        <TeamReport
          analysis={analysis!}
          creatorMode={creatorMode}
          currentSlide={physicalSlide}
          notes={notes}
          onNoteChange={setNote}
          calcs={calcs}
          onAddCalc={addCalc}
          onRemoveCalc={removeCalc}
          onEditCalc={editCalc}
          speciesKeys={speciesKeys}
          roles={roles}
          onRoleChange={setRole}
          teamSummary={summary}
          onTeamSummaryChange={setSummary}
          commonModes={commonModes}
          onCommonModesChange={isReadOnly ? undefined : setCommonModes}
          teamName={teamName}
          onTeamNameChange={setTeamName}
          tournamentName={tournamentName}
          onTournamentNameChange={setTournamentName}
          placement={placement}
          onPlacementChange={setPlacement}
          record={record}
          onRecordChange={setRecord}
          rentalCode={rentalCode}
          onRentalCodeChange={setRentalCode}
          creatorName={creatorName}
          onCreatorNameChange={setCreatorName}
          mvpIndex={mvpIndex}
          onMvpIndexChange={setMvpIndex}
          tags={tags}
          onTagsChange={setTags}
          isReadOnly={isReadOnly}
          isPresentationMode={isPresentationStyle}
          plans={plans}
          onGamePlanNotesChange={updateGamePlanNotes}
          onGamePlanBringChange={updateGamePlanBring}
          onReorderGamePlanBring={reorderGamePlanBring}
          onGamePlanResultChange={updateGamePlanResult}
          onReorderPlans={reorderPlans}
          onAddGamePlan={addGamePlan}
          onRemoveGamePlan={removeGamePlan}
          onRemovePlan={removePlan}
          onAddPlan={addPlan}
          getSpriteConfig={getSpriteConfig}
          onReorderPokemon={isReadOnly ? undefined : reorderPokemon}
          onPokemonLongPress={handlePokemonLongPress}
          onUpdatePaste={isReadOnly ? undefined : handleUpdatePaste}
          onUpdateSpread={isReadOnly ? undefined : (index, spread, reasoning) => {
            handleUpdatePaste(replacePokemonSpread(paste, index, spread));
            const key = speciesKeys[index];
            setNote(key, [notes[key], reasoning].filter(Boolean).join("\n\n"));
          }}
          onReplacePokemon={isReadOnly ? undefined : handleReplacePokemon}
          megaStates={resolvedMegaStates}
          onToggleMega={previewMega}
          privateFields={privateFields}
          onPrivateFieldsChange={isReadOnly || (sessionShareId && !isOwner) ? undefined : setPrivateFields}
          redactedFields={isSharedView && !isOwner ? sharedRedactedFields : undefined}
        />
        </>
        )}

      {/* CTA banner for shared views (read-only viewers) — Notion-style
          "Duplicate this team" prompt. Anonymous viewers see a sign-in
          modal; signed-in viewers fork directly. (VGC-140)
          Public only: the fork API refuses a link-only report. */}
      {isSharedView && isPublic && !isEditingUnlocked && !isPresentationStyle && !shareCtaDismissed && !isOwner && (
        <ShareViewCTA
          isSignedIn={!!isSignedIn}
          onDuplicate={handleForkReport}
          onAnonymousIntent={() => {
            if (activeShareId) {
              posthog?.capture("share_view_duplicate_anonymous", { source_id: activeShareId });
            }
          }}
          onDismiss={() => {
            setShareCtaDismissed(true);
            if (activeShareId) {
              // Storage may be blocked (private browsing, full disk, etc.);
              // dismissal still applies in-session via React state.
              writeStorage(STORAGE_KEY_BUILDERS.shareCtaDismissed(activeShareId), "1");
            }
          }}
          busy={forkStatus === "forking"}
        />
      )}

      {/* Social engagement section for public shared reports — inside scroll container so desktop users can reach it */}
      {isSharedView && !isEditingUnlocked && !isPresentationStyle && activeShareId && (
        <div className="relative z-40 py-6 space-y-4">
          {/* Creator info + secondary actions */}
          <SharedReportActions
            creatorName={creatorName}
            collaboratorNames={collaboratorNames}
            viewCount={viewCount}
            isOwner={isOwner}
            isPublic={isPublic}
            isSignedIn={isSignedIn}
            forkStatus={forkStatus}
            onFork={handleForkReport}
          />
          {allowComments ? (
            <CommentSection shareId={activeShareId} canModerate={isEditingUnlocked} />
          ) : (
            <CommentsDisabledNotice />
          )}

          {/* End-of-report: downloadable Spotify-Wrapped style team card.
              Placed at the emotional peak (after the team has been seen)
              rather than mid-scroll. (VGC-141) */}
          <TeamCardCTA shareId={activeShareId} hasTournament={!!(placement || tournamentName)} />
        </div>
      )}

      </PageContainer>
      </VersionDiffProvider>
      </FormPreview.Provider>

      {/* Slide navigation — hidden in tournament mode */}
      {!tournamentMode && (
        <SlideNavControls
          currentSlide={currentSlide}
          totalSlides={totalSlides}
          isFirst={isFirst}
          isLast={isLast}
          onPrev={prevSlide}
          onNext={nextSlide}
          onGoTo={goToSlide}
          slideLabels={slideLabels}
          // Bottom nav stays locked + visible at all times (even in
          // presentation mode). Report navigation is non-obvious, so the tab
          // bar must always be discoverable — and the old hover-to-reveal
          // auto-hide was unusable on touch devices anyway (no hover to bring
          // it back). Keeping it pinned is the safer, clearer default.
          autoHide={false}
          hiddenStates={creatorMode ? slideHiddenStates : undefined}
          onToggleHide={creatorMode ? handleToggleCurrentSlide : undefined}
          isCurrentHidden={creatorMode ? isSlideHiddenAt(physicalSlide) : false}
          onShowShortcuts={() => setShowShortcutHint(true)}
          canMoveUp={canMoveSlideUp}
          canMoveDown={canMoveSlideDown}
          onMoveUp={handleMoveSlideUp}
          onMoveDown={handleMoveSlideDown}
          changedSlides={versionDiff?.changedSlides}
          visibleIndices={visibleIndices}
          allSlideKeys={allSlideKeys}
          // Mega (Base/Mega) display toggle now lives inside the bottom-nav
          // overflow sheet instead of a standing floating pill, so shared
          // (/s/) views carry zero permanent overlays. Only surfaced when the
          // team has a Mega-capable Pokemon and we're not in a focused mode.
          displayToggle={
            hasMegaCapable && !isPresentationStyle && !tournamentMode && !isPdfPrinting
              ? {
                  hasMega: true,
                  mode: (globalMegaDefault ?? true) ? "mega" : "base",
                  onChange: (m) => {
                    setPreviews(previous => new Map([...previous].filter(([, value]) => value !== "base" && value !== "mega")));
                    setGlobalMegaDefaultAndReset(m === "mega");
                  },
                }
              : undefined
          }
        />
      )}

      {/* Edit mode FAB for mobile (shared views with edit access) */}
      <EditFab
        creatorMode={creatorMode}
        onToggle={() => setCreatorMode(!creatorMode)}
        visible={isSharedView && isEditingUnlocked && !isPresentationStyle}
      />

      {/* Pull-to-refresh for PWA shared views */}
      <PullToRefresh
        enabled={isSharedView && !isPresentationStyle}
        onRefresh={async () => {
          // Trigger a re-fetch by reloading the page in shared views
          window.location.reload();
        }}
      />

      {/* Collaborator management (owner only) + Edit changelog (all editors) */}
      {isSharedView && isEditingUnlocked && activeShareId && (
        <div className="page-container pb-[calc(var(--slide-bar-height)+1rem)]">
          {isOwner && <CollaboratorPanel shareId={activeShareId} />}
          <EditChangelog shareId={activeShareId} />
        </div>
      )}

      {/* Walkthrough overlay */}
      {walkthroughActive && walkthroughStep && (
        <WalkthroughOverlay
          step={walkthroughStep}
          stepIndex={walkthroughStepIndex}
          totalSteps={walkthroughTotalSteps}
          onNext={walkthroughNext}
          onPrev={walkthroughPrev}
          onSkip={walkthroughSkip}
          guidePokemon={walkthroughGuidePokemon}
        />
      )}

      {/* Keyboard shortcut hint overlay (presentation mode) */}
      <ShortcutHintOverlay
        visible={showShortcutHint}
        onDismiss={() => setShowShortcutHint(false)}
        isPresentationMode={isPresentationStyle}
      />

      {/* Share modal — social share options */}
      {showShareModal && lastShareResult?.publicUrl && (
        <ShareModal
          publicUrl={lastShareResult.publicUrl}
          linkCopyFailed={lastShareResult.copied === false}
          reportId={activeShareId ?? sessionShareId ?? undefined}
          teamSpecies={teamSpecies}
          teamCard={{ pokemon: analysis?.pokemon ?? [], regulation: tags?.regulation, megaStates: resolvedMegaStates, formChoices: previews, hideItems: privateFields.includes("item") }}
          showdownPaste={analysis ? teamToShowdown(analysis.pokemon.map((p) => p.parsed)) : undefined}
          rentalCode={rentalCode}
          teamName={teamName}
          tournamentName={tournamentName}
          creatorName={creatorName}
          placement={placement}
          isPublic={isPublic}
          isUnlisted={isUnlisted}
          isOwner={isOwner}
          viewerMode={isViewerOnly}
          onTogglePublic={handleSetPublic}
          onSetVisibility={(isPublic, isUnlisted, newTags) => {
            if (newTags) setTags(newTags);
            void handleSetVisibility(isPublic, isUnlisted, newTags);
          }}
          suggestedRegulation={suggestedRegulation}
          allowComments={allowComments}
          onToggleComments={handleSetAllowComments}
          onClose={() => setShowShareModal(false)}
          tags={tags}
          warnings={warnings}
          publishError={publishError}
          onClearPublishError={clearPublishError}
        />
      )}

      {showGuestShare && (
        <GuestShareDialog paste={paste} privateFields={privateFields} onClose={() => setShowGuestShare(false)} />
      )}

      {/* Visual OTS Sheet modal */}
      {showOTSSheet && analysis && (
        <OTSSheetModal
          pokemon={analysis.pokemon.map((p) => p.parsed)}
          shareUrl={activeShareId ? `${typeof window !== "undefined" ? window.location.origin : "https://pokemonvgcteamreport.com"}/s/${activeShareId}` : undefined}
          tournamentName={tournamentName}
          teamName={teamName}
          regulation={tags?.regulation}
          eventType={tags?.eventType}
          onClose={() => setShowOTSSheet(false)}
        />
      )}

      {/* Outside presentation mode, double-tap keeps the social "like"
          gesture. Presentation reserves double-tap for advancing the deck,
          so the two mobile interactions never fire together. */}
      {isSharedView && activeShareId && (
        <DoubleTapLikeOverlay
          shareId={activeShareId}
          isOwner={isOwner}
          enabled={!!analysis && !isPresentationStyle}
        />
      )}

    </main>

    {/* Export theme picker modal for tournament exports */}
    {showExportThemePicker && (
      <ExportThemePickerModal
        dialogRef={exportThemeDialogRef}
        exportTheme={exportTheme}
        onSelectTheme={setExportTheme}
        pendingExportMode={pendingExportMode}
        onConfirm={confirmExportTheme}
        onClose={() => setShowExportThemePicker(false)}
      />
    )}

    {/* PokéPaste creation error toast */}
    {pokepasteError && (
      <ErrorToast message={`PokéPaste error: ${pokepasteError}`} onDismiss={() => setPokepasteError(null)} />
    )}

    {exportFailed && <ErrorToast message={t.exportFailed} onDismiss={() => setExportFailed(false)} />}

    {forkError && <ErrorToast aboveDuplicateBar message={forkError} onDismiss={() => setForkError(null)} />}

    {/* The share dialog shows this itself, but it opens only after a share worked */}
    {saveError && !showShareModal && (
      <ErrorToast message={saveError} onDismiss={() => { clearPublishError(); clearDraftSaveError(); }} />
    )}

    {/* Portal print container to body so CSS selector body > *:not(#print-container) works */}
    {(isPdfPrinting || browserPrinting) && analysis && PrintableReport && createPortal(
      <div
        id="print-container"
        data-clarity-mask="true"
        className="ph-mask fixed left-[-9999px] top-0 w-[210mm] print:static print:left-auto print:w-auto"
        aria-hidden="true"
        data-export-theme={exportTheme}
        style={printContainerStyle(printMode, exportTheme)}
      >
        <PrintableReport
          analysis={analysis}
          notes={notes}
          calcs={calcs}
          roles={roles}
          speciesKeys={speciesKeys}
          teamSummary={summary}
          tournamentName={tournamentName}
          placement={placement}
          record={record}
          rentalCode={rentalCode}
          creatorName={creatorName}
          mvpIndex={mvpIndex}
          tags={tags}
          plans={plans}
          getSpriteConfig={getSpriteConfig}
          exportMode={printMode}
        />
      </div>,
      document.body
    )}
    </ReportUnits>
  );
}
