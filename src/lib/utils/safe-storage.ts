/**
 * SSR-safe localStorage access that swallows the same failures the inline
 * call sites swallow today: no `window` (server render), storage blocked
 * (private browsing, disabled site data — access throws SecurityError),
 * quota exceeded on write, and unparseable JSON on read.
 *
 * Writes return whether they succeeded, for the few call sites that branch
 * on a failed write.
 */

/**
 * Every fixed localStorage key the app uses, copied verbatim from the code.
 * Never rename a value: users' saved data lives under these exact strings.
 */
export const STORAGE_KEYS = {
  darkMode: "vgc-dark-mode",
  genTheme: "vgc-gen-theme",
  reportLang: "vgc-report-lang",
  sessionId: "vgc-session-id",
  teamPaste: "vgc-team-paste-v2",
  teamPasteSource: "vgc-team-paste-source-v2",
  teamPastePublished: "vgc-team-paste-published-v2",
  teamPasteSavedAt: "vgc-team-paste-saved-at-v2",
  // JSON of `StoredDraft` in useAutoDraft. Before 2026-12-29 it was the plain id.
  draftId: "vgc-draft-id",
  /** The account that the team in this browser belongs to (useLocalTeamOwner). */
  teamOwner: "vgc-team-owner",
  shareTokens: "vgc-share-tokens",
  displayName: "vgc-display-name",
  internalUser: "vgc-internal-user",
  pushOwner: "vgc-push-owner",
  notificationPreferencesLegacy: "vgc-notification-preferences",
  hideStatColorNote: "vgc.display.hideStatColorNote",
  installDismissed: "vgc-install-dismissed",
  swipeHintSeen: "vgc-swipe-hint-seen",
  walkthroughSeen: "vgc-walkthrough-seen",
  visited: "vgc-visited",
  pasteHintSeen: "vgc-paste-hint-seen",
  championsBannerDismissed: "vgc-champions-banner-dismissed",
  // Written only after analytics consent (see lib/utm.ts).
  utmAttribution: "vgc-utm-attribution",
  signUpTracked: "vgc-sign-up-tracked",
} as const;

/**
 * The per-tab sessionStorage keys, copied verbatim from the code. Same rule as
 * above: never rename a value.
 */
export const SESSION_STORAGE_KEYS = {
  spotlight: "vgc-spotlight",
  chunkReload: "chunk-reload",
} as const;

/** Builders for the per-team and per-share keys, matching the inline templates exactly. */
const teamSuffix = (speciesKeys: string[]) => [...speciesKeys].sort().join(",");
export const STORAGE_KEY_BUILDERS = {
  calcs: (speciesKeys: string[]) => `vgc-calcs-v2-${teamSuffix(speciesKeys)}`,
  meta: (speciesKeys: string[]) => `vgc-meta-v2-${teamSuffix(speciesKeys)}`,
  notes: (speciesKeys: string[]) => `vgc-notes-v2-${teamSuffix(speciesKeys)}`,
  matchupPlans: (speciesKeys: string[]) => `vgc-matchup-plans-v2-${teamSuffix(speciesKeys)}`,
  hiddenSlides: (speciesKeys: string[]) => `vgc-hidden-slides-v2-${teamSuffix(speciesKeys)}`,
  shareCtaDismissed: (shareId: string) => `vgc-share-cta-dismissed:${shareId}`,
} as const;

/**
 * Whether localStorage can be reached at all. Only for the rare call site that
 * must tell "nothing stored yet" apart from "storage is blocked" — everything
 * else should use the helpers below, which treat both as a miss.
 */
export function isStorageAvailable(): boolean {
  if (typeof window === "undefined") return false;
  try {
    localStorage.getItem(STORAGE_KEYS.darkMode);
    return true;
  } catch {
    return false;
  }
}

/** Stored string, or null when absent, on the server, or when storage throws. */
export function readStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeStorage(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** Remove every team in this browser: the paste with its markers, the draft id, and the notes, calcs, details, plans and hidden slides of each team. */
export function removeStoredTeams(): void {
  const { teamPaste, teamPasteSource, teamPastePublished, teamPasteSavedAt, draftId } = STORAGE_KEYS;
  const { calcs, meta, notes, matchupPlans, hiddenSlides } = STORAGE_KEY_BUILDERS;
  const prefixes = [calcs, meta, notes, matchupPlans, hiddenSlides].map((key) => key([]));
  let stored: string[] = [];
  try {
    stored = Object.keys(localStorage);
  } catch { /* storage is blocked: nothing is stored */ }
  [teamPaste, teamPasteSource, teamPastePublished, teamPasteSavedAt, draftId, ...stored.filter((key) => prefixes.some((prefix) => key.startsWith(prefix)))]
    .forEach(removeStorage);
}

/**
 * The same three operations against sessionStorage (per-tab, cleared when the
 * tab closes), which throws under the same blocked-site-data conditions.
 */
export function readSessionStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSessionStorage(key: string, value: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    sessionStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeSessionStorage(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/**
 * Parsed JSON, or `fallback` when the value is missing, empty, unparseable or
 * unreadable — the `stored ? JSON.parse(stored) : fallback` + catch pattern.
 *
 * A stored literal `"null"` counts as absent and yields `fallback` too.
 * Without that guard the parsed `null` was returned as a `T`, so the type lied
 * and every caller that reads a field straight off the result crashed during
 * render (`useTeamMeta` reading `meta.roles`).
 *
 * The result is not validated beyond nullishness; callers that migrate or
 * check shape still must.
 */
export function readStorageJSON<T>(key: string, fallback: T): T {
  const stored = readStorage(key);
  if (!stored) return fallback;
  try {
    const parsed = JSON.parse(stored) as T | null;
    // `??`, not `||`: a stored 0, "" or false is a real value — only nullish is absent.
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

/** JSON.stringify then write; false on failure (including a value that cannot be stringified). */
export function writeStorageJSON(key: string, value: unknown): boolean {
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return false;
  }
  return writeStorage(key, serialized);
}

/** `readStorageJSON` / `writeStorageJSON` against sessionStorage. */
export function readSessionStorageJSON<T>(key: string, fallback: T): T {
  const stored = readSessionStorage(key);
  if (!stored) return fallback;
  try {
    return JSON.parse(stored) as T;
  } catch {
    return fallback;
  }
}

export function writeSessionStorageJSON(key: string, value: unknown): boolean {
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return false;
  }
  return writeSessionStorage(key, serialized);
}
