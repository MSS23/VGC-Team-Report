"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { editorFingerprint, reportFingerprint } from "@/lib/sharing/collaboration";
import { usePathname, useSearchParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import {
  decodeShareState,
  type ShareableState,
} from "@/lib/sharing/url-codec";
import { copyText } from "@/lib/utils/copy-text";
import { extractSpecies } from "@/lib/utils/extract-species";
import { removeStorage, STORAGE_KEYS } from "@/lib/utils/safe-storage";

type ShareStatus = "idle" | "copying" | "copied" | "error";

export interface ForkedFromMeta {
  id: string;
  creatorName: string | null;
  tournamentName: string | null;
  species: string[];
  deleted: boolean;
}

const SHARE_TOKENS_KEY = STORAGE_KEYS.shareTokens;

interface StoredShareInfo {
  shareId: string;
  editToken: string;
}

/** Detect share ID from hash (fallback for #id= links). */
function detectHashId(): string | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash;
  if (hash.startsWith("#id=")) return hash.slice("#id=".length) || null;
  return null;
}

/**
 * Detect share ID from the URL pathname (e.g. /s/abcd1234).
 *
 * It also keeps the share alive after we clean the URL with
 * `history.replaceState(null, "", "/s/{id}")` further down. The App Router syncs
 * `useSearchParams` with window history changes, so once the `?s=` query param
 * is gone, `searchParams.get("s")` returns null. Without the pathname, the
 * clearing effect would wipe sharedState and send the viewer back to the
 * homepage.
 */
function shareIdFromPath(pathname: string | null): string | null {
  const match = pathname?.match(/^\/s\/([A-Za-z0-9]{8})(?:\/|$)/);
  return match ? match[1] : null;
}

function detectInlineData(): string | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash;
  if (hash.startsWith("#data=")) return hash.slice("#data=".length) || null;
  return null;
}

/**
 * Keys that `POST /api/share` deliberately stores looser than
 * `ShareableStateSchema` accepts: `hiddenSlides` is written as
 * `(number | string)[]` (legacy numeric slide ids) and `spriteSettings` as an
 * unchecked `unknown`. Both are view preferences rather than report content —
 * `hiddenSlides` feeds a `Set<string>` of slide keys and `spriteSettings` has
 * no reader left in the client — so a legacy value in one of them must not
 * make a legitimate report unopenable.
 */
const LEGACY_TOLERANT_KEYS = ["hiddenSlides", "spriteSettings"] as const;

/**
 * Runtime-validate a `/api/share/{id}` body before it becomes report state.
 *
 * VGC-146 added `ShareableStateSchema` and wired it into the URL-decode path
 * (`decodeShareState`), which runs `safeParse` and fails closed. The fetch
 * path — the one every `/s/{id}` view actually takes — kept an unchecked
 * `as ShareableState` cast, so a malformed row or a tampered response could
 * push arbitrary shapes into the report viewer. That blows up inside React's
 * render pass, where the `.catch()` on the fetch chain cannot see it, and the
 * viewer gets a white screen instead of the existing error state.
 *
 * Mirrors the codec exactly: `null` on shape mismatch, which `settle()` turns
 * into the "corrupt link" screen the hook already shows. No new error UX.
 *
 * The schemas are loaded with `await import()` on purpose — a static import
 * would pull ~63 kB gzip of zod back into the homepage bundle and undo
 * VGC-256 (see the rules block in `url-codec.schemas.ts`).
 */
export async function parseFetchedShareState(
  raw: unknown,
): Promise<ShareableState | null> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { ShareableStateSchema } = await import("@/lib/sharing/url-codec.schemas");

  const parsed = ShareableStateSchema.safeParse(raw);
  if (parsed.success) return parsed.data as ShareableState;

  // Retry once with the legacy-tolerant keys removed, but only when every
  // complaint is about one of them. Anything structural — paste, notes,
  // matchupPlans, tags… — still fails closed.
  const offending = parsed.error.issues.map((issue) => issue.path[0]);
  const onlyTolerable =
    offending.length > 0 &&
    offending.every(
      (key) =>
        typeof key === "string" &&
        (LEGACY_TOLERANT_KEYS as readonly string[]).includes(key),
    );
  if (!onlyTolerable) return null;

  const relaxed: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  for (const key of LEGACY_TOLERANT_KEYS) delete relaxed[key];
  const retry = ShareableStateSchema.safeParse(relaxed);
  return retry.success ? (retry.data as ShareableState) : null;
}

