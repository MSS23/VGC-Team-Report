import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { cacheDel, cacheSetIfAbsentResult } from "@/lib/cache";
import { postDiscordWebhook, resolveDiscordWebhook } from "@/lib/discord-webhook";
import { LINEAR_LABEL_IDS as LABELS, linearFetch } from "@/lib/linear";

export const dynamic = "force-dynamic";

// ── Payload coercion ─────────────────────────────────────────────────────────
// PostHog payload fields are untyped: `event` can arrive as an object (Hog
// destinations send the whole event), and properties can be numbers, arrays or
// objects. Calling string methods on them threw "e.replace is not a function".
// Coercion is primitive-only: objects/arrays become a neutral placeholder so
// nested contents (tokens, private metadata) never reach Linear or Discord.
const MAX_TEXT = 4000;
const MAX_DESCRIPTION = 20000;

function toText(value: unknown, max = MAX_TEXT): string {
  if (value == null) return "";
  const s = Array.isArray(value)
    ? `[${value.length} items]`
    : typeof value === "object" || typeof value === "function"
      ? "[object]"
      : String(value);
  return s.length > max ? s.slice(0, max) : s;
}

// Allow-listed structured fields: the exception message falls back to the
// first `$exception_list` entry's string `type`/`value`; the raw stack trace may
// be a string or an array of string frames. Nothing else is read from them.
function exceptionMessage(p: Record<string, unknown>, max = MAX_TEXT): string {
  const direct = p.$exception_message ?? p.message;
  if (direct != null && typeof direct !== "object") return toText(direct, max);
  const first = Array.isArray(p.$exception_list) ? p.$exception_list[0] : undefined;
  if (isRecord(first)) {
    const type = typeof first.type === "string" ? first.type : "";
    const value = typeof first.value === "string" ? first.value : "";
    const msg = type && value ? `${type}: ${value}` : type || value;
    if (msg) return toText(msg, max);
  }
  return toText(direct, max);
}

function stackTraceText(value: unknown): string {
  if (typeof value === "string") return toText(value);
  if (Array.isArray(value)) return toText(value.filter((f) => typeof f === "string").join("\n"));
  return "";
}

function jsonSnippet(value: unknown, max = 300): string {
  try {
    const s = JSON.stringify(value) ?? "";
    return s.length > max ? `${s.slice(0, max)}…` : s;
  } catch {
    return "[unserialisable]";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// ── Session timeline enrichment ──────────────────────────────────────────────
// On every webhook, query PostHog for the user's last ~15 events leading up to
// the exception. The webhook fires once per Linear ticket, so this is a single
// extra HTTP call — no fan-out cost. With this context embedded in the ticket
// description, Claude (or a human) can diagnose root cause from text alone
// and never has to open the replay UI.
interface TimelineEvent {
  event: string;
  timestamp: string;
  properties: Record<string, unknown>;
}

async function fetchSessionTimeline(
  sessionId: string,
  beforeTimestamp: string,
): Promise<TimelineEvent[]> {
  const apiKey = process.env.POSTHOG_PERSONAL_API_KEY;
  const projectId = process.env.POSTHOG_PROJECT_ID;
  if (!apiKey || !projectId) return [];

  const host = (process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com")
    .replace("eu.i.posthog.com", "eu.posthog.com")
    .replace(/\/$/, "");

  // Validate sessionId is a safe UUID before using it in any query context
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(sessionId)) return [];

  // HogQL: pull every event from this session before the exception, newest first.
  // 15 rows is enough to see the user's last few clicks + page views without
  // bloating the Linear comment.
  // Use parameterized `values` to avoid any HogQL injection — variables are bound
  // server-side by PostHog and never interpolated into the query string.
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`${host}/api/projects/${projectId}/query/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: {
          kind: "HogQLQuery",
          query:
            "SELECT event, timestamp, properties FROM events WHERE properties.$session_id = {session_id} AND timestamp <= {before_ts} ORDER BY timestamp DESC LIMIT 15",
          values: { session_id: sessionId, before_ts: beforeTimestamp },
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) return [];
    const data = await res.json();
    const rows: unknown[][] = data?.results ?? [];
    return rows.map((r) => ({
      event: String(r[0] ?? ""),
      timestamp: String(r[1] ?? ""),
      properties: typeof r[2] === "string" ? JSON.parse(r[2]) : (r[2] as Record<string, unknown>) ?? {},
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

function formatTimelineForLinear(events: TimelineEvent[]): string[] {
  if (events.length === 0) return [];
  // Reverse so the oldest event is first — reads as a story leading up to the
  // exception, not a flipped log.
  const ordered = [...events].reverse();
  const lines: string[] = ["", "### User Timeline (last 15 events before exception)", ""];
  lines.push("| Time | Event | Detail |");
  lines.push("|------|-------|--------|");
  for (const e of ordered) {
    const date = new Date(e.timestamp);
    const time = Number.isNaN(date.getTime()) ? "?" : date.toISOString().slice(11, 19);
    const detail = summariseEvent(e);
    lines.push(`| \`${time}\` | \`${e.event}\` | ${detail} |`);
  }
  return lines;
}

