"use client";

import { useSyncExternalStore } from "react";
import { isConsentPending, onConsentPendingChange } from "@/lib/consent";

/**
 * False while the cookie notice is open. Every other prompt that appears by
 * itself waits for this, so a first visit never shows two at once.
 */
export function useConsentDecided(): boolean {
  return useSyncExternalStore(onConsentPendingChange, () => !isConsentPending(), () => false);
}
