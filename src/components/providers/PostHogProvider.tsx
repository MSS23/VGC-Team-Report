"use client";

import { useEffect, Suspense, useState, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { hasAnalyticsConsent, onConsentChange } from "@/lib/consent";
import { readStorage, writeStorage, removeStorage, STORAGE_KEYS } from "@/lib/utils/safe-storage";
import {
  claimSignUp, clearAttribution, getAttribution, rememberLanding, restoreLatestUtm,
  utmProperties, UTM_SUPER_PROPERTIES,
} from "@/lib/utm";

import type { PostHog } from "posthog-js";
import type {
  PostHogProvider as PHProviderType,
  usePostHog as usePostHogType,
} from "posthog-js/react";

let _usePostHog: () => ReturnType<typeof usePostHogType> | undefined = () => undefined;
export function usePostHog(): ReturnType<typeof usePostHogType> | undefined {
  return _usePostHog();
}

function PostHogPageView() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const posthog = usePostHog();

  useEffect(() => {
    if (pathname && posthog) {
      // Client-side navigation can land on a UTM URL too; attach it before $pageview.
      rememberLanding(searchParams.toString());
      if (hasAnalyticsConsent()) registerUtm(posthog);
      let url = window.origin + pathname;
      if (searchParams.toString()) {
        url = url + "?" + searchParams.toString();
      }
      posthog.capture("$pageview", { $current_url: url });
    }
  }, [pathname, searchParams, posthog]);

  return null;
}

function PostHogIdentify() {
  const { isLoaded, user } = useUser();
  const userId = user?.id;
  const posthog = usePostHog();
  // Re-run on a new query so a UTM landing also updates the person's utm_*.
  const query = useSearchParams().toString();
  const [consent, setConsent] = useState(hasAnalyticsConsent);
  useEffect(() => onConsentChange(setConsent), []);

  useEffect(() => {
    if (!posthog?.__loaded || !consent || !isLoaded) return;
    if (userId && INTERNAL_USER_IDS.has(userId)) {
      writeStorage(INTERNAL_FLAG_KEY, "1");
      posthog.opt_out_capturing();
      return;
    }
    if (userId) {
      const { initial, latest } = utmProperties(getAttribution(true));
      posthog.identify(userId, {
        email: user.primaryEmailAddress?.emailAddress,
        name: user.fullName ?? user.username,
        ...latest,
      }, initial);
      if (!posthog.has_opted_out_capturing() && claimSignUp(user)) {
        posthog.capture("sign_up", { ...initial, ...latest });
      }
    } else if (posthog.get_property("$user_state") === "identified") {
      // Only on a real sign-out: resetting an anonymous visitor would drop the
      // history that identify() merges when they sign up.
      posthog.reset();
      registerUtm(posthog);
    }
  }, [userId, user, isLoaded, consent, query, posthog]);

  return null;
}

const IGNORED_EXCEPTION_PATTERNS = [
  /AbortError.*[Tt]ransition/, /transition was skipped/i, /transition was aborted/i,
  /Old view transition aborted/i, /Skipped ViewTransition/i, /InvalidStateError.*[Tt]ransition/,
  /InvalidStateError.*startViewTransition/, /InvalidStateError.*Worker/, /redundant/i,
  /Failed to update a ServiceWorker/i, /ServiceWorker script.*encountered an error during installation/i,
  /An unknown error occurred when fetching the script/i, /Loading chunk \d+ failed/i,
  /Loading CSS chunk/i, /ChunkLoadError/i, /Failed to fetch dynamically imported module/i,
  /Failed to load Clerk/i, /ClerkJS: Network error/i, /failed_to_load_clerk/i,
  /ResizeObserver loop/i, /Non-Error promise rejection captured/i, /Script error\.?$/i,
];

const IGNORED_EXCEPTION_SOURCES = [
  /clerk\.pokemonvgcteamreport\.com/i, /clerk\.com\//i,
  /\/dist\/clerk\./i, /\/dist\.clerk/i, /\/dist\/ui\.browser\./i,
];

function shouldIgnoreException(message: string): boolean {
  return IGNORED_EXCEPTION_PATTERNS.some((re) => re.test(message));
}

function shouldIgnoreSource(source: string): boolean {
  return IGNORED_EXCEPTION_SOURCES.some((re) => re.test(source));
}

const INTERNAL_FLAG_KEY = STORAGE_KEYS.internalUser;

function isFlaggedInternal(): boolean {
  return readStorage(INTERNAL_FLAG_KEY) === "1";
}

function maybeSetInternalFlagFromQuery() {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  const flag = params.get("internal");
  if (flag === "1") { writeStorage(INTERNAL_FLAG_KEY, "1"); }
  else if (flag === "0") { removeStorage(INTERNAL_FLAG_KEY); }
}

const INTERNAL_USER_IDS = new Set(
  (process.env.NEXT_PUBLIC_INTERNAL_USER_IDS ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean),
);

