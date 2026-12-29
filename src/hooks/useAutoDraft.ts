"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import type { ShareableState } from "@/lib/sharing/url-codec";
import type { TeamAnalysis } from "@/lib/types/analysis";
import { isSharePath } from "@/hooks/share-path";
import { readStorageJSON, writeStorageJSON, removeStorage, STORAGE_KEYS } from "@/lib/utils/safe-storage";

const DRAFT_DEBOUNCE_MS = 4000;
const SAVED_STATUS_MS = 3000;

export type DraftSaveStatus = "idle" | "saving" | "saved" | "error";

export interface DraftSaveResult {
  ok: boolean;
  id?: string;
  error?: string;
}

/** The draft of the team on screen. Switching to another draft or team starts a new one. */
interface DraftSession {
  /** Made once for each new team. The server makes one draft for each key, however often a create is sent. */
  key: string;
  id: string | null;
  /** The last requested save, while one is running. The next save of this team waits for it. */
  queue: Promise<unknown> | null;
}

/**
 * The draft of the team that a reload restores. Every tab shares the storage, so
 * it names its paste: an id is only good for the team that it was stored with.
 */
interface StoredDraft {
  key: string;
  id: string | null;
  paste: string;
}

interface AutoDraftOptions {
  paste: string;
  isSignedIn: boolean;
  analysis: TeamAnalysis | null;
  isSampleTeam: boolean;
  isSharedView: boolean;
  buildShareState: () => ShareableState;
  onSaved?: () => void;
}

/** Null for the plain id that older versions stored: nothing says which team it belongs to. */
function readStoredDraft(): StoredDraft | null {
  const stored = readStorageJSON<Partial<StoredDraft> | null>(STORAGE_KEYS.draftId, null);
  return typeof stored?.key === "string" && typeof stored.paste === "string" ? (stored as StoredDraft) : null;
}

/**
 * Auto-saves local reports for signed-in users and exposes an immediate
 * "save for later" action. A resumed draft explicitly replaces the active one,
 * so edits always update the report the user actually opened.
 */
