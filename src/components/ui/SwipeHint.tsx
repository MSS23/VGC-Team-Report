"use client";

import { useState, useEffect, type ReactNode } from "react";
import { useConsentDecided } from "@/hooks/useConsentDecided";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";
import { readStorage, writeStorage, STORAGE_KEYS } from "@/lib/utils/safe-storage";

/**
 * One-time gesture hint shown on mobile when first viewing a report.
 * It takes the place of `children`, the caption of the bottom slide bar, for 4
 * seconds: anything that floats over the report covers stats at some scroll
 * position. Remembers via localStorage.
 */
export function SwipeHint({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  const consentDecided = useConsentDecided();

  useEffect(() => {
    if (!consentDecided) return; // one prompt at a time: the cookie notice goes first
    // Only show on touch devices
    if (typeof window === "undefined" || !("ontouchstart" in window)) return;
    if (readStorage(STORAGE_KEYS.swipeHintSeen)) return;

    // Small delay so it doesn't flash during page load
    const showTimer = setTimeout(() => setVisible(true), 1200);

    return () => clearTimeout(showTimer);
  }, [consentDecided]);

  useEffect(() => {
    if (!visible) return;
    const hideTimer = setTimeout(() => {
      setVisible(false);
      writeStorage(STORAGE_KEYS.swipeHintSeen, "1");
    }, 4000);
    return () => clearTimeout(hideTimer);
  }, [visible]);

  if (!visible) return children;

  return (
    <span role="status" className="flex max-w-full items-center justify-center gap-1.5 text-[11px] leading-[10px] font-bold text-text-primary animate-fade-in">
      <ChevronLeftIcon width="10" height="10" strokeWidth="3" className="shrink-0 text-accent animate-[swipe-arrow_1.5s_ease-in-out_infinite]" />
      <span className="truncate">Swipe or double-tap to advance</span>
      <ChevronRightIcon width="10" height="10" strokeWidth="3" className="shrink-0 text-accent animate-[swipe-arrow_1.5s_ease-in-out_infinite_reverse]" />
    </span>
  );
}
