"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import type { ShareableState } from "@/lib/sharing/url-codec";
import { parseFetchedShareState } from "@/hooks/useShareUrl";

export type SyncStatus = "idle" | "connecting" | "syncing" | "synced" | "conflict" | "disconnected";

interface UseCollaborativeSyncOptions {
  /** The share ID being edited */
  shareId: string | null;
  /** Whether collaborative sync is enabled (must be in an editable shared view) */
  enabled: boolean;
  /** Called when a newer version is available from the server */
  onRemoteUpdate: (state: ShareableState, version: number) => void;
  getVersion?: () => number;
}

/**
 * Real-time collaborative sync via Server-Sent Events.
 *
 * Connects to /api/sync/{shareId} SSE stream for instant updates when
 * another collaborator saves changes. Reconnects with exponential backoff.
 */
export function useCollaborativeSync({
  shareId,
  enabled,
  onRemoteUpdate,
  getVersion,
}: UseCollaborativeSyncOptions) {
  const [collaborators, setCollaborators] = useState(0);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  const [lastRemoteUpdate, setLastRemoteUpdate] = useState<number | null>(null);
  const versionRef = useRef<number>(0);
  const savesInFlight = useRef(0);
  const pendingRemote = useRef<{ version: number; state: ShareableState } | null>(null);
  const onRemoteUpdateRef = useRef(onRemoteUpdate);
  onRemoteUpdateRef.current = onRemoteUpdate;
  const getVersionRef = useRef(getVersion);
  getVersionRef.current = getVersion;
  const applyRemote = useCallback((event: { version: number; state: ShareableState }) => {
    if (event.version <= versionRef.current) return;
    versionRef.current = event.version;
    setLastRemoteUpdate(Date.now());
    onRemoteUpdateRef.current(event.state, event.version);
    setSyncStatus("synced");
  }, []);
  const markSaving = useCallback(() => { savesInFlight.current++; }, []);
  const updateVersion = useCallback((version?: number) => {
    savesInFlight.current = Math.max(0, savesInFlight.current - 1);
    if (typeof version === "number") versionRef.current = Math.max(versionRef.current, version);
    if (!savesInFlight.current && pendingRemote.current) {
      const pending = pendingRemote.current; pendingRemote.current = null;
      applyRemote(pending);
    }
  }, [applyRemote]);

  /** Generate a stable session ID for presence tracking */
  const sessionIdRef = useRef<string>("");
  if (!sessionIdRef.current) {
    sessionIdRef.current = Math.random().toString(36).slice(2, 10);
  }

  useEffect(() => {
    if (!enabled || !shareId) {
      setSyncStatus("idle");
      setCollaborators(0);
      return;
    }

    versionRef.current = getVersionRef.current?.() ?? 0;
    pendingRemote.current = null; savesInFlight.current = 0;
    let eventSource: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryCount = 0;
    let disposed = false;

    function connect() {
      if (disposed) return;

      const params = new URLSearchParams({
        session: sessionIdRef.current,
        ...(versionRef.current > 0 ? { since: String(versionRef.current) } : {}),
      });

      const url = `/api/sync/${shareId}?${params}`;
      setSyncStatus("connecting");

      const es = new EventSource(url);
      eventSource = es;

      es.addEventListener("version", (e) => {
        // `JSON.parse` is typed `any` by the TS lib, so destructuring straight
        // into `{ version: number; state: ShareableState }` type-checks with no
        // diagnostic and no cast — the unsound boundary was invisible to tsc.
        // Keep the parse result at `unknown` and validate both halves before
        // anything typed sees them.
        let raw: unknown;
        try {
          raw = JSON.parse(e.data);
        } catch {
          return; // Malformed JSON — ignore this frame, keep the stream open
        }
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
        const { version, state } = raw as { version?: unknown; state?: unknown };
        if (typeof version !== "number" || !Number.isFinite(version)) return;
        if (version <= versionRef.current) return; // already known — nothing new

        // Validate against the same zod schema the `/api/share/{id}` fetch path
        // uses (`parseFetchedShareState`), so a shape that is rejected as
        // corrupt on page load cannot be injected into a live editor instead.
        // It is async only because the schemas are lazily imported to keep zod
        // out of the eager homepage bundle (VGC-256). Every guard below is
        // re-checked after the await and every one is monotonic in `version`,
        // so a late-resolving older frame is dropped rather than applied.
        parseFetchedShareState(state)
          .then((validated) => {
            if (disposed) return;
            if (!validated) {
              // Invalid frame: log and drop it. Feeding it to onRemoteUpdate
              // would put garbage in the editor, and throwing in an SSE
              // listener would tear down the stream. `versionRef` is left
              // alone so a later good frame at this version still applies.
              console.warn("[sync] ignoring version event with invalid state payload", { version });
              return;
            }
            if (version <= versionRef.current) return;

            // Queue while saving. Once the POST returns its exact version, discard
            // only that version's echo; another editor's newer save must survive.
            if (savesInFlight.current) {
              if (!pendingRemote.current || version > pendingRemote.current.version) pendingRemote.current = { version, state: validated };
              return;
            }
            applyRemote({ version, state: validated });
          })
          .catch(() => {
            // Validation itself failed (e.g. the schema chunk could not load).
            // Ignore the frame; never reject out of an SSE listener.
          });
      });

      es.addEventListener("presence", (e) => {
        try {
          const { collaborators: count } = JSON.parse(e.data);
          setCollaborators(count);
        } catch {
          // Ignore
        }
      });

      es.addEventListener("ping", () => {
        retryCount = 0;
      });

      // The server ends every stream with an `end` event before closing it.
      // Close first so the browser's own auto-reconnect (and our onerror
      // backoff) never fires for a deliberate close.
      es.addEventListener("end", (e) => {
        let reason: unknown;
        try { reason = JSON.parse(e.data)?.reason; } catch { /* treat as expired */ }
        es.close();
        eventSource = null;
        if (disposed) return;
        if (reason === "unavailable") {
          // Terminal: the share was deleted or our access was revoked.
          // Reconnecting would only 403 again, so stop for good.
          setSyncStatus("disconnected");
          return;
        }
        // Budget expiry or a slow poll: resume from the version we know. Jitter
        // keeps several tabs from reconnecting in step into the per-IP limit.
        retryCount = 0;
        retryTimer = setTimeout(connect, 1000 + Math.random() * 2000);
      });

      es.onopen = () => {
        setSyncStatus("idle");
        retryCount = 0;
      };

      es.onerror = () => {
        es.close();
        eventSource = null;
        if (disposed) return;
        setSyncStatus("disconnected");

        const delay = Math.min(1000 * Math.pow(2, retryCount), 30_000);
        retryCount++;
        retryTimer = setTimeout(connect, delay);
      };
    }

    connect();

    return () => {
      disposed = true;
      pendingRemote.current = null; // a late save must not apply it to another report or account
      eventSource?.close();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [enabled, shareId, applyRemote]);

  return { collaborators, syncStatus, lastRemoteUpdate, markSaving, updateVersion };
}
