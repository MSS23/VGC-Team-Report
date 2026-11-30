import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmail, sendWelcomeEmail } from "../email";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("RESEND_API_KEY", "re_test_not_a_real_key");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const JOB = { to: "trainer@example.test", subject: "Hi", html: "<p>Hi</p>" };

describe("sendEmail result", () => {
  it("reports success with the Resend payload", async () => {
    fetchMock.mockResolvedValue(new Response('{"id":"email_1"}', { status: 200 }));
    const result = await sendEmail(JOB);
    expect(result).toEqual({ ok: true, data: { id: "email_1" } });
  });

  // Regression: a missing API key and a Resend outage both returned `null`, so
  // callers could not tell a permanent misconfiguration from a transient
  // failure and retried the unretryable one forever
  // (BUG-CLERK-UNCONFIGURED-RETRY-LOOP, VGC-355).
  it("reports a missing RESEND_API_KEY as a PERMANENT failure and never calls Resend", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const result = await sendEmail(JOB);
    expect(result).toEqual({ ok: false, reason: "unconfigured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports a Resend error status as a TRANSIENT failure, distinctly from the unconfigured case", async () => {
    fetchMock.mockResolvedValue(new Response("service unavailable", { status: 503 }));
    const result = await sendEmail(JOB);
    expect(result).toEqual({ ok: false, reason: "upstream", status: 503 });
  });
});

describe("sendWelcomeEmail result", () => {
  it("passes the unconfigured reason through so the webhook can stop retrying", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    await expect(sendWelcomeEmail({ to: JOB.to, firstName: "Trainer" })).resolves.toEqual({
      ok: false,
      reason: "unconfigured",
    });
  });

  it("maps a network throw to a transient failure rather than swallowing it", async () => {
    fetchMock.mockRejectedValue(new Error("ECONNRESET"));
    await expect(sendWelcomeEmail({ to: JOB.to, firstName: "Trainer" })).resolves.toEqual({
      ok: false,
      reason: "upstream",
    });
  });

  it("reports success for a delivered welcome email", async () => {
    fetchMock.mockResolvedValue(new Response('{"id":"email_2"}', { status: 200 }));
    const result = await sendWelcomeEmail({ to: JOB.to, firstName: "Trainer" });
    expect(result.ok).toBe(true);
  });
});
