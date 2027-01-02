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
    conflict, getVersion, receiveRemote, resolveConflict, getSavedPaste,
    isSharedView, isSharePending, sharedState, shareId: activeShareId,
    editKeyFromUrl, copyShareUrl, autoSave, shareStatus,
    urlWarning, decodeFailed, isEditingUnlocked, isOwner,
    session, sessionShareId, lastShareResult, openShareSheetForUrl, hasExistingShare, clearStoredShare,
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
  // The ref resets when the report closes, so the next one still seeds correctly.
  const visibilityTouchedRef = useRef(false);

  // Monotonic token so that if two visibility changes overlap, a stale earlier
  // response can't revert the UI to a value the user has since moved past.
  const visibilityReqRef = useRef(0);
  /** What the server last said about this report. A refused change goes back to this. */
  const savedVisibilityRef = useRef({ isPublic: false, isUnlisted: true });
  /** A newer choice that arrives during a save replaces the ones that wait (`reqId`), so none of them is ever stored. */
  const visibilityQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const sessionRef = useRef(session);
  sessionRef.current = session;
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

  // The choices of one report or account never carry over: the next one starts
  // link-only, without comments. This stands above the effects that read a
  // fetched report, so that its own values win.
  useEffect(() => {
    visibilityReqRef.current++;
    visibilityQueueRef.current = Promise.resolve(); // a save that hangs must not hold up the next report
    visibilityTouchedRef.current = false;
    savedVisibilityRef.current = { isPublic: false, isUnlisted: true };
    setIsPublic(false);
    setIsUnlisted(true);
    setAllowComments(false);
  }, [session, setAllowComments]);

  useEffect(() => {
    if (fetchedIsPublic === null) return;
    savedVisibilityRef.current.isPublic = fetchedIsPublic;
    if (!visibilityTouchedRef.current) setIsPublic(fetchedIsPublic);
  }, [fetchedIsPublic, session]);

  useEffect(() => {
    if (fetchedIsUnlisted === null) return;
    savedVisibilityRef.current.isUnlisted = fetchedIsUnlisted;
    if (!visibilityTouchedRef.current) setIsUnlisted(fetchedIsUnlisted);
  }, [fetchedIsUnlisted, session]);

  // Every fetch gives a new object, also one of the same report for another account.
  useEffect(() => {
    if (sharedState) setAllowComments(!!sharedState.allowComments);
  }, [sharedState, setAllowComments]);

  const buildStateWithComments = useCallback(
    () => ({ ...buildShareState(), allowComments: allowCommentsRef.current }),
    [buildShareState],
  );

  /** The builder of the newest render: a save that waits for another must send the edits made meanwhile. */
  const buildStateRef = useRef(buildStateWithComments);
  buildStateRef.current = buildStateWithComments;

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

  /** Show what the server stored. It can differ from the choice here: a team that was shared before keeps its visibility. */
  const adoptVisibility = useCallback((result: { isPublic?: boolean; isUnlisted?: boolean }, reqId: number) => {
    if (result.isPublic === undefined || result.isUnlisted === undefined) return;
    savedVisibilityRef.current = { isPublic: result.isPublic, isUnlisted: result.isUnlisted };
    if (reqId !== visibilityReqRef.current) return; // a newer choice is on screen
    setIsPublic(result.isPublic);
    setIsUnlisted(result.isUnlisted);
  }, []);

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
    const reqId = visibilityReqRef.current;
    const result = await withSaveSuppression(() => copyShareUrl(state, isPublic, isUnlisted, getActiveDraftId?.()));
    if (result && !result.ok) {
      // Don't open the edit-link panel on a failed share — surface why instead.
      setPublishError(result.error ?? "Could not share report. Please try again.");
      return;
    }
    if (result) adoptVisibility(result, reqId);
    const hasMega = analysis.pokemon.some((p) => p.parsed.species.includes("-Mega") || p.parsed.species.includes("-Primal"));
    posthog?.capture("report_shared", {
      regulation: (state.tags as Record<string, unknown>)?.regulation as string ?? "unknown",
      has_mega: hasMega,
      is_public: result?.isPublic ?? isPublic,
      pokemon_count: analysis.pokemon.length,
    });
  }, [analysis, isSampleTeam, copyShareUrl, buildStateWithComments, getActiveDraftId, isPublic, isUnlisted, isSignedIn, posthog, withSaveSuppression, adoptVisibility]);

  const handleReshare = useCallback(async () => {
    if (!analysis) return;
    setPublishError(null);
    const reqId = visibilityReqRef.current;
    const result = await withSaveSuppression(() => copyShareUrl(buildStateWithComments(), isPublic, isUnlisted));
    if (result && !result.ok) setPublishError(result.error ?? "Could not share report. Please try again.");
    else if (result) adoptVisibility(result, reqId);
  }, [analysis, copyShareUrl, buildStateWithComments, isPublic, isUnlisted, withSaveSuppression, adoptVisibility]);

  // A report shared from the home page has a session, but only the fetch of /s/{id} unlocks editing.
  const canAutoSave = isEditingUnlocked || (!!sessionShareId && !isSampleTeam);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!analysis || !canAutoSave || !isSignedIn || conflict) return;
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
  }, [analysis, canAutoSave, isSignedIn, conflict, buildStateWithComments, autoSave, isPublic, isUnlisted, withSaveSuppression, clearLengthError]);

  /** `tags` replaces those of the report for this save: a tag set in the same tap is not in the state yet. */
  const handleSetVisibility = useCallback((newIsPublic: boolean, newIsUnlisted: boolean, tags?: ShareableState["tags"]): Promise<void> => {
    visibilityTouchedRef.current = true;
    const reqId = ++visibilityReqRef.current;
    setIsPublic(newIsPublic);
    setIsUnlisted(newIsUnlisted);
    setPublishError(null);
    const save = async () => {
      if (reqId !== visibilityReqRef.current) return; // superseded while it waited
      const result = await withSaveSuppression(() => autoSave({ ...buildStateRef.current(), ...(tags && { tags }) }, newIsPublic, newIsUnlisted));
      if (result.ok) return adoptVisibility(result, reqId);
      if (reqId !== visibilityReqRef.current) return; // superseded by a newer toggle
      setIsPublic(savedVisibilityRef.current.isPublic);
      setIsUnlisted(savedVisibilityRef.current.isUnlisted);
      setPublishError(result.error ?? "Could not update visibility.");
    };
    const queued = visibilityQueueRef.current.then(save, save);
    visibilityQueueRef.current = queued;
    return queued;
  }, [autoSave, withSaveSuppression, adoptVisibility]);

  const handleSetPublic = useCallback((v: boolean) => handleSetVisibility(v, isUnlisted), [handleSetVisibility, isUnlisted]);

  /** Saves only the comments switch: no visibility goes with it. */
  const handleSetAllowComments = useCallback(async (v: boolean) => {
    setAllowComments(v);
    setPublishError(null);
    const session = sessionRef.current;
    const result = await withSaveSuppression(() => autoSave(buildStateWithComments()));
    if (result.ok || session !== sessionRef.current) return;
    setAllowComments(!v);
    setPublishError(result.error ?? "Could not update comments.");
  }, [autoSave, buildStateWithComments, setAllowComments, withSaveSuppression]);

  const clearPublishError = useCallback(() => setPublishError(null), []);

  const shareButtonText =
    shareStatus === "copying"
      ? t.copying
      : shareStatus === "copied"
        ? lastShareResult?.updated ? t.updated : lastShareResult?.copied === false ? t.savedBang : t.copied
        : shareStatus === "error"
          ? t.failed
          : t.share;

  return {
    conflict, getVersion, receiveRemote, resolveConflict, getSavedPaste,
    isSharedView, isSharePending, sharedState, activeShareId, editKeyFromUrl,
    shareStatus, urlWarning, decodeFailed, isEditingUnlocked, isOwner,
    sessionShareId, lastShareResult, openShareSheetForUrl, hasExistingShare, clearStoredShare,
    shareButtonText,
    handleShareClick, handleReshare,
    isPublic, setIsPublic, handleSetPublic,
    isUnlisted, setIsUnlisted, handleSetVisibility,
    publishError, clearPublishError, clearLengthError,
    creatorRequired,
    allowComments, setAllowComments, handleSetAllowComments,
    autoSaveStatus,
    fetchedCollaborators,
    forkedFrom, forkReport,
    redactedFields,
  };
}