function summariseEvent(e: TimelineEvent): string {
  const p = e.properties;
  const path = (() => {
    const url = toText(p.$current_url ?? "");
    if (!url) return "";
    try {
      return new URL(url).pathname;
    } catch {
      return url.slice(0, 60);
    }
  })();
  switch (e.event) {
    case "$pageview":
      return path ? `Visited \`${path}\`` : "Page view";
    case "$pageleave":
      return path ? `Left \`${path}\`` : "Page leave";
    case "$autocapture": {
      const action = toText(p.$event_type ?? "interaction");
      const text = toText(p.$el_text ?? "").trim().slice(0, 60);
      return text ? `${action} on "${text}"` : action;
    }
    case "$rageclick": {
      const text = toText(p.$el_text ?? "").trim().slice(0, 60);
      return text ? `Rage-clicked "${text}"` : "Rage click";
    }
    case "$exception":
      return `\u26A0 ${exceptionMessage(p, 100) || "Error"}`.slice(0, 100);
    default:
      return path ? `at \`${path}\`` : "—";
  }
}

/**
 * POST /api/webhooks/posthog
 *
 * Receives PostHog webhook alerts (from Actions/Destinations) and creates
 * Linear issues automatically. Turns PostHog error detection, rage clicks,
 * and funnel drop-offs into Linear tickets before users report them.
 *
 * PostHog Webhook setup:
 *   1. PostHog > Data Pipeline > Destinations > Webhook
 *   2. URL: https://pokemonvgcteamreport.com/api/webhooks/posthog
 *   3. Headers: { "x-posthog-token": "<your POSTHOG_WEBHOOK_SECRET>" }
 *   4. Create Actions for: $exception, $rageclick, high_error_rate
 *
 * Deduplication: uses a 1-hour in-memory window per error fingerprint
 * to prevent the same error from flooding Linear with duplicate tickets.
 * Rage clicks are also deduped per page for 24h across instances via Upstash.
 * Without working Upstash credentials no claim can be taken, so rage-click
 * tickets are skipped rather than re-filed on every cold start (VGC-390).
 */

// ── Deduplication ────────────────────────────────────────────────────────────
// In-memory cache of recently created tickets (fingerprint → timestamp).
// Serverless functions may cold-start, so this is best-effort — prevents
// rapid-fire duplicates within a single instance lifetime.
const recentTickets = new Map<string, number>();
const DEDUP_WINDOW_MS = 60 * 60 * 1000; // 1 hour

function getFingerprint(event: string, properties: Record<string, unknown>): string {
  if (event === "$exception" || event === "exception") {
    const msg = exceptionMessage(properties, 100);
    const source = toText(properties.$exception_source ?? properties.$current_url, 200);
    return `exc:${msg.slice(0, 100)}:${source}`;
  }
  if (event === "$rageclick" || event === "rageclick") {
    return `rage:${toText(properties.$current_url, 200)}`;
  }
  return `evt:${event}:${toText(properties.$current_url, 200)}`;
}

