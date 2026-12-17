import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/linear", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/linear")>()),
  linearFetch: vi.fn(),
}));
// In-memory stand-in for Upstash SET NX / DEL so dedupe behaves like the real thing.
const redisStore = new Set<string>();
vi.mock("@/lib/cache", () => ({
  cacheSetIfAbsentResult: vi.fn(async (key: string) => {
    if (redisStore.has(key)) return "exists";
    redisStore.add(key);
    return "acquired";
  }),
  cacheDel: vi.fn(async (key: string) => {
    redisStore.delete(key);
  }),
}));
vi.mock("@/lib/discord-webhook", () => ({
  resolveDiscordWebhook: vi.fn(() => null),
  postDiscordWebhook: vi.fn(async () => true),
}));

import { LINEAR_LABEL_IDS, linearFetch } from "@/lib/linear";
import { postDiscordWebhook, resolveDiscordWebhook } from "@/lib/discord-webhook";
import { cacheDel, cacheSetIfAbsentResult } from "@/lib/cache";
import { GET, POST } from "../route";

const TOKEN = "posthog-shared-token-for-tests";

function req(body: unknown, token: string | null = TOKEN) {
  const headers: Record<string, string> = {};
  if (token !== null) headers["x-posthog-token"] = token;
  return new Request("https://x.test/api/webhooks/posthog", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

// The route dedups in module memory for an hour, so every delivery needs its own fingerprint.
let n = 0;
const exception = () => ({
  event: "$exception",
  timestamp: "2026-11-01T00:00:00.000Z",
  person: { distinct_id: "d1", properties: { email: "t@example.test" } },
  properties: { $exception_message: `boom ${++n}`, $current_url: "https://site.test/x" },
});

const fetchMock = vi.fn();

beforeEach(() => {
  vi.mocked(linearFetch).mockReset();
  vi.mocked(resolveDiscordWebhook).mockReset().mockReturnValue(null);
  vi.mocked(postDiscordWebhook).mockClear();
  vi.mocked(cacheSetIfAbsentResult).mockClear();
  vi.mocked(cacheDel).mockClear();
  redisStore.clear();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("POSTHOG_WEBHOOK_SECRET", TOKEN);
  vi.stubEnv("LINEAR_API_KEY", "linear-key-for-tests");
  vi.stubEnv("LINEAR_TEAM_ID", "team_test");
  vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "");
  vi.stubEnv("POSTHOG_PROJECT_ID", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/webhooks/posthog — shared token", () => {
  it("returns 401 when POSTHOG_WEBHOOK_SECRET is unset, even if a token is sent", async () => {
    vi.stubEnv("POSTHOG_WEBHOOK_SECRET", undefined);
    const res = await POST(req(exception()));
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: "Unauthorized" });
    expect(linearFetch).not.toHaveBeenCalled();
  });

  it("returns 401 when POSTHOG_WEBHOOK_SECRET is empty and the token header is empty", async () => {
    vi.stubEnv("POSTHOG_WEBHOOK_SECRET", "");
    const res = await POST(req(exception(), ""));
    expect(res.status).toBe(401);
  });

  it("returns 401 when the token header is missing", async () => {
    const res = await POST(req(exception(), null));
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: "Unauthorized" });
  });

  it("returns 401 for a wrong token of the same length and of a different length", async () => {
    for (const bad of [TOKEN.replace(/.$/, "X"), "short"]) {
      const res = await POST(req(exception(), bad));
      expect(res.status).toBe(401);
    }
    expect(linearFetch).not.toHaveBeenCalled();
  });

  it("GET is 405 with an Allow: POST header", async () => {
    const res = GET();
    expect(res.status).toBe(405);
    expect(res.headers.get("Allow")).toBe("POST");
  });
});

