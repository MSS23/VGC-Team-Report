import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock every external boundary the SSE handler touches so we exercise the real
// poll → fetch → serialize path against an in-memory "database".
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn() }));
vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));

import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/lib/db";
import { GET } from "@/app/api/sync/[id]/route";

type Row = Record<string, unknown>;

const VALID_ID = "abcd1234";

/**
 * A minimal tagged-template `sql` stand-in, routed by query text:
 * - presence counts         → zero collaborators
 * - the full `data` read    → the stored share row
 * - the version/is_public meta read → version + visibility
 * - everything else (`SELECT 1 FROM shares s` access checks) → allowed
 */
function makeSql(row: Row, version = 2) {
  return (strings: TemplateStringsArray) => {
    const q = strings.join(" ? ");
    if (/collaboration_presence/.test(q)) return Promise.resolve([{ count: 0 }]);
    if (/SELECT\s+data/.test(q)) return Promise.resolve([{ data: row, version }]);
    if (/is_public/.test(q)) return Promise.resolve([{ version, is_public: true }]);
    return Promise.resolve([{ ok: 1 }]);
  };
}

function req(url = `https://x.test/api/sync/${VALID_ID}?session=abc`) {
  return new Request(url);
}
function params(id = VALID_ID) {
  return { params: Promise.resolve({ id }) };
}

/**
 * Drive one 5s poll cycle and return the parsed `version` frame, or null if the
 * stream emitted no version event.
 */
async function firstVersionFrame(res: Response): Promise<Record<string, unknown> | null> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let stop = false;
  const pump = (async () => {
    while (!stop) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
    }
  })();
  await vi.advanceTimersByTimeAsync(5000);
  // Unblock the pending read(): a cancelled reader resolves it with done.
  stop = true;
  await reader.cancel().catch(() => {});
  await pump;

  const match = buffer.match(/event: version\ndata: (.*)\n\n/);
  return match ? (JSON.parse(match[1]) as Record<string, unknown>) : null;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(auth).mockReset();
  vi.mocked(getDb).mockReset();
  vi.mocked(auth).mockResolvedValue({ userId: "user_1" } as never);
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe("GET /api/sync/[id] — access control", () => {
  it("rejects a malformed share id", async () => {
    vi.mocked(getDb).mockReturnValue(makeSql({}) as never);
    const res = await GET(req("https://x.test/api/sync/BAD"), params("BAD"));
    expect(res.status).toBe(400);
  });

  it("requires a signed-in account", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as never);
    vi.mocked(getDb).mockReturnValue(makeSql({}) as never);
    const res = await GET(req(), params());
    expect(res.status).toBe(401);
  });
});

