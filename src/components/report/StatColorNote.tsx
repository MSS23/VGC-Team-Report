"use client";

import { useCallback, useSyncExternalStore } from "react";
import { readStorage, writeStorage, STORAGE_KEYS } from "@/lib/utils/safe-storage";

/**
 * "Bar color = stat type, not quality" caption under stat bars, with a
 * dismiss button. Dismissal is a per-browser display preference persisted
 * in localStorage; a custom event keeps every rendered instance (each
 * PokemonCard + the detail slide) in sync within the tab.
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
      className="mt-1.5 flex items-center text-xs font-semibold uppercase tracking-wide text-text-tertiary"
    >
      Bar color = stat type, not quality
      <button
        type="button"
        onClick={dismiss}
        aria-label="Hide this note permanently"
        title="Hide this note"
        className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] -my-4 -ml-2 text-text-tertiary hover:text-text-primary transition-colors duration-150 cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </p>
  );
}
