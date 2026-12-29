/**
 * Cookie consent utilities.
 * Cookie name: "cc_cookie" (written by vanilla-cookieconsent)
 * Analytics consent category name: "analytics"
 */

const COOKIE_NAME = "cc_cookie";
const ANALYTICS_CATEGORY = "analytics";

/**
 * Read the current cc_cookie value from document.cookie.
 * Returns true if the analytics category is in the accepted list.
 * Safe to call server-side (returns false if window is undefined).
 */
export function hasAnalyticsConsent(): boolean {
  if (typeof document === "undefined") return false;
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(COOKIE_NAME + "="));
  if (!match) return false;
  try {
    const value = JSON.parse(decodeURIComponent(match.split("=").slice(1).join("=")));
    return Array.isArray(value?.categories) && value.categories.includes(ANALYTICS_CATEGORY);
  } catch {
    return false;
  }
}

/** On <html> while the cookie notice waits for an answer. Set before first paint in layout.tsx. */
export const CONSENT_PENDING_ATTR = "data-consent-pending";

export function isConsentPending(): boolean {
  return document.documentElement.hasAttribute(CONSENT_PENDING_ATTR);
}

/** Calls `fn` whenever the cookie notice opens or closes. Returns an unsubscribe function. */
export function onConsentPendingChange(fn: () => void): () => void {
  const observer = new MutationObserver(fn);
  observer.observe(document.documentElement, { attributeFilter: [CONSENT_PENDING_ATTR] });
  return () => observer.disconnect();
}

type ConsentListener = (accepted: boolean) => void;
const listeners = new Set<ConsentListener>();

/**
 * Subscribe to consent changes fired by CookieBanner.
 * Returns an unsubscribe function.
 */
export function onConsentChange(fn: ConsentListener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Called by CookieBanner when consent is accepted or rejected. */
export function notifyConsentChange(accepted: boolean): void {
  listeners.forEach((fn) => fn(accepted));
}
