// @vitest-environment jsdom
/**
 * Runs PostHogProvider against the real posthog-js, so SDK behaviour the
 * attribution depends on (persistence, reset, campaign params) is covered.
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PostHog, type CaptureResult } from "posthog-js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type ClerkUser = { id: string; createdAt: Date; fullName: string | null; username: string | null };
const clerk = vi.hoisted(() => ({ state: { isLoaded: false, user: null } as { isLoaded: boolean; user: unknown } }));
vi.mock("@clerk/nextjs", () => ({ useUser: () => clerk.state }));
vi.mock("next/navigation", () => ({
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

let events: CaptureResult[] = [];
// Unmounted SDK instances can still save late, so each test gets its own storage key.
let token = "";
let testCount = 0;
let root: Root | null = null;
let render: () => void = () => {};
let notifyConsentChange: (accepted: boolean) => void = () => {};

function setConsentCookie(accepted: boolean) {
  document.cookie = `cc_cookie=${encodeURIComponent(JSON.stringify({ categories: accepted ? ["analytics"] : [] }))}; path=/`;
}

const wait = (ms = 20) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

/** A full page load: new module graph and SDK instance, same cookies and storage. */
async function visit(url: string): Promise<PostHog> {
  act(() => root?.unmount());
  window.history.replaceState(null, "", url);
  vi.resetModules();
  // resetModules() does not reload node_modules, so hand the provider a new SDK.
  const posthog = new PostHog();
  vi.doMock("posthog-js", () => ({ default: posthog, PostHog }));
  const init = posthog.init.bind(posthog);
  vi.spyOn(posthog, "init").mockImplementation((apiToken, config, name) => {
    const client = init(apiToken, {
      ...config, autocapture: false, capture_pageleave: false, capture_exceptions: false,
      advanced_disable_flags: true, disable_external_dependency_loading: true, opt_out_useragent_filter: true,
      loaded: () => {},
    }, name as never);
    posthog.on("eventCaptured", (event: CaptureResult) => events.push(event));
    return client;
  });
  vi.spyOn(posthog, "startSessionRecording").mockImplementation(() => {});
  ({ notifyConsentChange } = await import("@/lib/consent"));
  const { PostHogProvider } = await import("@/components/providers/PostHogProvider");
  root = createRoot(document.createElement("div"));
  render = () => act(() => root!.render(createElement(PostHogProvider, null, "page")));
  const seen = events.length;
  render();
  // The first SDK import is slow on a cold cache, so wait for its $pageview.
  for (let i = 0; i < 200 && events.length === seen; i++) await wait();
  return posthog;
}

async function setUser(user: ClerkUser | null) {
  clerk.state = { isLoaded: true, user };
  render();
  await wait();
}

/** App Router client-side navigation: same page, new URL. */
async function navigate(url: string) {
  window.history.pushState(null, "", url);
  render();
  await wait();
}

const named = (name: string) => events.filter((e) => e.event === name);
const newUser = (id = "user_1"): ClerkUser => ({ id, createdAt: new Date(), fullName: null, username: "ash" });

