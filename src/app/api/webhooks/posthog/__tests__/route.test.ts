import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/linear", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/linear")>()),
  linearFetch: vi.fn(),
}));
vi.mock("@/lib/discord-webhook", () => ({
  resolveDiscordWebhook: vi.fn(() => null),
  postDiscordWebhook: vi.fn(async () => true),
}));

import { LINEAR_LABEL_IDS, linearFetch } from "@/lib/linear";
import { postDiscordWebhook, resolveDiscordWebhook } from "@/lib/discord-webhook";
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