describe("GET /api/sync/[id] — BUG-SYNC-UNNORMALIZED: unmigrated legacy data reached the live editor over SSE", () => {
  /**
   * Regression for the bug: `/api/sync` shipped the raw `shares.data` jsonb as
   * `state`, skipping `normalizeReportData()` — which both other access paths
   * (`GET /api/share/{id}` and the batch migration route) run. A legacy-shaped
   * row therefore reached the live collaborative editor unmigrated and was
   * saved back in that shape, silently reverting the migration.
   */
  it("normalises a legacy-shaped stored row before it goes on the wire", async () => {
    const legacyRow = {
      paste: "Garchomp @ Life Orb\nAbility: Rough Skin\n",
      // Legacy: calcs stored as plain strings, not {text, category}
      calcs: { Garchomp: ["252+ Atk Garchomp EQ vs 0 HP Flutter Mane: 110%"] },
      // Legacy: pre-gamePlans planA/planB shape
      matchupPlans: [
        {
          opponentPaste: "Miraidon @ Choice Specs\n",
          opponentLabel: "Miraidon",
          planA: { lead: [0, 1], back: [2, 3] },
          notes: "Lead Chomp",
        },
      ],
      // Legacy: spreadNotes not yet merged into notes
      notes: { Garchomp: "Max speed" },
      spreadNotes: { Garchomp: "Outspeeds base 100s" },
    };
    vi.mocked(getDb).mockReturnValue(makeSql(legacyRow) as never);

    const res = await GET(req(), params());
    expect(res.headers.get("Content-Type")).toBe("text/event-stream");

    const frame = await firstVersionFrame(res);
    expect(frame).not.toBeNull();
    const state = frame!.state as Record<string, unknown>;

    // calcs migrated to {text, category}
    expect(state.calcs).toEqual({
      Garchomp: [{ text: "252+ Atk Garchomp EQ vs 0 HP Flutter Mane: 110%", category: "offensive" }],
    });

    // planA migrated into gamePlans[0].bring
    expect(state.matchupPlans).toEqual([
      {
        opponentPaste: "Miraidon @ Choice Specs\n",
        opponentLabel: "Miraidon",
        showSlide: undefined,
        gamePlans: [{ bring: [0, 1, 2, 3], notes: "Lead Chomp" }],
      },
    ]);

    // spreadNotes merged into notes and removed from the payload
    expect(state.notes).toEqual({ Garchomp: "Max speed\n\nOutspeeds base 100s" });
    expect(state).not.toHaveProperty("spreadNotes");
  });

  it("round-trips a current-shaped row unchanged (no regression)", async () => {
    const currentRow = {
      paste: "Garchomp @ Life Orb\n",
      notes: { Garchomp: "Max speed" },
      calcs: { Garchomp: [{ text: "110%", category: "offensive" }] },
      roles: { Garchomp: "Physical attacker" },
      teamSummary: "Sand",
      mvpIndex: 0,
      hiddenSlides: [],
      allowComments: false,
      matchupPlans: [
        {
          opponentPaste: "Miraidon @ Choice Specs\n",
          opponentLabel: "Miraidon",
          gamePlans: [{ bring: [0, 1, 2, 3], notes: "Lead Chomp" }],
        },
      ],
    };
    vi.mocked(getDb).mockReturnValue(makeSql(currentRow) as never);

    const frame = await firstVersionFrame(await GET(req(), params()));
    const state = frame!.state as Record<string, unknown>;

    expect(state.paste).toBe(currentRow.paste);
    expect(state.notes).toEqual(currentRow.notes);
    expect(state.calcs).toEqual(currentRow.calcs);
    expect(state.roles).toEqual(currentRow.roles);
    expect(state.teamSummary).toBe("Sand");
    expect(state.mvpIndex).toBe(0);
    expect(state.matchupPlans).toEqual([
      {
        opponentPaste: "Miraidon @ Choice Specs\n",
        opponentLabel: "Miraidon",
        showSlide: undefined,
        gamePlans: [{ bring: [0, 1, 2, 3], notes: "Lead Chomp", result: undefined }],
      },
    ]);
  });

  it("keeps the version/isPublic envelope intact so client catch-up still works", async () => {
    vi.mocked(getDb).mockReturnValue(
      makeSql({ paste: "x", notes: {}, matchupPlans: [] }, 7) as never,
    );
    const frame = await firstVersionFrame(await GET(req(), params()));
    expect(frame!.version).toBe(7);
    expect(frame!.isPublic).toBe(true);
  });

  it("sends nothing when the client already knows the server version (?since)", async () => {
    vi.mocked(getDb).mockReturnValue(
      makeSql({ paste: "x", notes: {}, matchupPlans: [] }, 7) as never,
    );
    const res = await GET(
      req(`https://x.test/api/sync/${VALID_ID}?session=abc&since=7`),
      params(),
    );
    expect(await firstVersionFrame(res)).toBeNull();
  });
});

/** Read the stream while advancing fake time; resolves with the raw text and whether it ended. */
async function drainFor(res: Response, ms: number): Promise<{ text: string; done: boolean }> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let done = false;
  const pump = (async () => {
    for (;;) {
      const r = await reader.read();
      if (r.done) { done = true; break; }
      text += decoder.decode(r.value, { stream: true });
    }
  })();
  await vi.advanceTimersByTimeAsync(ms);
  if (!done) await reader.cancel().catch(() => {});
  await pump;
  return { text, done };
}

function endReason(text: string): string | null {
  const m = text.match(/event: end\ndata: (.*)\n\n/);
  return m ? (JSON.parse(m[1]) as { reason: string }).reason : null;
}

