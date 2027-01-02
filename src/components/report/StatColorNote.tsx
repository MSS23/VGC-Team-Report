"use client";

import { useCallback, useSyncExternalStore } from "react";
import { readStorage, writeStorage, STORAGE_KEYS } from "@/lib/utils/safe-storage";

/**
 * "Bar color shows the stat, not its quality" caption, once per report (next
 * to the EV/SP switch), with a dismiss button. Dismissal is a per-browser
 * display preference persisted in localStorage.
 */

const EVENT = "vgc:stat-color-note-dismissed";

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}

function getSnapshot(): boolean {
  return readStorage(STORAGE_KEYS.hideStatColorNote) === "1";
}

export function StatColorNote() {
  const dismissed = useSyncExternalStore(subscribe, getSnapshot, () => false);

  const dismiss = useCallback(() => {
    // A failed write (private browsing / quota exceeded) hides it for this tab only.
    writeStorage(STORAGE_KEYS.hideStatColorNote, "1");
    window.dispatchEvent(new Event(EVENT));
  }, []);

  if (dismissed) return null;

  return (
    <p
      role="note"
      className="flex min-w-0 flex-1 items-center text-sm text-text-secondary"
    >
      Bar color shows the stat, not its quality
      <button
        type="button"
        onClick={dismiss}
        aria-label="Hide this note permanently"
        title="Hide this note"
        className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] text-text-secondary hover:text-text-primary transition-colors duration-150 cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </p>
  );
}
