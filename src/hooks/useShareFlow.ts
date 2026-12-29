"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useShareUrl } from "@/hooks/useShareUrl";
import { useAuth } from "@clerk/nextjs";
import { usePostHog } from "@/components/providers/PostHogProvider";
import type { ShareableState } from "@/lib/sharing/url-codec";
import { isPasteLengthError } from "@/lib/sharing/paste-limit";
import type { TeamAnalysis } from "@/lib/types/analysis";
import type { TranslationKeys } from "@/lib/i18n/translations/en";

interface ShareFlowOptions {
  analysis: TeamAnalysis | null;
  isSampleTeam: boolean;
  buildShareState: () => ShareableState;
  /** Resolve the local draft being published so unrelated drafts survive. */
  getActiveDraftId?: () => string | null;
  t: TranslationKeys;
  /** Called immediately before any client-initiated save POST fires, so the
   *  collaborative-sync layer can suppress the resulting self-echo. */
  onSaveStart?: () => void;
  /** Called after a save POST resolves (success or failure). */
  onSaveEnd?: (version?: number) => void;
}

export function useShareFlow({ analysis, isSampleTeam, buildShareState, getActiveDraftId, t, onSaveStart, onSaveEnd }: ShareFlowOptions) {
  const { isSignedIn } = useAuth();
  const posthog = usePostHog();
  const {
    conflict, getVersion, receiveRemote, resolveConflict,
    isSharedView, isSharePending, sharedState, shareId: activeShareId,
    editKeyFromUrl, copyShareUrl, autoSave, shareStatus,
    urlWarning, decodeFailed, isEditingUnlocked, isOwner,
    sessionShareId, lastShareResult, openShareSheetForUrl, hasExistingShare, clearStoredShare,
    fetchedIsPublic, fetchedIsUnlisted, fetchedCollaborators, autoSaveStatus, forkedFrom, forkReport, redactedFields,
  } = useShareUrl();

  // New reports are link-only by default. Sharing with friends should not
  // silently publish a report to Explore; creators can opt into discovery in
  // the share sheet once they are ready.
  const [isPublic, setIsPublic] = useState(false);
  const [isUnlisted, setIsUnlisted] = useState(true);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [creatorRequired, setCreatorRequired] = useState(false);
  /** For a save that worked: every paste is short enough now. Any other message stays. */
  const clearLengthError = useCallback(() => setPublishError((error) => (isPasteLengthError(error) ? null : error)), []);

  // Once the user manually changes visibility, the server-fetched values must
  // stop overwriting their choice. The fetch that populates fetchedIsPublic
  // can resolve AFTER an optimistic toggle, which would otherwise snap the
  // toggle back on screen (a visible flicker + UI disagreeing with the save).
  // The ref resets when the values clear (fetchedIsPublic → null on navigating
  // away), so the next report still seeds correctly.
  const visibilityTouchedRef = useRef(false);
  useEffect(() => {
    if (fetchedIsPublic === null) { visibilityTouchedRef.current = false; return; }
    if (!visibilityTouchedRef.current) setIsPublic(fetchedIsPublic);
  }, [fetchedIsPublic]);

  useEffect(() => {
    if (fetchedIsUnlisted === null) return;
    if (!visibilityTouchedRef.current) setIsUnlisted(fetchedIsUnlisted);
  }, [fetchedIsUnlisted]);
  const [allowComments, setAllowCommentsState] = useState(false);

  // allowComments lives in THIS hook, not in useHomePage's buildShareState —
  // so it must be merged into every saved state here. Without this, the flag
  // never reached the server and comments stayed 403 on every report, even
  // after the owner toggled them on in the share sheet.
  //
  // Read through a ref written synchronously by the setter: the ShareModal
  // toggles the flag and fires a save in the SAME tick, so a plain state
  // closure would still persist the old value.
  const allowCommentsRef = useRef(false);
  const setAllowComments = useCallback((v: boolean) => {
    allowCommentsRef.current = v;
    setAllowCommentsState(v);
  }, []);
  const buildStateWithComments = useCallback(
    () => ({ ...buildShareState(), allowComments: allowCommentsRef.current }),
    [buildShareState],
  );

  // Wrap any client-initiated write so the collaborative-sync layer can
  // suppress the self-echo the server sends back for our own version bump.
  // Without this, our own save echoes back over SSE, gets re-applied, mutates
  // local state, and fires another autosave — the runaway loop (§1-B).
  const withSaveSuppression = useCallback(
    async <T>(fn: () => Promise<T>): Promise<T> => {
      onSaveStart?.();
      let savedVersion: number | undefined;
      try {
        const result = await fn();
        savedVersion = (result as { version?: number } | undefined)?.version;
        return result;
      } finally {
        onSaveEnd?.(savedVersion);
      }
    },
    [onSaveStart, onSaveEnd],
  );

  const handleShareClick = useCallback(async () => {
    if (!analysis || isSampleTeam) return;
    setPublishError(null);
    if (!isSignedIn) {
      setPublishError("Sign in to save and share your team report.");
      return;
    }
    const state = buildStateWithComments();
    if (!state.creatorName?.trim()) {
      setCreatorRequired(true);
      return;
    }
    setCreatorRequired(false);
    const result = await withSaveSuppression(() => copyShareUrl(state, isPublic, isUnlisted, getActiveDraftId?.()));
    if (result && !result.ok) {
      // Don't open the edit-link panel on a failed share — surface why instead.
      setPublishError(result.error ?? "Could not share report. Please try again.");
      return;
    }
    const hasMega = analysis.pokemon.some((p) => p.parsed.species.includes("-Mega") || p.parsed.species.includes("-Primal"));
    posthog?.capture("report_shared", {
      regulation: (state.tags as Record<string, unknown>)?.regulation as string ?? "unknown",
      has_mega: hasMega,
      is_public: isPublic,
      pokemon_count: analysis.pokemon.length,
    });
  }, [analysis, isSampleTeam, copyShareUrl, buildStateWithComments, getActiveDraftId, isPublic, isUnlisted, isSignedIn, posthog, withSaveSuppression]);

  const handleReshare = useCallback(async () => {
    if (!analysis) return;
    setPublishError(null);
    const result = await withSaveSuppression(() => copyShareUrl(buildStateWithComments(), isPublic, isUnlisted));
    if (result && !result.ok) setPublishError(result.error ?? "Could not share report. Please try again.");
  }, [analysis, copyShareUrl, buildStateWithComments, isPublic, isUnlisted, withSaveSuppression]);

  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!analysis || !isEditingUnlocked || !isSignedIn || conflict) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(async () => {
      const result = await withSaveSuppression(() => autoSave(buildStateWithComments()));
      // Other failures pass by themselves. This one lasts until the author shortens the paste.
      if (isPasteLengthError(result?.error)) setPublishError(result.error);
      else if (result?.ok) clearLengthError();
    }, 3000);
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [analysis, isEditingUnlocked, isSignedIn, conflict, buildStateWithComments, autoSave, isPublic, isUnlisted, withSaveSuppression, clearLengthError]);

  // Monotonic token so that if two visibility changes overlap, a stale earlier
  // response can't revert the UI to a value the user has since moved past.
  const visibilityReqRef = useRef(0);

  const handleSetPublic = useCallback(async (v: boolean) => {
    visibilityTouchedRef.current = true;
    const reqId = ++visibilityReqRef.current;
    const prevPublic = isPublic; // real previous value, not !v
    setIsPublic(v);
    setPublishError(null);
    const result = await withSaveSuppression(() => autoSave(buildStateWithComments(), v, isUnlisted));
    if (reqId !== visibilityReqRef.current) return; // superseded by a newer toggle
    if (!result.ok) {
      setIsPublic(prevPublic);
      setPublishError(result.error ?? "Could not update visibility.");
    }
  }, [autoSave, buildStateWithComments, isPublic, isUnlisted, withSaveSuppression]);

  const handleSetVisibility = useCallback(async (newIsPublic: boolean, newIsUnlisted: boolean) => {
    visibilityTouchedRef.current = true;
    const reqId = ++visibilityReqRef.current;
    const prevPublic = isPublic;
    const prevUnlisted = isUnlisted;
    setIsPublic(newIsPublic);
    setIsUnlisted(newIsUnlisted);
    setPublishError(null);
    const result = await withSaveSuppression(() => autoSave(buildStateWithComments(), newIsPublic, newIsUnlisted));
    if (reqId !== visibilityReqRef.current) return; // superseded by a newer toggle
    if (!result.ok) {
      setIsPublic(prevPublic);
      setIsUnlisted(prevUnlisted);
      setPublishError(result.error ?? "Could not update visibility.");
    }
  }, [autoSave, buildStateWithComments, isPublic, isUnlisted, withSaveSuppression]);

  const clearPublishError = useCallback(() => setPublishError(null), []);

  const shareButtonText =
    shareStatus === "copying"
      ? t.copying
      : shareStatus === "copied"
        ? lastShareResult?.updated ? t.updated : t.copied
        : shareStatus === "error"
          ? t.failed
          : t.share;

  return {
    conflict, getVersion, receiveRemote, resolveConflict,
    isSharedView, isSharePending, sharedState, activeShareId, editKeyFromUrl,
    shareStatus, urlWarning, decodeFailed, isEditingUnlocked, isOwner,
    sessionShareId, lastShareResult, openShareSheetForUrl, hasExistingShare, clearStoredShare,
    shareButtonText,
    handleShareClick, handleReshare,
    isPublic, setIsPublic, handleSetPublic,
    isUnlisted, setIsUnlisted, handleSetVisibility,
    publishError, clearPublishError, clearLengthError,
    creatorRequired,
    allowComments, setAllowComments,
    autoSaveStatus,
    fetchedCollaborators,
    forkedFrom, forkReport,
    redactedFields,
  };
}