export function useShareUrl() {
  const { isLoaded: isAuthLoaded, userId } = useAuth();
  // Use Next.js searchParams (works correctly across SSR and hydration)
  const searchParams = useSearchParams();
  const pathname = usePathname();
  // shareId resolves in priority order:
  //   1. /s/{id} pathname: the server made the head tags for this report, so
  //      a stray ?s= must not open another one
  //   2. ?s= query param (older links to the homepage)
  //   3. the pathname in the address bar (after we clean the URL via
  //      history.replaceState)
  //   4. #id= hash fragment (legacy short-link format)
  // (1) and (2) come from the router, so they always belong to the same page.
  // In Next.js 16, useSearchParams stays in sync with history.replaceState, so
  // the query-param read drops to null the moment we rewrite the URL. Without
  // the pathname, the clearing effect below would tear down the in-progress
  // shared view.
  const shareId =
    shareIdFromPath(pathname) ||
    searchParams.get("s") ||
    (typeof window === "undefined" ? null : shareIdFromPath(window.location.pathname)) ||
    detectHashId();
  const editKeyFromUrl = searchParams.get("key") || null;
  const [inlineData] = useState(detectInlineData);
  const isSharePending = !!(shareId || inlineData);

  const [isSharedView, setIsSharedView] = useState(false);
  const [sharedState, setSharedState] = useState<ShareableState | null>(null);
  const versionRef = useRef(0);
  const baselineRef = useRef<ShareableState | null>(null);
  const conflictRef = useRef<{ state: ShareableState; version: number } | null>(null);
  const [conflict, setConflictState] = useState<typeof conflictRef.current>(null);
  const setConflict = useCallback((value: typeof conflictRef.current) => { conflictRef.current = value; setConflictState(value); }, []);
  const getVersion = useCallback(() => versionRef.current, []);
  const receiveRemote = useCallback((state: ShareableState, version: number, local: ShareableState) => {
    if (version <= versionRef.current) return false;
    if (conflictRef.current || (baselineRef.current && editorFingerprint(local) !== editorFingerprint(baselineRef.current))) {
      setConflict({ state, version }); return false;
    }
    versionRef.current = version; baselineRef.current = state; return true;
  }, [setConflict]);
  const resolveConflict = useCallback((choice: "remote" | "local") => {
    const latest = conflictRef.current;
    if (!latest) return null;
    versionRef.current = latest.version; baselineRef.current = latest.state;
    setConflict(null);
    return choice === "remote" ? latest.state : null;
  }, [setConflict]);
  const [shareStatus, setShareStatus] = useState<ShareStatus>("idle");
  const [urlWarning, setUrlWarning] = useState<string | null>(null);
  const [decodeFailed, setDecodeFailed] = useState(false);
  const [isEditingUnlocked, setIsEditingUnlocked] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [fetchedIsPublic, setFetchedIsPublic] = useState<boolean | null>(null);
  const [fetchedIsUnlisted, setFetchedIsUnlisted] = useState<boolean | null>(null);
  const [fetchedCollaborators, setFetchedCollaborators] = useState<string[]>([]);
  const [forkedFrom, setForkedFrom] = useState<ForkedFromMeta | null>(null);
  const [redactedFields, setRedactedFields] = useState<string[]>([]);
  const [lastShareResult, setLastShareResult] = useState<{
    updated: boolean;
    publicUrl?: string;
    /** False when the browser refused to copy the link. */
    copied?: boolean;
  } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Active session refs — only set from a server response after account
  // authorization, or after this account creates/updates a share. They are
  // deliberately memory-only and are the source of truth for update vs create.
  const activeEditTokenRef = useRef<string | null>(null);
  const activeShareIdRef = useRef<string | null>(null);
  // Goes up when the page leaves a report. An answer to a save of that report
  // must not touch the next one: it would make the old share active again, and
  // the next Share would put the new team in it.
  const sessionRef = useRef(0);
  /** The same count as state, for the choices of the report in `useShareFlow`. */
  const [session, setSession] = useState(0);
  // Reactive state version of activeShareIdRef — tracks whether a share session exists
  // (set after sharing from home page, or when viewing own report at /s/{id})
  const [sessionShareId, setSessionShareId] = useState<string | null>(null);
  /** One save at a time: two at once carry the same version, and the server refuses the second as a conflict. */
  const saveQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const accountRef = useRef<string | null>(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const autoSaveResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Leave the open report: another report, another address or another account. Nothing of it may reach the next one. */
  const closeReport = useCallback(() => {
    setSession(++sessionRef.current);
    saveQueueRef.current = Promise.resolve(); // a save that hangs must not hold up the next report
    activeEditTokenRef.current = null;
    activeShareIdRef.current = null;
    versionRef.current = 0; baselineRef.current = null; setConflict(null);
    setSessionShareId(null);
    setLastShareResult(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (autoSaveResetRef.current) clearTimeout(autoSaveResetRef.current);
    setShareStatus("idle");
    setAutoSaveStatus("idle");
  }, [setConflict]);

  // Remove token data written by older releases. It is never read by this
  // version, and clearing it avoids leaving obsolete edit credentials in a
  // shared browser profile.
  useEffect(() => {
    removeStorage(SHARE_TOKENS_KEY); // storage may be unavailable
  }, []);

  // Clear the shared report when URL no longer points at a share. The effect
  // below runs in the same moment and closes its edit session.
  // Without this, navigating from /s/{id} back to / would leave
  // activeShareIdRef/activeEditTokenRef pointing at the old share, causing
  // the next Share click to silently overwrite that report with whatever
  // is currently in memory. React bails out of setState when the value is
  // unchanged, so running this unconditionally on every home-page render
  // is effectively free.
  useEffect(() => {
    if (shareId || inlineData) return;
    setSharedState(null);
    setIsSharedView(false);
    setIsEditingUnlocked(false);
    setIsOwner(false);
    setFetchedIsPublic(null);
    setFetchedIsUnlisted(null);
    setFetchedCollaborators([]);
    setForkedFrom(null);
    setRedactedFields([]);
  }, [shareId, inlineData]);

  // Fetch shared state on mount
  useEffect(() => {
    if (shareId && !isAuthLoaded) return;

    // Auth changes must revoke the editable client state immediately. The
    // authenticated refetch below is the only path that can unlock it again.
    closeReport();
    // What the last account could read may be private, or show fields hidden from the next one.
    if (accountRef.current && accountRef.current !== userId) {
      setSharedState(null);
      setIsSharedView(false);
      setFetchedCollaborators([]);
      setForkedFrom(null);
      setRedactedFields([]);
    }
    accountRef.current = userId ?? null;
    setFetchedIsPublic(null);
    setFetchedIsUnlisted(null);
    setIsEditingUnlocked(false);
    setIsOwner(false);

    let settled = false;
    // Clear any stale failure from a previous run. decodeFailed is otherwise
    // write-once (never reset), so a single spurious timeout would lock the
    // viewer on the "corrupt link" error screen forever, even after a retry.
    setDecodeFailed(false);
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        // Abort the in-flight fetch so a late success can't half-apply after
        // we've already given up.
        controller.abort();
        setDecodeFailed(true);
      }
    }, 15000); // 5s was too aggressive for Neon cold start + edge miss on slow networks

    const settle = (state: ShareableState | null, editable?: boolean) => {
      if (settled || controller.signal.aborted) return;
      settled = true;
      clearTimeout(timeout);
      if (state) {
        setIsSharedView(true);
        setSharedState(state);
        if (editable) {
          setIsEditingUnlocked(true);
        }
      } else {
        setDecodeFailed(true);
      }
    };

    if (shareId) {
      // Always fetch without the edit key first — the API will grant edit
      // access to authenticated owners/collaborators automatically.
      // A legacy ?key= may still trigger the sign-in explanation in page.tsx,
      // but it is never sent to the API. The account alone determines access.
      const fetchUrl = `/api/share/${shareId}`;

      fetch(fetchUrl, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then(async (data) => {
          if (controller.signal.aborted) return; // asked for another account or address
          if (!data || typeof data !== "object") return settle(null);
          const editable = data._editable === true;
          if (data._isPublic !== undefined) setFetchedIsPublic(!!data._isPublic);
          if (data._isUnlisted !== undefined) setFetchedIsUnlisted(!!data._isUnlisted);
          setIsOwner(!!data._isOwner);
          setForkedFrom((data._forkedFrom as ForkedFromMeta | null) ?? null);
          setRedactedFields(Array.isArray(data._redactedFields) ? (data._redactedFields as string[]) : []);
          // The API returns _editToken for authenticated owners/collaborators
          const ownerEditToken = data._editToken as string | undefined;
          // Strip internal flags before treating as ShareableState
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { _editable, _isPublic: _ip, _isUnlisted: _iu, _editToken: _et, _isOwner: _io, _version: _v, _collaborators: _c, _forkedFrom: _ff, _redactedFields: _rf, ...state } = data;
          if (Array.isArray(_c)) setFetchedCollaborators(_c as string[]);
          // Runtime-validated instead of cast — a malformed body fails closed
          // into the same error screen a corrupt link already produces.
          const validated = await parseFetchedShareState(state);
          if (controller.signal.aborted) return;
          // The conflict baseline is captured from the VALIDATED state, never
          // from `state` (the raw body). `ShareableStateSchema` is a
          // `z.object()`, so it strips unknown keys — a legacy `replays` array
          // is the documented example — while `editorFingerprint` enumerates
          // every key it is given. Seeding the baseline from the raw body
          // therefore made baseline and working state differ by construction,
          // and `receiveRemote` raised a conflict the user never caused on the
          // first collaborative update to any report whose stored row carried
          // an extra key. Assigning the parsed value keeps the two
          // fingerprint-identical, and drops the unchecked cast with it.
          //
          // A rejected body leaves no baseline and no version at all: the
          // viewer is on the "corrupt link" screen with nothing loaded, so
          // there is no local state for a later remote update to be compared
          // against. Leaving a half-set baseline behind that screen is what
          // made the failure path poisonous.
          if (validated) {
            versionRef.current = Number(_v) || 1;
            baselineRef.current = validated;
          } else {
            versionRef.current = 0;
            baselineRef.current = null;
          }
          // Set active edit session — only from server-provided token
          // (authenticated), and only for a report that actually validated: a
          // rejected body must not leave an editable session pointing at that
          // share, or the next save would overwrite it from memory.
          if (validated && editable && ownerEditToken) {
            activeEditTokenRef.current = ownerEditToken;
            activeShareIdRef.current = shareId;
            setSessionShareId(shareId);
          }
          settle(validated, editable);
        })
        .catch(() => settle(null));

      // Replace URL with clean /s/{id} path (strip query params but keep share context)
      history.replaceState(null, "", `/s/${shareId}`);

      return () => { clearTimeout(timeout); controller.abort(); };
    }

    if (inlineData) {
      decodeShareState(inlineData)
        .then((state) => settle(state))
        .catch(() => settle(null));
      return () => { clearTimeout(timeout); controller.abort(); };
    }

    clearTimeout(timeout);
    // editKeyFromUrl is intentionally not a dependency: it has no bearing on
    // access, and history.replaceState strips it immediately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareId, inlineData, isAuthLoaded, userId]);

  /** Get the active share info for this session (from refs, not localStorage). */
  const getActiveShare = useCallback((): StoredShareInfo | null => {
    if (activeShareIdRef.current && activeEditTokenRef.current) {
      return {
        shareId: activeShareIdRef.current,
        editToken: activeEditTokenRef.current,
      };
    }
    return null;
  }, []);

  /** Sends one save when the one before it has its answer. Gives null when the report was closed meanwhile, or when an autosave of an edit has nothing new. */
  const postShare = useCallback((state: ShareableState, options: (active: StoredShareInfo | null) => Record<string, unknown>, autoSave?: "edit" | "visibility") => {
    const session = sessionRef.current;
    const run = async () => {
      if (session !== sessionRef.current) return null;
      const active = getActiveShare();
      // The save before this one found a newer version. The author chooses first; the next edit saves again.
      if (conflictRef.current) return { ok: false, status: 409, data: { error: "Resolve the collaboration conflict first." }, active };
      const saved = autoSave ? baselineRef.current : null;
      // On the home page, other species start with empty notes and no summary. Only Share puts that team in the report.
      const other = saved && !isSharedView && extractSpecies(state.paste).sort().join() !== extractSpecies(saved.paste).sort().join();
      const content = !other ? state : {
        ...saved,
        allowComments: state.allowComments,
        ...(autoSave === "visibility" && { tags: { ...state.tags, ...saved.tags } }), // a public report needs one
      };
      // Not `editorFingerprint`: it ignores the theme, and a change of the theme is saved too.
      if (autoSave === "edit" && saved && reportFingerprint(content) === reportFingerprint(saved)) return null;
      const res = await fetch("/api/share", {
        method: "POST",
        signal: AbortSignal.timeout(30_000), // the next saves wait for this one
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          state: content,
          expectedVersion: active ? versionRef.current || undefined : undefined,
          existingId: active?.shareId,
          editToken: active?.editToken,
          ...options(active),
        }),
      });
      const data = res.ok ? await res.json() : await res.json().catch(() => null);
      // "Use theirs" puts this state over the author's report and saves it, so it must be a report.
      const theirs = res.status === 409 && data?.state ? await parseFetchedShareState(data.state).catch(() => null) : null;
      if (session !== sessionRef.current) return null;
      if (res.ok) {
        const version = Number(data.version) || versionRef.current || 1;
        if (version >= versionRef.current) { versionRef.current = version; baselineRef.current = content; }
        if (!active) {
          activeEditTokenRef.current = data.editToken;
          activeShareIdRef.current = data.id;
        }
      } else if (theirs && Number.isInteger(Number(data.version))) {
        setConflict({ state: theirs, version: Number(data.version) });
      } else if (res.status === 409 && data?.state) {
        data.error = "A teammate saved a newer version, but it could not be read. Reload the page to get their changes before saving again.";
      }
      return { ok: res.ok, status: res.status, data, active };
    };
    const result = saveQueueRef.current.then(run, run);
    saveQueueRef.current = result;
    return result;
  }, [getActiveShare, setConflict, isSharedView]);

  const copyShareUrl = useCallback(async (
    state: ShareableState,
    isPublic?: boolean,
    isUnlisted?: boolean,
    draftId?: string | null,
  ): Promise<{ ok: boolean; error?: string; version?: number; isPublic?: boolean; isUnlisted?: boolean }> => {
    if (conflictRef.current) return { ok: false, error: "Resolve the collaboration conflict first." };
    setShareStatus("copying");
    setUrlWarning(null);
    setLastShareResult(null);
    const session = sessionRef.current;
    try {
      let publicUrl: string;
      let saved: { isPublic?: boolean; isUnlisted?: boolean };

      try {
        const answer = await postShare(state, (active) => ({
          draftId: draftId ?? undefined,
          // Only for a new report. Sharing one again never changes who can see it:
          // this page can be older than a change made on another device.
          isPublic: active ? undefined : isPublic,
          isUnlisted: active ? undefined : isUnlisted,
          isPublish: true,
        }));
        if (!answer) return { ok: true }; // that report is closed
        const { ok, status, data, active } = answer;
        if (!ok) {
          // Surface the server's reason (e.g. "no tags on this report") so the
          // caller can show it, instead of swallowing it into a transient
          // "Failed" button label with no explanation.
          setShareStatus("error");
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => setShareStatus("idle"), 3000);
          return { ok: false, error: typeof data?.error === "string" ? data.error : `Share failed (${status})` };
        }
        const { id, updated } = data;
        saved = { isPublic: data.isPublic, isUnlisted: data.isUnlisted };
        publicUrl = `${window.location.origin}/s/${id}`;
        setSessionShareId(id);
        setLastShareResult({ updated, publicUrl });
        // The server gives a new share to the caller, so the owner-only parts
        // of ShareModal open at once. An update keeps the flag it has: an
        // accepted collaborator can reshare too, and is not the owner.
        if (id !== active?.shareId) setIsOwner(true);
      } catch {
        if (session !== sessionRef.current) return { ok: true };
        setShareStatus("error");
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setShareStatus("idle"), 3000);
        return { ok: false, error: "Network error while sharing. Please try again." };
      }

      // The report is saved, so this is a success. The share dialog tells the author when the link was not copied.
      const copied = await copyText(publicUrl);
      if (session !== sessionRef.current) return { ok: true };
      setLastShareResult((result) => result && { ...result, copied });
      setShareStatus("copied");

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setShareStatus("idle");
      }, 5000);
      return { ok: true, version: versionRef.current, ...saved };
    } catch {
      if (session !== sessionRef.current) return { ok: true };
      setShareStatus("error");
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setShareStatus("idle"), 2000);
      return { ok: false, error: "Could not copy the share link." };
    }
  }, [postShare]);

  /**
   * Silent auto-save: push current state to the server.
   *
   * Returns a result object so callers (e.g. the visibility toggle) can
   * react to failures and revert optimistic UI changes. Previously this
   * returned void and swallowed every non-200 response into a generic
   * "error" status, which is how a failed "List on Explore" toggle could
   * look "saved" to the user while the server silently kept the old
   * visibility.
   */
  const autoSave = useCallback(async (
    state: ShareableState,
    isPublic?: boolean,
    isUnlisted?: boolean
  ): Promise<{ ok: boolean; error?: string; status?: number; version?: number; isPublic?: boolean; isUnlisted?: boolean }> => {
    if (conflictRef.current) return { ok: false, status: 409, error: "Resolve the collaboration conflict first." };
    if (!getActiveShare()) {
      return { ok: false, error: "No active share session to update." };
    }
    const session = sessionRef.current;
    try {
      const answer = await postShare(state, () => {
        setAutoSaveStatus("saving");
        if (autoSaveResetRef.current) clearTimeout(autoSaveResetRef.current);
        return { isPublic, isUnlisted };
      }, isPublic === undefined && isUnlisted === undefined ? "edit" : "visibility");
      if (!answer) return { ok: true }; // that report is closed, or nothing changed
      const { ok, status, data } = answer;
      if (ok) {
        setAutoSaveStatus("saved");
        autoSaveResetRef.current = setTimeout(() => setAutoSaveStatus("idle"), 3000);
        return { ok: true, status, version: versionRef.current, isPublic: data.isPublic, isUnlisted: data.isUnlisted };
      }
      setAutoSaveStatus("error");
      autoSaveResetRef.current = setTimeout(() => setAutoSaveStatus("idle"), 3000);
      return { ok: false, status, error: typeof data?.error === "string" ? data.error : `Save failed (${status})` };
    } catch (e) {
      if (session !== sessionRef.current) return { ok: true };
      setAutoSaveStatus("error");
      autoSaveResetRef.current = setTimeout(() => setAutoSaveStatus("idle"), 3000);
      return { ok: false, error: e instanceof Error ? e.message : "Network error" };
    }
  }, [getActiveShare, postShare]);

  /**
   * Pre-populate lastShareResult with a known URL so a caller can open the
   * ShareModal without hitting the server. Used by read-only viewers who
   * want to share someone else's report via the existing share sheet UI.
   */
  const openShareSheetForUrl = useCallback((publicUrl: string) => {
    setLastShareResult({ updated: false, publicUrl });
  }, []);

  /** Whether this session has an active share. */
  const hasExistingShare = useCallback((): boolean => {
    return !!getActiveShare();
  }, [getActiveShare]);

  /**
   * Fork an existing share: creates a new report owned by the current user
   * that tracks its lineage back to the source via forked_from_id.
   * Returns the new account-owned report ID, or the reason it was refused.
   */
  const forkReport = useCallback(async (
    sourceId: string
  ): Promise<{ id: string } | { error: string } | null> => {
    try {
      const res = await fetch(`/api/share/${sourceId}/fork`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (!res.ok) return data?.error ? { error: data.error } : null;
      return data?.id ? { id: data.id } : null;
    } catch {
      return null;
    }
  }, []);

  /** Clear active share session so the next Share creates a fresh link. */
  const clearStoredShare = useCallback(() => {
    removeStorage(SHARE_TOKENS_KEY);
    closeReport();
  }, [closeReport]);

  /** The paste that the open report has on the server. */
  const getSavedPaste = useCallback(() => baselineRef.current?.paste, []);

  return {
    conflict, getVersion, receiveRemote, resolveConflict, getSavedPaste,
    isSharedView,
    isSharePending,
    sharedState,
    shareId,
    editKeyFromUrl,
    copyShareUrl,
    autoSave,
    shareStatus,
    urlWarning,
    decodeFailed,
    isEditingUnlocked,
    isOwner,
    session,
    sessionShareId,
    lastShareResult,
    openShareSheetForUrl,
    hasExistingShare,
    clearStoredShare,
    fetchedIsPublic,
    fetchedIsUnlisted,
    fetchedCollaborators,
    autoSaveStatus,
    forkedFrom,
    forkReport,
    redactedFields,
  };
}