export function useAutoDraft({ paste, isSignedIn, analysis, isSampleTeam, isSharedView, buildShareState, onSaved }: AutoDraftOptions) {
  const [draftId, setDraftId] = useState<string | null>(null);
  const [status, setStatus] = useState<DraftSaveStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  // Changes in the same render as the team, so a callback knows which team it was made for.
  const [sessionKey, setSessionKey] = useState<string>(() => crypto.randomUUID());
  const sessionRef = useRef<DraftSession>({ key: sessionKey, id: null, queue: null });
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitSaveStartedRef = useRef(false);

  const startSession = useCallback((key: string, id: string | null) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    sessionRef.current = { key, id, queue: null };
    setSessionKey(key);
    setDraftId(id);
    setStatus("idle");
    setError(null);
  }, []);

  /** Switch to another draft, or with null to a new team. The stored draft of another tab stays. */
  const setActiveDraft = useCallback((id: string | null) => {
    if (readStoredDraft()?.key === sessionRef.current.key) removeStorage(STORAGE_KEYS.draftId);
    startSession(crypto.randomUUID(), id);
  }, [startSession]);

  /** Go on with the draft of a paste that was restored from this browser. */
  const resumeStoredDraft = useCallback((restoredPaste: string) => {
    const stored = readStoredDraft();
    if (stored?.paste === restoredPaste) startSession(stored.key, stored.id ?? null);
  }, [startSession]);

  // Runs when useTeamReport stores the paste for a reload, so both belong to the same team.
  // Best effort: when a write fails, the pastes differ and a reload starts a new draft.
  useEffect(() => {
    if (!analysis || isSampleTeam || isSharedView || isSharePath()) return;
    const { key, id } = sessionRef.current;
    writeStorageJSON(STORAGE_KEYS.draftId, { key, id, paste } satisfies StoredDraft);
  }, [paste, analysis, isSampleTeam, isSharedView, sessionKey]);

  const clearDraft = useCallback(() => setActiveDraft(null), [setActiveDraft]);

  const saveDraft = useCallback(async (opts?: { exitFlush?: boolean }): Promise<DraftSaveResult> => {
    if (!isSignedIn || !analysis || isSampleTeam || isSharedView) {
      return { ok: false, error: "Sign in and load your own team before saving a draft." };
    }

    // The draft and its content belong together, so take both now, before any wait.
    const session = sessionRef.current;
    const isOpen = () => sessionRef.current === session;
    const closed: DraftSaveResult = { ok: false, error: "Another team is open now." };
    if (session.key !== sessionKey) return closed;
    const state = buildShareState();
    if (!state.paste?.trim()) return { ok: false, error: "Add a team before saving a draft." };

    // One request at a time for each team, in the order of the saves. A save that
    // waited while the user left the team is dropped.
    const earlier = session.queue;
    const request = (async (): Promise<DraftSaveResult> => {
      if (earlier) {
        await earlier;
        if (!isOpen()) return closed;
      }
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
      setStatus("saving");
      setError(null);
      try {
        const res = await fetch("/api/user/drafts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state, draftId: session.id, creationKey: session.key }),
          // keepalive lets the request outlive a closing tab, but browsers
          // cap keepalive bodies at 64 KiB — a large report would make the
          // save throw immediately. So it is ONLY set on the exit flush,
          // where outliving the page is worth the size gamble; in-session
          // autosaves use a normal uncapped fetch. (VGC-267)
          keepalive: opts?.exitFlush === true,
        });
        const data = await res.json().catch(() => null) as { id?: string; error?: string } | null;
        if (!res.ok || !data?.id) {
          throw new Error(data?.error || "Could not save this draft. Please try again.");
        }

        // This editor can be closed by now, and the stored draft can be that of another tab.
        const storedDraft = readStoredDraft();
        if (storedDraft?.key === session.key) writeStorageJSON(STORAGE_KEYS.draftId, { ...storedDraft, id: data.id });

        // After a switch, the id, the status and the message on screen are those of the next team.
        if (isOpen()) {
          session.id = data.id;
          setDraftId(data.id);
          setStatus("saved");
          onSaved?.();
          statusTimerRef.current = setTimeout(() => setStatus("idle"), SAVED_STATUS_MS);
        }
        return { ok: true, id: data.id };
      } catch (saveError) {
        const message = saveError instanceof Error ? saveError.message : "Could not save this draft. Please try again.";
        if (isOpen()) {
          setStatus("error");
          setError(message);
        }
        return { ok: false, error: message };
      }
    })();

    session.queue = request;
    const result = await request;
    if (session.queue === request) session.queue = null;
    return result;
  }, [analysis, buildShareState, isSampleTeam, isSharedView, isSignedIn, sessionKey, onSaved]);

  useEffect(() => {
    if (!isSignedIn || !analysis || isSampleTeam || isSharedView) return;

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => { void saveDraft(); }, DRAFT_DEBOUNCE_MS);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isSignedIn, analysis, isSampleTeam, isSharedView, saveDraft]);

  useEffect(() => {
    if (!isSignedIn || !analysis || isSampleTeam || isSharedView) return;

    const flushOnExit = () => {
      if (exitSaveStartedRef.current) return;
      exitSaveStartedRef.current = true;
      void saveDraft({ exitFlush: true });
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") flushOnExit();
      else exitSaveStartedRef.current = false;
    };

    window.addEventListener("pagehide", flushOnExit);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flushOnExit);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isSignedIn, analysis, isSampleTeam, isSharedView, saveDraft]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
  }, []);

  return {
    draftId,
    status,
    error,
    clearError: () => setError(null),
    saveDraft,
    setActiveDraft,
    resumeStoredDraft,
    clearDraft,
  };
}