describe("POST /api/webhooks/posthog — accepted deliveries", () => {
  it("creates one Linear issue for an exception and notifies Discord when a webhook resolves", async () => {
    vi.mocked(resolveDiscordWebhook).mockReturnValue("https://discord.test/hook");
    vi.mocked(linearFetch).mockResolvedValue(new Response(JSON.stringify({
      data: { issueCreate: { success: true, issue: { identifier: "VGC-1", url: "https://linear.test/VGC-1" } } },
    })));
    const payload = exception();

    const res = await POST(req(payload));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, issue: { identifier: "VGC-1", url: "https://linear.test/VGC-1" } });
    expect(linearFetch).toHaveBeenCalledTimes(1);
    const [query, vars, timeout] = vi.mocked(linearFetch).mock.calls[0];
    expect(query).toContain("issueCreate");
    expect(vars).toMatchObject({
      title: `[PostHog] Error: ${payload.properties.$exception_message}`,
      teamId: "team_test",
      priority: 2,
      labelIds: [LINEAR_LABEL_IDS.bug, LINEAR_LABEL_IDS.webApp, LINEAR_LABEL_IDS.analytics],
    });
    expect(timeout).toBe(5000);
    expect(resolveDiscordWebhook).toHaveBeenCalledWith("DISCORD_BUILDS_WEBHOOK");
    expect(postDiscordWebhook).toHaveBeenCalledTimes(1);
    // No session id and no PostHog personal key: no timeline fetch goes out.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("skips a repeat of the same error inside the dedup window without calling Linear again", async () => {
    vi.mocked(linearFetch).mockResolvedValue(new Response(JSON.stringify({
      data: { issueCreate: { success: true, issue: { identifier: "VGC-2", url: "u" } } },
    })));
    const payload = exception();
    await POST(req(payload));
    const res = await POST(req(payload));
    await expect(res.json()).resolves.toEqual({ ok: true, skipped: true, reason: "duplicate within dedup window" });
    expect(linearFetch).toHaveBeenCalledTimes(1);
  });

  it("returns 200 { ok: false } when Linear is not configured", async () => {
    vi.stubEnv("LINEAR_API_KEY", "");
    const res = await POST(req(exception()));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: false, error: "Linear not configured" });
    expect(linearFetch).not.toHaveBeenCalled();
  });

  it("returns 200 { ok: false, error: internal } for an authorised but malformed JSON body", async () => {
    const res = await POST(req("{not json"));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: false, error: "internal" });
  });
});

describe("POST /api/webhooks/posthog — non-string payload fields (TypeError: e.replace is not a function)", () => {
  const okLinear = () =>
    vi.mocked(linearFetch).mockResolvedValue(new Response(JSON.stringify({
      data: { issueCreate: { success: true, issue: { identifier: "VGC-9", url: "https://linear.test/VGC-9" } } },
    })));

  it("unwraps a Hog-destination payload where `event` is the whole event object", async () => {
    okLinear();
    const res = await POST(req({
      event: {
        event: "$exception",
        distinct_id: "d-obj",
        timestamp: "2026-11-30T09:26:00.000Z",
        properties: { $exception_message: `object event ${++n}`, $current_url: "https://site.test/y" },
      },
      person: { properties: { email: "o@example.test" } },
    }));

    await expect(res.json()).resolves.toMatchObject({ ok: true, issue: { identifier: "VGC-9" } });
    const vars = vi.mocked(linearFetch).mock.calls[0][1] as { title: string; description: string; priority: number };
    expect(vars.title).toBe(`[PostHog] Error: object event ${n}`);
    expect(vars.priority).toBe(2);
    expect(vars.description).toContain("`d-obj`");
    expect(console.error).not.toHaveBeenCalled();
  });

  it("creates a ticket when event, message, URL, browser and timestamp are numbers, objects, arrays or null", async () => {
    okLinear();
    vi.mocked(resolveDiscordWebhook).mockReturnValue("https://discord.test/hook");
    // Credentials set, so only the non-string guard keeps the timeline fetch from going out.
    vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "phx-test");
    vi.stubEnv("POSTHOG_PROJECT_ID", "1");
    const res = await POST(req({
      event: 12345,
      timestamp: 1764494760000,
      person: { distinct_id: { id: 7 }, properties: { email: ["a@b.test"] } },
      properties: {
        $exception_message: { code: 500, n: ++n },
        $exception_list: [{ type: "TypeError", value: null }],
        $exception_stack_trace_raw: ["frame1", "frame2"],
        $current_url: 42,
        $browser: null,
        $os: { name: "iOS" },
        $device_type: ["Mobile"],
        $session_id: 999,
        alert_name: { nested: true },
      },
    }));

    await expect(res.json()).resolves.toMatchObject({ ok: true });
    const vars = vi.mocked(linearFetch).mock.calls[0][1] as { title: string; description: string };
    expect(vars.title).toBe("[PostHog] 12345");
    // Object message falls back to the allow-listed $exception_list type/value.
    expect(vars.description).toContain("TypeError");
    expect(vars.description).toContain("frame1\nframe2");
    expect(vars.description).not.toContain('"code"');
    expect(vars.description).toContain("| **Page** | 42 |");
    expect(vars.description).not.toContain("[object Object]");
    expect(postDiscordWebhook).toHaveBeenCalledTimes(1);
    // A non-string session id never triggers the timeline query.
    expect(fetchMock).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });

  it("formats a rage click whose URL and element text are not strings", async () => {
    okLinear();
    const res = await POST(req({
      event: "$rageclick",
      properties: { $current_url: { href: `https://site.test/z${++n}` }, $el_text: 7, $elements: "not-an-array" },
    }));
    await expect(res.json()).resolves.toMatchObject({ ok: true });
    const vars = vi.mocked(linearFetch).mock.calls[0][1] as { title: string; description: string };
    expect(vars.title).toContain("Rage clicks on");
    expect(vars.description).toContain("**Clicked element:** `7`");
  });

  it("does not throw for a JSON body that is null or an array", async () => {
    okLinear();
    for (const body of ["null", "[1,2]"]) {
      const res = await POST(req(body));
      expect(res.status).toBe(200);
    }
    expect(console.error).not.toHaveBeenCalled();
  });
});