describe("GET /api/sync/[id] — BUG-SYNC-TIMEOUT: streams hit the 300s Vercel function timeout", () => {
  /**
   * Regression for the bug: the stream capped itself at 5 minutes, exactly the
   * platform limit, so any slow poll pushed the close past 300s and Vercel
   * killed the function. A deleted share also stopped polling but left the
   * stream idling until that deadline, and setInterval let slow polls overlap.
   */
  it("declares a maxDuration below the platform limit", async () => {
    const mod = await import("@/app/api/sync/[id]/route");
    expect(mod.maxDuration).toBeLessThan(300);
  });

  it("ends the stream with an `expired` event well before maxDuration", async () => {
    const { maxDuration } = await import("@/app/api/sync/[id]/route");
    vi.mocked(getDb).mockReturnValue(makeSql({ paste: "x", notes: {}, matchupPlans: [] }) as never);
    const res = await GET(req(), params());
    // Leave at least 20s of headroom for a poll in flight at the deadline.
    const { text, done } = await drainFor(res, (maxDuration - 20) * 1000);
    expect(done).toBe(true);
    expect(endReason(text)).toBe("expired");
  });

  it("ends with `timeout` soon after a DB query hangs forever", async () => {
    let accessChecks = 0;
    const sql = (strings: TemplateStringsArray) => {
      const q = strings.join(" ? ");
      // Let the pre-stream access check through, then hang every query.
      if (/SELECT 1 FROM shares s/.test(q) && accessChecks++ === 0) return Promise.resolve([{ ok: 1 }]);
      return new Promise(() => {});
    };
    vi.mocked(getDb).mockReturnValue(sql as never);
    // First poll at 5s + 8s poll timeout: closed by 14s, far below the 90s cap.
    const { text, done } = await drainFor(await GET(req(), params()), 14_000);
    expect(done).toBe(true);
    expect(endReason(text)).toBe("timeout");
  });

  it("closes immediately with `unavailable` when the share row disappears", async () => {
    const base = makeSql({ paste: "x", notes: {}, matchupPlans: [] });
    const sql = (strings: TemplateStringsArray) =>
      /is_public/.test(strings.join(" ? ")) ? Promise.resolve([]) : base(strings);
    vi.mocked(getDb).mockReturnValue(sql as never);
    // One poll cycle (5s) plus a little slack — not the 90s deadline.
    const { text, done } = await drainFor(await GET(req(), params()), 6000);
    expect(done).toBe(true);
    expect(endReason(text)).toBe("unavailable");
    expect(text).not.toContain("event: version");
  });

  it("closes immediately with `unavailable` when access is revoked mid-stream", async () => {
    const base = makeSql({ paste: "x", notes: {}, matchupPlans: [] });
    let accessChecks = 0;
    const sql = (strings: TemplateStringsArray) => {
      if (/SELECT 1 FROM shares s/.test(strings.join(" ? "))) {
        return Promise.resolve(accessChecks++ === 0 ? [{ ok: 1 }] : []);
      }
      return base(strings);
    };
    vi.mocked(getDb).mockReturnValue(sql as never);
    const { text, done } = await drainFor(await GET(req(), params()), 6000);
    expect(done).toBe(true);
    expect(endReason(text)).toBe("unavailable");
    expect(text).not.toContain("event: version");
  });

  it("never runs two polls at once, even when a poll is slower than the interval", async () => {
    const base = makeSql({ paste: "x", notes: {}, matchupPlans: [] }, 1);
    let inFlight = 0;
    let maxInFlight = 0;
    let polls = 0;
    const sql = (strings: TemplateStringsArray) => {
      if (!/is_public/.test(strings.join(" ? "))) return base(strings);
      polls++;
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      // 7s: slower than the 5s poll gap, inside the 8s poll timeout.
      return new Promise((resolve) =>
        setTimeout(() => { inFlight--; resolve([{ version: 1, is_public: true }]); }, 7000),
      );
    };
    vi.mocked(getDb).mockReturnValue(sql as never);
    await drainFor(await GET(req(`https://x.test/api/sync/${VALID_ID}?session=abc&since=1`), params()), 40_000);
    expect(polls).toBeGreaterThanOrEqual(2);
    expect(maxInFlight).toBe(1);
    // No more DB polling than before: at most one poll per 5s gap + poll time.
    expect(polls).toBeLessThanOrEqual(Math.ceil(40_000 / 12_000));
  });

  it("ends the stream on a poll slower than the timeout instead of polling beside it", async () => {
    const base = makeSql({ paste: "x", notes: {}, matchupPlans: [] }, 9);
    let inFlight = 0;
    let maxInFlight = 0;
    let polls = 0;
    const sql = (strings: TemplateStringsArray) => {
      if (!/is_public/.test(strings.join(" ? "))) return base(strings);
      polls++;
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      // 20s: longer than the 8s poll timeout + 5s gap, so a racing loop would
      // start a second poll while this one is still running.
      return new Promise((resolve) =>
        setTimeout(() => { inFlight--; resolve([{ version: 9, is_public: true }]); }, 20_000),
      );
    };
    vi.mocked(getDb).mockReturnValue(sql as never);
    const { text, done } = await drainFor(await GET(req(), params()), 30_000);
    expect(done).toBe(true);
    expect(endReason(text)).toBe("timeout");
    expect(polls).toBe(1);
    expect(maxInFlight).toBe(1);
    // The abandoned poll resolved at 25s, after the stream closed: it sends nothing.
    expect(text).not.toContain("event: version");
  });

  it("clears every timer when the client cancels the stream", async () => {
    vi.mocked(getDb).mockReturnValue(makeSql({ paste: "x", notes: {}, matchupPlans: [] }) as never);
    const res = await GET(req(), params());
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    await res.body!.cancel();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears every timer when the stream ends on its own", async () => {
    vi.mocked(getDb).mockReturnValue(makeSql({ paste: "x", notes: {}, matchupPlans: [] }) as never);
    const { done } = await drainFor(await GET(req(), params()), 100_000);
    expect(done).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

/** Let Node run a real tick so any pending `unhandledRejection` is reported. */
async function flushRealTick() {
  vi.useRealTimers();
  await new Promise<void>((r) => setTimeout(r, 10));
}

describe("GET /api/sync/[id] — VGC-421: a poll abandoned at the timeout must not leak an unhandled rejection", () => {
  /**
   * VGC-421 reported that the timed-out poll is abandoned "with no rejection
   * handler attached", so a Neon blip rejecting after the timeout would surface
   * as an `unhandledRejection`. It does not: `Promise.race` installs a
   * rejection reaction on every candidate, so a late rejection is routed to the
   * already-settled race promise and absorbed instead of going unhandled.
   *
   * These tests pin that property down, because a future refactor that replaces
   * the race (e.g. `poll().then(...)` beside a bare timer) WOULD orphan the
   * promise and reintroduce the reported failure.
   */
  it("detects a genuinely orphaned late rejection (keeps the assertion below honest)", async () => {
    const seen: unknown[] = [];
    const onUnhandled = (r: unknown) => seen.push(r);
    process.on("unhandledRejection", onUnhandled);
    try {
      // No handler of any kind — the shape VGC-421 describes.
      void new Promise((_resolve, reject) => setTimeout(() => reject(new Error("orphaned")), 100));
      await vi.advanceTimersByTimeAsync(300);
      await flushRealTick();
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
    expect(seen.length).toBeGreaterThan(0);
  });

  it("stays clean when the DB rejects long after the poll timeout closed the stream", async () => {
    const seen: unknown[] = [];
    const onUnhandled = (r: unknown) => seen.push(r);
    process.on("unhandledRejection", onUnhandled);
    let text = "";
    let done = false;
    try {
      let accessChecks = 0;
      const sql = (strings: TemplateStringsArray) => {
        const q = strings.join(" ? ");
        // Let the pre-stream access check through, then reject every query at
        // 20s — well after the 8s poll timeout ends the stream at 13s.
        if (/SELECT 1 FROM shares s/.test(q) && accessChecks++ === 0) return Promise.resolve([{ ok: 1 }]);
        return new Promise((_resolve, reject) => setTimeout(() => reject(new Error("neon blip")), 20_000));
      };
      vi.mocked(getDb).mockReturnValue(sql as never);
      ({ text, done } = await drainFor(await GET(req(), params()), 40_000));
      await flushRealTick();
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
    // The timeout path really did run, so the rejection landed on an abandoned poll.
    expect(done).toBe(true);
    expect(endReason(text)).toBe("timeout");
    expect(seen).toEqual([]);
  });
});