/** Attach attribution to every event. Call only with analytics consent. */
function registerUtm(posthog: PostHog) {
  if (!posthog.__loaded) return;
  const { initial, latest } = utmProperties(getAttribution(true));
  posthog.register_once(initial);
  posthog.register(latest);
  // posthog-js keeps the page load's own utm_* per session, and those win over register().
  posthog.register_for_session(latest);
}

function forgetUtm(posthog: PostHog) {
  clearAttribution();
  if (posthog.__loaded) UTM_SUPER_PROPERTIES.forEach((key) => {
    posthog.unregister(key);
    posthog.unregister_for_session(key);
  });
}

async function initPostHog(posthog: PostHog) {
  if (typeof window === "undefined" || !process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN) return;
  if (posthog.__loaded) return;
  maybeSetInternalFlagFromQuery();
  if (isFlaggedInternal()) return;
  posthog.init(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN, {
    api_host: "/ingest",
    ui_host: "https://eu.posthog.com",
    person_profiles: "identified_only",
    capture_pageview: false,
    capture_pageleave: true,
    autocapture: true,
    capture_exceptions: true,
    // Starting in memory and upgrading later replaces the saved anonymous ID, so
    // a visitor who already consented must start on the persistent store.
    persistence: hasAnalyticsConsent() ? "localStorage+cookie" : "memory",
    disable_session_recording: true,
    before_send: (event) => {
      if (event?.event === "$exception") {
        const props = (event.properties ?? {}) as Record<string, unknown>;
        const list = (props.$exception_list as Array<Record<string, unknown>> | undefined) ?? [];
        const messageCandidates = [
          props.$exception_message, props.$exception_type,
          ...list.map((e) => e?.value), ...list.map((e) => e?.type),
        ].filter((v): v is string => typeof v === "string");
        if (messageCandidates.some(shouldIgnoreException)) return null;
        const sourceCandidates: string[] = [];
        if (typeof props.$exception_source === "string") sourceCandidates.push(props.$exception_source);
        for (const e of list) {
          if (typeof e?.stacktrace === "object" && e.stacktrace) {
            const frames = (e.stacktrace as { frames?: Array<{ filename?: string }> }).frames ?? [];
            for (const f of frames) if (typeof f.filename === "string") sourceCandidates.push(f.filename);
          }
        }
        if (sourceCandidates.some(shouldIgnoreSource)) return null;
      }
      // An inline link (`/#data=…`) carries a whole team after the #.
      for (const values of [event?.properties, event?.$set, event?.$set_once]) {
        for (const [key, value] of Object.entries(values ?? {})) {
          if (typeof value === "string" && value.includes("#data=")) values![key] = value.replace(/#data=.*/, "");
        }
      }
      if (event && event.event !== "$snapshot") restoreLatestUtm(event.properties, utmProperties(getAttribution(hasAnalyticsConsent())).latest);
      return event;
    },
    loaded: (ph) => { if (process.env.NODE_ENV === "development") ph.debug(); },
  });
}

function upgradeToFullTracking(posthog: PostHog) {
  if (!posthog.__loaded) return;
  // Recordings never hold typed text. The report itself has the class `ph-mask` (HomePageClient).
  posthog.set_config({
    persistence: "localStorage+cookie",
    session_recording: { maskAllInputs: true },
    disable_session_recording: false,
  });
  posthog.startSessionRecording();
  registerUtm(posthog);
}

let _posthogSingleton: PostHog | null = null;
let _PHProvider: typeof PHProviderType | null = null;

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    if (!process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN) return;
    // Read now, not in load(): the visitor may navigate before the SDK arrives.
    rememberLanding(window.location.search);
    let unsubConsent: (() => void) | undefined;
    const load = () => {
      Promise.all([import("posthog-js"), import("posthog-js/react")]).then(
        ([{ default: posthog }, { PostHogProvider: PHProvider, usePostHog }]) => {
          _posthogSingleton = posthog;
          _PHProvider = PHProvider;
          _usePostHog = usePostHog;
          initPostHog(posthog);
          if (hasAnalyticsConsent()) upgradeToFullTracking(posthog);
          unsubConsent = onConsentChange((accepted) => { if (accepted) upgradeToFullTracking(posthog); else { posthog.stopSessionRecording(); forgetUtm(posthog); } });
          setReady(true);
        }
      );
    };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(load, { timeout: 3000 });
    } else {
      setTimeout(load, 0);
    }
    return () => { unsubConsent?.(); };
  }, []);

  if (!process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN) return <>{children}</>;
  if (!ready || !_PHProvider || !_posthogSingleton) return <>{children}</>;

  const PHProvider = _PHProvider;
  const posthogClient = _posthogSingleton;

  return (
    <PHProvider client={posthogClient}>
      <Suspense fallback={null}>
        <PostHogPageView />
        <PostHogIdentify />
      </Suspense>
      {children}
    </PHProvider>
  );
}