describe("POST /api/webhooks/posthog — object fields never leak nested contents", () => {
  it("keeps a secret nested in object-valued fields out of both the Linear and Discord payloads", async () => {
    vi.mocked(resolveDiscordWebhook).mockReturnValue("https://discord.test/hook");
    vi.mocked(linearFetch).mockResolvedValue(new Response(JSON.stringify({
      data: { issueCreate: { success: true, issue: { identifier: "VGC-10", url: "https://linear.test/VGC-10" } } },
    })));
    const SECRET = "sk_live_NESTED_SECRET_123";
    const res = await POST(req({
      event: "$exception",
      person: { distinct_id: { token: SECRET }, properties: { email: { token: SECRET } } },
      properties: {
        $exception_message: { msg: `leak ${++n}`, token: SECRET },
        $exception_list: [{ type: "Error", value: `boom ${n}`, extra: { token: SECRET } }],
        $exception_stack_trace_raw: { token: SECRET },
        $exception_source: { token: SECRET },
        $current_url: { href: "https://site.test/a", token: SECRET },
        $browser: [SECRET],
        $os: { token: SECRET },
        $device_type: { token: SECRET },
      },
    }));
    await expect(res.json()).resolves.toMatchObject({ ok: true });
    const linearVars = JSON.stringify(vi.mocked(linearFetch).mock.calls[0][1]);
    const discordBody = JSON.stringify(vi.mocked(postDiscordWebhook).mock.calls[0]);
    expect(linearVars).toContain(`Error: boom ${n}`);
    expect(linearVars).toContain("[object]");
    expect(linearVars).not.toContain(SECRET);
    expect(discordBody).not.toContain(SECRET);
    expect(discordBody).toContain("[object]");
  });

  it("renders '?' for an invalid timeline timestamp instead of failing the ticket", async () => {
    vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "phx-test");
    vi.stubEnv("POSTHOG_PROJECT_ID", "1");
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      results: [["$pageview", "not-a-date", { $current_url: "https://site.test/p" }]],
    })));
    vi.mocked(linearFetch).mockResolvedValue(new Response(JSON.stringify({
      data: { issueCreate: { success: true, issue: { identifier: "VGC-11", url: "u" } } },
    })));
    const payload = exception();
    const res = await POST(req({ ...payload, properties: { ...payload.properties, $session_id: "0190a0b1-2c3d-4e5f-8a9b-0c1d2e3f4a5b" } }));
    await expect(res.json()).resolves.toMatchObject({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const { description } = vi.mocked(linearFetch).mock.calls[0][1] as { description: string };
    expect(description).toContain("| `?` | `$pageview` | Visited `/p` |");
    expect(console.error).not.toHaveBeenCalled();
  });
});