function isDuplicate(fingerprint: string): boolean {
  const now = Date.now();
  // Clean stale entries
  for (const [key, ts] of recentTickets) {
    if (now - ts > DEDUP_WINDOW_MS) recentTickets.delete(key);
  }
  if (recentTickets.has(fingerprint)) return true;
  recentTickets.set(fingerprint, now);
  return false;
}

// ── Cross-instance rage-click dedupe (Upstash) ───────────────────────────────
// The in-memory window above dies with each serverless instance, so the same
// noisy page (e.g. number-input spinners on /tools/ev-to-sp) kept opening fresh
// tickets. Rage clicks only: one ticket per page per cooldown, whoever clicked.
// Exceptions and other events are never deduped here.
const RAGECLICK_COOLDOWN_SECONDS = 24 * 60 * 60;
const MAX_DEDUPE_PATH = 200;

// Share-style routes carry a user-generated id, so one key per URL means one
// ticket per share — unbounded cardinality and no dedupe at all in practice
// (VGC-389). Every share behaves the same way, so they collapse to one key.
const SHARE_ID_PATH_RE = /^\/(s|q|embed)\/[^/]+/;

function isRageclick(event: string): boolean {
  return event === "$rageclick" || event === "rageclick";
}

/** Lowercased pathname (no query/hash, capped) from `$pathname` or `$current_url`. */
function rageclickDedupeKey(properties: Record<string, unknown>): string {
  let path = typeof properties.$pathname === "string" ? properties.$pathname : "";
  if (!path && typeof properties.$current_url === "string") {
    try {
      path = new URL(properties.$current_url).pathname;
    } catch {
      path = properties.$current_url;
    }
  }
  path = path.split(/[?#]/)[0].trim().toLowerCase().slice(0, MAX_DEDUPE_PATH) || "unknown";
  path = path.replace(SHARE_ID_PATH_RE, "/$1/:id");
  return `posthog-dedupe:rageclick:${path}`;
}

export async function POST(request: Request) {
  // The two claims this request may hold: the in-memory fingerprint slot and
  // the cross-instance rage-click key. Both are released together in `finally`
  // unless the Linear issue was created — or may have been (a timed-out
  // mutation often still lands, see below).
  let fingerprintClaim: string | null = null;
  let dedupeKey: string | null = null;
  let issueMayExist = false;
  try {
    // Verify webhook authenticity using timing-safe comparison to prevent
    // timing side-channel attacks.
    const token = request.headers.get("x-posthog-token") ?? "";
    const webhookSecret = process.env.POSTHOG_WEBHOOK_SECRET;
    if (!webhookSecret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const expectedBuf = Buffer.from(webhookSecret);
    const actualBuf = Buffer.from(token);
    if (
      expectedBuf.length !== actualBuf.length ||
      !timingSafeEqual(expectedBuf, actualBuf)
    ) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const raw: unknown = await request.json();
    const body = isRecord(raw) ? raw : {};

    // PostHog webhook payload varies by trigger type. Hog destinations send
    // `event` as the whole event object ({ event, properties, timestamp, ... }).
    const eventObj = isRecord(body.event) ? body.event : {};
    const data = isRecord(body.data) ? body.data : {};
    const person = isRecord(body.person) ? body.person : {};
    const personProps = isRecord(person.properties) ? person.properties : {};
    const event =
      toText(isRecord(body.event) ? eventObj.event : body.event, 200) ||
      toText(data.event_name, 200) ||
      "unknown_event";
    const personEmail = toText(personProps.email, 320) || "anonymous";
    const personId = toText(person.distinct_id ?? eventObj.distinct_id, 200) || "unknown";
    const timestamp = toText(body.timestamp ?? eventObj.timestamp, 64) || new Date().toISOString();
    const properties: Record<string, unknown> = [body.properties, eventObj.properties, body.data].find(isRecord) ?? {};

    // Deduplicate — skip if we already created a ticket for this error recently
    const fingerprint = getFingerprint(event, properties);
    if (isDuplicate(fingerprint)) {
      return NextResponse.json({ ok: true, skipped: true, reason: "duplicate within dedup window" });
    }
    // This request now owns the window for that fingerprint. We answer 200 even
    // on failure (so PostHog keeps the destination enabled and never retries),
    // so a slot kept after a failed create swallowed the error for the full
    // hour on a warm instance — released in `finally`.
    fingerprintClaim = fingerprint;

    // Claim the page with SET NX *before* creating the issue: two concurrent
    // deliveries for one page can't both pass, which "set after create" can't
    // guarantee. If creation then fails, `finally` deletes the key so the next
    // alert retries instead of being swallowed for 24h.
    //
    // Fail CLOSED on anything that is not a real claim (VGC-390). Upstash
    // unconfigured used to report "acquired", so the guard believed it held a
    // key that was never written and the in-memory window below — which dies
    // with each serverless instance — was the only thing left: every cold start
    // re-filed the same page (VGC-385..389). A rage click is the cheapest alert
    // to lose, so skipping beats flooding Linear.
    if (isRageclick(event)) {
      const key = rageclickDedupeKey(properties);
      const claim = await cacheSetIfAbsentResult(key, RAGECLICK_COOLDOWN_SECONDS).catch(() => "error" as const);
      if (claim === "exists") {
        return NextResponse.json({ ok: true, deduped: true });
      }
      if (claim !== "acquired") {
        // `claim` is only ever one of this helper's own outcomes — no key, no
        // URL and no payload field goes into the log line.
        console.warn("PostHog webhook: no rage-click dedupe claim, skipping issue creation", {
          reason: claim,
        });
        return NextResponse.json({ ok: true, skipped: true, reason: "dedupe unavailable" });
      }
      dedupeKey = key;
    }

    // Build Linear issue. Fetch session timeline in parallel with title so the
    // Linear ticket lands with the user's last 15 events embedded — Claude can
    // diagnose root cause from the ticket alone, no replay UI needed.
    const sessionId = typeof properties.$session_id === "string" ? properties.$session_id : undefined;
    const timeline = sessionId
      ? await fetchSessionTimeline(sessionId, timestamp)
      : [];

    const title = `[PostHog] ${formatEventTitle(event, properties)}`;
    const description = buildDescription(event, personEmail, personId, timestamp, properties, timeline);
    const priority = inferPriority(event, properties);
    const labelIds = inferLabels(event, properties);

    const linearApiKey = process.env.LINEAR_API_KEY;
    const teamId = process.env.LINEAR_TEAM_ID;

    if (!linearApiKey || !teamId) {
      console.error("PostHog webhook: LINEAR_API_KEY or LINEAR_TEAM_ID not configured");
      return NextResponse.json({ ok: false, error: "Linear not configured" }, { status: 200 });
    }

    // Create Linear issue with Bug label
    let linearRawRes: Response | null = null;
    try {
      linearRawRes = await linearFetch(
        `mutation($title: String!, $description: String!, $teamId: String!, $priority: Int!, $labelIds: [String!]) {
          issueCreate(input: {
            teamId: $teamId,
            title: $title,
            description: $description,
            priority: $priority,
            labelIds: $labelIds
          }) {
            success
            issue { identifier url }
          }
        }`,
        { title, description, teamId, priority, labelIds },
        5000,
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        // We aborted the read, not Linear's work: a timed-out issueCreate has
        // usually still created the issue. Releasing the claim here re-filed
        // the same page on the next alert (VGC-390), so keep it — at worst one
        // genuinely-failed alert waits out the cooldown.
        issueMayExist = true;
        console.warn("PostHog webhook: Linear request timed out — keeping the dedupe claim");
        return NextResponse.json({ ok: false, error: "timeout" }, { status: 200 });
      }
      throw err;
    }

    const linearRes = await linearRawRes.json();

    if (!linearRes.data?.issueCreate?.success) {
      console.error("PostHog webhook: Linear issue creation failed", linearRes);
      return NextResponse.json({ ok: false, error: "Linear creation failed" }, { status: 200 });
    }

    const issue = linearRes.data.issueCreate.issue;
    issueMayExist = true;

    // Notify Discord if a valid webhook is configured. Non-critical: the
    // helper validates the URL, times out, redacts the token in logs and
    // never throws — see src/lib/discord-webhook.ts.
    const discordWebhook = resolveDiscordWebhook("DISCORD_BUILDS_WEBHOOK");
    if (discordWebhook) {
      const severityEmoji = priority <= 2 ? "🔴" : "🟡";
      await postDiscordWebhook(
        discordWebhook,
        {
          embeds: [
            {
              title: `${severityEmoji} PostHog Alert → ${issue.identifier}`,
              description: `**${title}**\n\n[View in Linear](${issue.url})\n\n**Event:** \`${event}\`\n**User:** ${personEmail}\n**Page:** ${toText(properties.$current_url, 500) || "N/A"}`,
              color: priority <= 2 ? 0xef4444 : 0xf9a825,
              footer: { text: "PostHog → Linear auto-triage" },
              timestamp: new Date().toISOString(),
            },
          ],
        },
        3000,
      );
    }

    return NextResponse.json({
      ok: true,
      issue: { identifier: issue.identifier, url: issue.url },
    });
  } catch (e) {
    console.error("PostHog webhook error:", e);
    // Return 200 even on internal errors so PostHog doesn't auto-disable the
    // webhook destination after repeated non-2xx responses.
    return NextResponse.json({ ok: false, error: "internal" }, { status: 200 });
  } finally {
    // Roll back both claim layers together: either can swallow the next alert
    // for work that never landed. The timeout path above sets `issueMayExist`
    // precisely so its claims survive instead.
    if (!issueMayExist) {
      if (fingerprintClaim) recentTickets.delete(fingerprintClaim);
      if (dedupeKey) await cacheDel(dedupeKey);
    }
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatEventTitle(event: string, properties: Record<string, unknown>): string {
  switch (event) {
    case "$exception":
    case "exception": {
      const msg = exceptionMessage(properties, 200) || "Unknown error";
      // Truncate long error messages for the title
      return `Error: ${msg.length > 80 ? msg.slice(0, 77) + "..." : msg}`;
    }
    case "$rageclick":
    case "rageclick": {
      const page = toText(properties.$current_url, 200) || "unknown page";
      // Strip domain for cleaner title
      const path = page.replace(/^https?:\/\/[^/]+/, "") || "/";
      return `Rage clicks on ${path}`;
    }
    case "$dead_click":
    case "dead_click": {
      const deadPage = (toText(properties.$current_url, 200) || "unknown page").replace(/^https?:\/\/[^/]+/, "") || "/";
      return `Dead clicks on ${deadPage}`;
    }
    case "action_alert":
      return toText(properties.alert_name, 200) || "Action alert triggered";
    default:
      return event.replace(/[_$]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

function buildDescription(
  event: string,
  email: string,
  distinctId: string,
  timestamp: string,
  properties: Record<string, unknown>,
  timeline: TimelineEvent[] = [],
): string {
  const url = toText(properties.$current_url ?? properties.url, 500) || "N/A";
  const browser = toText(properties.$browser, 100) || "Unknown";
  const os = toText(properties.$os, 100) || "Unknown";
  const device = toText(properties.$device_type, 100) || "Unknown";
  const sessionId = typeof properties.$session_id === "string" ? properties.$session_id : undefined;

  const lines = [
    "## PostHog Auto-Detected Issue",
    "",
    `| Field | Value |`,
    `|-------|-------|`,
    `| **Event** | \`${event}\` |`,
    `| **User** | ${email} (\`${distinctId}\`) |`,
    `| **Page** | ${url} |`,
    `| **Browser/OS** | ${browser} / ${os} |`,
    `| **Device** | ${device} |`,
    `| **Time** | ${timestamp} |`,
  ];

  // Link to session replay if available
  if (sessionId) {
    const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.posthog.com";
    lines.push("", `> 🎬 [Watch session replay](${posthogHost}/replay/${encodeURIComponent(sessionId.slice(0, 100))})`);
  }

  // Add error details if present
  const errorMessage = exceptionMessage(properties);
  if (errorMessage) {
    lines.push("", "### Error Details", "```", errorMessage);
    const stack = stackTraceText(properties.$exception_stack_trace_raw);
    if (stack) {
      lines.push(stack);
    } else if (properties.$exception_source) {
      lines.push(`Source: ${toText(properties.$exception_source, 500)}`);
    }
    lines.push("```");
  }

  // Embed the last 15 events leading up to the exception. Without this, every
  // ticket required opening the replay UI to understand context. With it, the
  // ticket is fully debuggable from text alone.
  lines.push(...formatTimelineForLinear(timeline));

  // Rage click context
  if (event === "$rageclick" || event === "rageclick") {
    const elements = properties.$elements as Array<Record<string, unknown>> | undefined;
    const selector = toText(properties.$el_text ?? (Array.isArray(elements) ? elements[0]?.text : undefined), 200);
    if (selector) lines.push("", `**Clicked element:** \`${selector}\``);
    lines.push("", "User clicked rapidly on this element — likely frustrated by unresponsive UI or missing feedback.");
  }

  // Add relevant extra properties
  const extras = Object.entries(properties).filter(
    ([k]) => !k.startsWith("$") && !["url", "message", "email"].includes(k)
  );
  if (extras.length > 0) {
    lines.push("", "### Additional Context");
    for (const [key, value] of extras.slice(0, 10)) {
      lines.push(`- **${key.slice(0, 100)}:** ${jsonSnippet(value)}`);
    }
  }

  lines.push("", "---", "*Auto-created by PostHog → Linear integration. Review the session replay to understand the full user experience.*");

  const text = lines.join("\n");
  return text.length > MAX_DESCRIPTION ? `${text.slice(0, MAX_DESCRIPTION)}\n\n…(truncated)` : text;
}

function inferPriority(event: string, properties: Record<string, unknown>): number {
  // Linear priorities: 0=none, 1=urgent, 2=high, 3=medium, 4=low
  if ((properties.severity as string) === "critical") return 1;
  if (event === "$exception" || event === "exception") return 2; // high — JS errors break UX
  if (event === "$rageclick" || event === "rageclick") return 3; // medium — frustrated user
  if (event === "$dead_click" || event === "dead_click") return 4; // low — confusing UI
  if ((properties.severity as string) === "high") return 2;
  return 3; // default medium
}

function inferLabels(event: string, properties: Record<string, unknown>): string[] {
  const labels: string[] = [];

  // Event type → primary label
  if (event === "$exception" || event === "exception") {
    labels.push(LABELS.bug);
  } else if (event === "$rageclick" || event === "rageclick" || event === "$dead_click" || event === "dead_click") {
    labels.push(LABELS.improvement);
  }

  // Platform detection → Web App or Mobile
  const deviceType = toText(properties.$device_type ?? "").toLowerCase();
  const os = toText(properties.$os ?? "").toLowerCase();
  if (deviceType === "mobile" || os === "android" || os === "ios") {
    labels.push(LABELS.mobile);
  } else {
    labels.push(LABELS.webApp);
  }

  // Always tag as analytics-sourced
  labels.push(LABELS.analytics);

  return labels;
}

export function GET() {
  return NextResponse.json(
    { error: "Method not allowed. This endpoint accepts POST requests only." },
    { status: 405, headers: { Allow: "POST" } }
  );
}
