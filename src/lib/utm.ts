/**
 * UTM attribution: first touch (the campaign that first brought this browser
 * here, never overwritten) and last touch (the most recent UTM landing).
 *
 * Consent: the landing is held in module memory until analytics consent exists;
 * only then is it written to localStorage or handed to PostHog.
 */
import { readStorage, readStorageJSON, removeStorage, writeStorage, writeStorageJSON, STORAGE_KEYS } from "@/lib/utils/safe-storage";

export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
export type UtmKey = (typeof UTM_KEYS)[number];
export type Utm = Partial<Record<UtmKey, string>>;
export interface Attribution { first?: Utm; last?: Utm }
export type UtmProps = Record<string, string | null>;

const MAX_VALUE_LENGTH = 100;
const SIGN_UP_WINDOW_MS = 10 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 2 * 60 * 1000;

function cleanValue(value: unknown): string {
  if (typeof value !== "string") return "";
  return Array.from(value.replace(/\p{Cc}/gu, "").trim()).slice(0, MAX_VALUE_LENGTH).join("");
}

/** The UTM params of a full URL or a search string, or null when it has none. */
export function parseUtm(input: string): Utm | null {
  const query = input.slice(input.indexOf("?") + 1).split("#")[0];
  const utm: Utm = {};
  for (const [rawKey, rawValue] of new URLSearchParams(query)) {
    const key = UTM_KEYS.find((k) => k === rawKey.trim().toLowerCase());
    const value = cleanValue(rawValue);
    if (key && value && !utm[key]) utm[key] = value;
  }
  return Object.keys(utm).length > 0 ? utm : null;
}

/** A touch is replaced whole, so an old campaign never mixes with a new source. */
export function mergeAttribution(stored: Attribution, landing: Utm | null): Attribution {
  if (!landing) return stored;
  return { first: stored.first ?? landing, last: landing };
}

function cleanTouch(value: unknown): Utm | undefined {
  if (!value || typeof value !== "object") return undefined;
  const utm: Utm = {};
  for (const key of UTM_KEYS) {
    const cleaned = cleanValue((value as Record<string, unknown>)[key]);
    if (cleaned) utm[key] = cleaned;
  }
  return Object.keys(utm).length > 0 ? utm : undefined;
}

function readAttribution(): Attribution {
  const stored = readStorageJSON<Attribution | null>(STORAGE_KEYS.utmAttribution, null);
  return { first: cleanTouch(stored?.first), last: cleanTouch(stored?.last) };
}

/** UTM landings seen since this page loaded. Memory only. */
let pageTouches: Attribution = {};
let hasUnsavedLanding = false;
/** Fallback copy for this page when localStorage is blocked. */
let inMemory: Attribution = {};

/** Remember a landing URL's UTMs in memory only. Safe before consent. */
export function rememberLanding(search: string): void {
  const landing = parseUtm(search);
  if (!landing) return;
  pageTouches = mergeAttribution(pageTouches, landing);
  hasUnsavedLanding = true;
}

/** Current attribution, saving any pending landing first. Empty without consent. */
export function getAttribution(consent: boolean): Attribution {
  if (!consent) return {};
  const stored = readAttribution();
  const current = stored.first ? stored : inMemory;
  if (!hasUnsavedLanding) return current;
  inMemory = { first: current.first ?? pageTouches.first, last: pageTouches.last };
  hasUnsavedLanding = false;
  writeStorageJSON(STORAGE_KEYS.utmAttribution, inMemory);
  return inMemory;
}

/** Consent refused or withdrawn: delete what was stored, keep this page's landings in memory. */
export function clearAttribution(): void {
  hasUnsavedLanding = !!pageTouches.last;
  inMemory = {};
  removeStorage(STORAGE_KEYS.utmAttribution);
  removeStorage(STORAGE_KEYS.signUpTracked);
}

// Missing params are sent as null so a new touch clears the previous one's values.
function toProps(prefix: string, utm: Utm | undefined): UtmProps {
  if (!utm) return {};
  return Object.fromEntries(UTM_KEYS.map((key) => [`${prefix}${key}`, utm[key] ?? null]));
}

/** PostHog property maps: `initial_utm_*` (set once) and `utm_*` (latest). */
export function utmProperties({ first, last }: Attribution): { initial: UtmProps; latest: UtmProps } {
  return { initial: toProps("initial_", first), latest: toProps("", last) };
}

/** Every super property registered from attribution, for unregistering. */
export const UTM_SUPER_PROPERTIES = UTM_KEYS.flatMap((key) => [key, `initial_${key}`]);

/**
 * On a landing with any ad click ID (fbclid, gclid…) but no UTMs, posthog-js
 * nulls all utm_* for the session, hiding the last touch. Put it back.
 */
export function restoreLatestUtm(properties: Record<string, unknown>, latest: UtmProps): void {
  if (UTM_KEYS.every((key) => properties[key] == null)) Object.assign(properties, latest);
}

/** True when the account is new enough to be this visit's sign-up and is not tracked yet. */
export function isUntrackedSignUp(
  user: { id: string; createdAt: Date | null },
  trackedUserId: string | null,
  now: number,
): boolean {
  if (!user.createdAt || trackedUserId === user.id) return false;
  const age = now - user.createdAt.getTime();
  // A client clock slightly behind Clerk's makes the age negative.
  return age >= -MAX_CLOCK_SKEW_MS && age < SIGN_UP_WINDOW_MS;
}

const trackedThisPage = new Set<string>();

/** Returns true once per new user, marking them tracked. Call only with consent. */
export function claimSignUp(user: { id: string; createdAt: Date | null }, now = Date.now()): boolean {
  if (trackedThisPage.has(user.id)) return false;
  if (!isUntrackedSignUp(user, readStorage(STORAGE_KEYS.signUpTracked), now)) return false;
  trackedThisPage.add(user.id);
  writeStorage(STORAGE_KEYS.signUpTracked, user.id);
  return true;
}