// VGC-390: the in-memory fingerprint window is a claim too. The route answers
// 200 on failure so PostHog never retries, so a slot held for a create that did
// not happen swallowed that error for the full hour on a warm instance.
describe("POST /api/webhooks/posthog — in-memory fingerprint claim rollback", () => {
  const okLinear = (identifier: string) =>
    vi.mocked(linearFetch).mockResolvedValueOnce(new Response(JSON.stringify({
      data: { issueCreate: { success: true, issue: { identifier, url: `https://linear.test/${identifier}` } } },
    })));

  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("releases the claim when Linear creation fails, so the same error can file once Linear is back (VGC-390)", async () => {
    const payload = exception();
    vi.mocked(linearFetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { issueCreate: { success: false } } })),
    );
    await expect((await POST(req(payload))).json()).resolves.toEqual({
      ok: false,
      error: "Linear creation failed",
    });

    okLinear("VGC-30");
    await expect((await POST(req(payload))).json()).resolves.toMatchObject({
      ok: true,
      issue: { identifier: "VGC-30" },
    });
    expect(linearFetch).toHaveBeenCalledTimes(2);
  });

  it("releases the claim when Linear is not configured", async () => {
    vi.stubEnv("LINEAR_API_KEY", "");
    const payload = exception();
    await expect((await POST(req(payload))).json()).resolves.toEqual({
      ok: false,
      error: "Linear not configured",
    });

    vi.stubEnv("LINEAR_API_KEY", "linear-key-for-tests");
    okLinear("VGC-31");
    await expect((await POST(req(payload))).json()).resolves.toMatchObject({
      ok: true,
      issue: { identifier: "VGC-31" },
    });
  });

  // The inverse of the failure case: a timed-out create usually still landed,
  // so BOTH claim layers must survive or the ticket is filed twice.
  it("keeps the claim when the Linear request times out (VGC-390)", async () => {
    const payload = exception();
    vi.mocked(linearFetch).mockRejectedValueOnce(
      new DOMException("The operation was aborted.", "AbortError"),
    );
    await expect((await POST(req(payload))).json()).resolves.toEqual({ ok: false, error: "timeout" });

    const next = await POST(req(payload));
    await expect(next.json()).resolves.toEqual({
      ok: true,
      skipped: true,
      reason: "duplicate within dedup window",
    });
    expect(linearFetch).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/webhooks/posthog — per-page rage-click dedupe (Upstash)", () => {
  const okLinear = () =>
    // A Response body reads once, so build a fresh one per call.
    vi.mocked(linearFetch).mockImplementation(async () => new Response(JSON.stringify({
      data: { issueCreate: { success: true, issue: { identifier: "VGC-20", url: "https://linear.test/VGC-20" } } },
    })));
  // Distinct full URLs per call so the module's in-memory window never answers first.
  const rage = (url: string, extra: Record<string, unknown> = {}) => ({
    event: "$rageclick",
    person: { distinct_id: `d${++n}` },
    properties: { $current_url: url, $session_id: `not-a-uuid-${n}`, ...extra },
  });

  // console.warn arguments, so a skip can be asserted on without logging noise.
  const warnCalls: unknown[][] = [];

  beforeEach(() => {
    warnCalls.length = 0;
    vi.spyOn(console, "warn").mockImplementation((...args: unknown[]) => {
      warnCalls.push(args);
    });
  });

  it("creates an issue for the first rage click on a page, dedupes the next one on that page", async () => {
    okLinear();
    const page = `tools/ev-to-sp-${++n}`;
    const first = await POST(req(rage(`https://site.test/${page.toUpperCase()}?a=1`)));
    await expect(first.json()).resolves.toMatchObject({ ok: true, issue: { identifier: "VGC-20" } });
    expect(cacheSetIfAbsentResult).toHaveBeenCalledWith(`posthog-dedupe:rageclick:/${page}`, 86400);

    // Same path, other query/hash/case/user: still one page.
    const second = await POST(req(rage(`https://site.test/${page}?b=2#x`)));
    expect(second.status).toBe(200);
    await expect(second.json()).resolves.toEqual({ ok: true, deduped: true });
    expect(linearFetch).toHaveBeenCalledTimes(1);
    expect(postDiscordWebhook).not.toHaveBeenCalled();
    expect(cacheDel).not.toHaveBeenCalled();
  });

  it("prefers $pathname over $current_url for the key", async () => {
    okLinear();
    await POST(req(rage(`https://site.test/ignored-${++n}`, { $pathname: "/Builder?x=1" })));
    expect(cacheSetIfAbsentResult).toHaveBeenCalledWith("posthog-dedupe:rageclick:/builder", 86400);
  });

  it("does not dedupe a rage click on a different page", async () => {
    okLinear();
    await POST(req(rage(`https://site.test/page-a-${++n}`)));
    const res = await POST(req(rage(`https://site.test/page-b-${n}`)));
    await expect(res.json()).resolves.toMatchObject({ ok: true, issue: { identifier: "VGC-20" } });
    expect(linearFetch).toHaveBeenCalledTimes(2);
  });

  it("never dedupes exceptions or other events through Redis", async () => {
    okLinear();
    await POST(req(exception()));
    await POST(req(exception()));
    await POST(req({ event: "$dead_click", properties: { $current_url: `https://site.test/dead-${++n}` } }));
    expect(linearFetch).toHaveBeenCalledTimes(3);
    expect(cacheSetIfAbsentResult).not.toHaveBeenCalled();
  });

  // VGC-390: the claim used to be reported as "acquired" with no Upstash
  // configured, so nothing was ever written and every cold start re-filed the
  // same page (VGC-385..389). No real claim must now mean no ticket.
  it("fails CLOSED when Upstash is unconfigured: no claim, no Linear issue (VGC-390)", async () => {
    okLinear();
    vi.mocked(cacheSetIfAbsentResult).mockResolvedValueOnce("unconfigured");
    const res = await POST(req(rage(`https://site.test/no-upstash-${++n}`)));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, skipped: true, reason: "dedupe unavailable" });
    expect(linearFetch).not.toHaveBeenCalled();
    expect(postDiscordWebhook).not.toHaveBeenCalled();
    // Nothing was acquired, so nothing is released.
    expect(cacheDel).not.toHaveBeenCalled();
    // The skip is logged, without the key or the URL.
    expect(warnCalls).toHaveLength(1);
    const logged = JSON.stringify(warnCalls);
    expect(logged).toContain("unconfigured");
    expect(logged).not.toContain("no-upstash");
  });

  it("fails CLOSED when Redis errors or throws, so an outage cannot flood Linear", async () => {
    okLinear();
    vi.mocked(cacheSetIfAbsentResult).mockResolvedValueOnce("error");
    const a = await POST(req(rage(`https://site.test/redis-down-${++n}`)));
    await expect(a.json()).resolves.toEqual({ ok: true, skipped: true, reason: "dedupe unavailable" });

    vi.mocked(cacheSetIfAbsentResult).mockRejectedValueOnce(new Error("ECONNRESET"));
    const b = await POST(req(rage(`https://site.test/redis-throws-${++n}`)));
    await expect(b.json()).resolves.toEqual({ ok: true, skipped: true, reason: "dedupe unavailable" });

    expect(linearFetch).not.toHaveBeenCalled();
    expect(warnCalls).toHaveLength(2);
    // Nothing was acquired, so nothing is released.
    expect(cacheDel).not.toHaveBeenCalled();
  });

  // VGC-390: a timed-out issueCreate usually still created the issue, so
  // releasing the claim re-filed the same page on the next alert.
  it("keeps the claim when the Linear request times out, since the issue was probably created (VGC-390)", async () => {
    vi.mocked(linearFetch).mockRejectedValue(new DOMException("The operation was aborted.", "AbortError"));
    const page = `timeout-${++n}`;
    const res = await POST(req(rage(`https://site.test/${page}`)));
    await expect(res.json()).resolves.toEqual({ ok: false, error: "timeout" });
    expect(cacheDel).not.toHaveBeenCalled();

    // The claim still stands, so the next alert for that page is deduped
    // instead of filing a second copy of the same ticket.
    okLinear();
    const next = await POST(req(rage(`https://site.test/${page}?again=1`)));
    await expect(next.json()).resolves.toEqual({ ok: true, deduped: true });
    // Only the timed-out attempt ever reached Linear.
    expect(linearFetch).toHaveBeenCalledTimes(1);
  });

  it("collapses share, quick-share and embed ids into one key (VGC-389)", async () => {
    okLinear();
    await POST(req(rage(`https://site.test/s/abc123?v=${++n}`)));
    expect(cacheSetIfAbsentResult).toHaveBeenCalledWith("posthog-dedupe:rageclick:/s/:id", 86400);

    // A different share is the same page as far as a UI bug is concerned.
    const second = await POST(req(rage("https://site.test/s/zzz999-other-share")));
    await expect(second.json()).resolves.toEqual({ ok: true, deduped: true });

    await POST(req(rage(`https://site.test/q/qqq-${++n}`)));
    expect(cacheSetIfAbsentResult).toHaveBeenCalledWith("posthog-dedupe:rageclick:/q/:id", 86400);
    await POST(req(rage(`https://site.test/embed/eee-${++n}`)));
    expect(cacheSetIfAbsentResult).toHaveBeenCalledWith("posthog-dedupe:rageclick:/embed/:id", 86400);

    // A static path keeps its own key.
    await POST(req(rage(`https://site.test/builder?v=${++n}`)));
    expect(cacheSetIfAbsentResult).toHaveBeenCalledWith("posthog-dedupe:rageclick:/builder", 86400);
  });

  it("releases the key when Linear creation fails so the next alert for that page still opens an issue", async () => {
    const page = `release-${++n}`;
    vi.mocked(linearFetch).mockResolvedValueOnce(new Response(JSON.stringify({ data: { issueCreate: { success: false } } })));
    const failed = await POST(req(rage(`https://site.test/${page}?try=1`)));
    await expect(failed.json()).resolves.toEqual({ ok: false, error: "Linear creation failed" });
    expect(cacheDel).toHaveBeenCalledWith(`posthog-dedupe:rageclick:/${page}`);

    okLinear();
    const retry = await POST(req(rage(`https://site.test/${page}?try=2`)));
    await expect(retry.json()).resolves.toMatchObject({ ok: true, issue: { identifier: "VGC-20" } });
  });

  it("releases the key when Linear is not configured", async () => {
    vi.stubEnv("LINEAR_TEAM_ID", "");
    const page = `unconfigured-${++n}`;
    await POST(req(rage(`https://site.test/${page}`)));
    expect(cacheDel).toHaveBeenCalledWith(`posthog-dedupe:rageclick:/${page}`);
  });
});