beforeEach(() => {
  token = `phc_test${++testCount}`;
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", token);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
  events = [];
  clerk.state = { isLoaded: false, user: null };
  localStorage.clear();
  sessionStorage.clear();
  document.cookie.split("; ").forEach((c) => { document.cookie = `${c.split("=")[0]}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`; });
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("carries UTMs from the first pageview through an auth redirect to one sign_up", async () => {
  setConsentCookie(true);
  const before = await visit("/explore?utm_source=tt1&utm_campaign=launch");
  await setUser(null);
  const anonymousId = before.get_distinct_id();
  expect(named("$pageview")[0].properties).toMatchObject({ utm_source: "tt1", initial_utm_source: "tt1" });

  clerk.state = { isLoaded: false, user: null };
  await visit("/"); // the OAuth round trip dropped the query string
  await setUser(newUser());
  await setUser(newUser()); // Clerk hands out a new user object on refresh

  const identify = named("$identify");
  expect(identify).toHaveLength(1);
  expect(identify[0].properties).toMatchObject({ distinct_id: "user_1", $anon_distinct_id: anonymousId });
  expect(identify[0].$set).toMatchObject({ utm_source: "tt1", name: "ash" });
  expect(identify[0].$set_once).toMatchObject({ initial_utm_source: "tt1", initial_utm_campaign: "launch" });
  expect(named("sign_up")).toHaveLength(1);
  expect(named("sign_up")[0].properties).toMatchObject({
    distinct_id: "user_1", utm_source: "tt1", utm_campaign: "launch", initial_utm_source: "tt1",
  });
  expect(events.indexOf(identify[0])).toBeLessThan(events.indexOf(named("sign_up")[0]));
});

it("masks typed text in session recordings from the moment they can start", async () => {
  setConsentCookie(true);
  const posthog = await visit("/");
  expect(posthog.startSessionRecording).toHaveBeenCalled();
  expect(posthog.config).toMatchObject({ disable_session_recording: false, session_recording: { maskAllInputs: true } });
});

it("keeps UTMs out of storage until consent, then attaches them", async () => {
  const posthog = await visit("/?utm_source=tt1");
  await setUser(newUser());
  expect(localStorage.getItem("vgc-utm-attribution")).toBeNull();
  expect(localStorage.getItem(`ph_${token}_posthog`)).toBeNull();
  expect(posthog.get_property("initial_utm_source")).toBeUndefined();
  expect(named("sign_up")).toHaveLength(0);

  setConsentCookie(true);
  act(() => notifyConsentChange(true));
  await wait();
  expect(named("sign_up")[0].properties).toMatchObject({ initial_utm_source: "tt1", utm_source: "tt1" });

  setConsentCookie(false);
  act(() => notifyConsentChange(false));
  expect(localStorage.getItem("vgc-utm-attribution")).toBeNull();
  expect(posthog.get_property("initial_utm_source")).toBeUndefined();
});

it("keeps the last touch when a later landing has only a click ID", async () => {
  setConsentCookie(true);
  await visit("/?utm_source=tt1");
  await visit("/?fbclid=abc");
  expect(named("$pageview").at(-1)!.properties).toMatchObject({ fbclid: "abc", utm_source: "tt1" });
});

it("re-attaches UTMs after sign-out and does not count an old account as a sign-up", async () => {
  setConsentCookie(true);
  const posthog = await visit("/?utm_source=ig1");
  await setUser({ ...newUser(), createdAt: new Date("2026-01-01") });
  await setUser(null);
  expect(posthog.get_distinct_id()).not.toBe("user_1");
  expect(posthog.get_property("utm_source")).toBe("ig1");
  expect(named("sign_up")).toHaveLength(0);
});

it("captures a UTM URL reached by client-side navigation before its pageview", async () => {
  setConsentCookie(true);
  const posthog = await visit("/?utm_source=tt1&utm_campaign=launch");
  await setUser({ ...newUser(), createdAt: new Date("2026-01-01") });
  await navigate("/explore?utm_source=ig1");

  const pageview = named("$pageview").at(-1)!;
  expect(pageview.properties).toMatchObject({ utm_source: "ig1", utm_campaign: null, initial_utm_source: "tt1" });
  expect(named("$set").at(-1)!.properties.$set).toMatchObject({ utm_source: "ig1" });
  expect(JSON.parse(localStorage.getItem("vgc-utm-attribution")!)).toEqual({
    first: { utm_source: "tt1", utm_campaign: "launch" }, last: { utm_source: "ig1" },
  });

  await navigate("/champions");
  expect(named("$pageview").at(-1)!.properties).toMatchObject({ utm_source: "ig1", initial_utm_source: "tt1" });
  expect(posthog.get_property("utm_source")).toBe("ig1");
});

it("keeps a client-side UTM landing out of storage until consent", async () => {
  await visit("/");
  await navigate("/explore?utm_source=ig1");
  expect(localStorage.getItem("vgc-utm-attribution")).toBeNull();
  setConsentCookie(true);
  act(() => notifyConsentChange(true));
  expect(localStorage.getItem("vgc-utm-attribution")).toContain("ig1");
});