// PostHog sends a different shape per trigger, so the route must never start
// rejecting deliveries it does not recognise.
describe("POST /api/webhooks/posthog — tolerant body parsing", () => {
  beforeEach(() => {
    vi.mocked(linearFetch).mockResolvedValue(new Response(JSON.stringify({
      data: { issueCreate: { success: true, issue: { identifier: "VGC-9", url: "u" } } },
    })));
  });

  it("still files a ticket for an alert-style payload that nests the event under data", async () => {
    const res = await POST(req({
      data: { event_name: `action_alert_${++n}`, alert_name: "Error rate spike", $current_url: "https://site.test/a" },
    }));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ ok: true });
    expect(linearFetch).toHaveBeenCalledTimes(1);
  });

  it("acknowledges an unrecognised event shape instead of rejecting it", async () => {
    const res = await POST(req({ event: `some_new_posthog_event_${++n}`, properties: { foo: "bar" } }));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ ok: true });
  });

  it("does not crash when documented fields arrive with the wrong type", async () => {
    for (const body of [
      { event: { nested: true }, person: "not-an-object", timestamp: 5, properties: "a string" },
      ["an", "array"],
      42,
    ]) {
      const res = await POST(req(body));
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toMatchObject({ ok: expect.any(Boolean) });
    }
  });
});
