import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { readJsonBody } from "@/lib/api/json-body";
import { postDiscordWebhook, resolveDiscordWebhook } from "@/lib/discord-webhook";
import { LINEAR_LABEL_IDS as LABELS, linearFetch } from "@/lib/linear";

export const dynamic = "force-dynamic";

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
    const time = e.timestamp ? new Date(e.timestamp).toISOString().slice(11, 19) : "?";
    const detail = summariseEvent(e);
    lines.push(`| \`${time}\` | \`${e.event}\` | ${detail} |`);
  }
  return lines;
}

function summariseEvent(e: TimelineEvent): string {
  const p = e.properties;
  const path = (() => {
    const url = String(p.$current_url ?? "");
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
      const action = String(p.$event_type ?? "interaction");
      const text = String(p.$el_text ?? "").trim().slice(0, 60);
      return text ? `${action} on "${text}"` : action;
    }
    case "$rageclick": {
      const text = String(p.$el_text ?? "").trim().slice(0, 60);
      return text ? `Rage-clicked "${text}"` : "Rage click";
    }
    case "$exception":
      return `\u26A0 ${String(p.$exception_message ?? p.message ?? "Error")}`.slice(0, 100);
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
 */

// ── Deduplication ────────────────────────────────────────────────────────────
// In-memory cache of recently created tickets (fingerprint → timestamp).
// Serverless functions may cold-start, so this is best-effort — prevents
// rapid-fire duplicates within a single instance lifetime.
const recentTickets = new Map<string, number>();
const DEDUP_WINDOW_MS = 60 * 60 * 1000; // 1 hour

function getFingerprint(event: string, properties: Record<string, unknown>): string {
  if (event === "$exception" || event === "exception") {
    const msg = String(properties.$exception_message ?? properties.message ?? "");
    const source = String(properties.$exception_source ?? properties.$current_url ?? "");
    return `exc:${msg.slice(0, 100)}:${source}`;
  }
  if (event === "$rageclick" || event === "rageclick") {
    return `rage:${String(properties.$current_url ?? "")}`;
  }
  return `evt:${event}:${String(properties.$current_url ?? "")}`;
}

// ── Request body ─────────────────────────────────────────────────────────────
// PostHog sends a different payload shape per trigger (Action webhooks,
// Destinations, alerts) and this endpoint must keep acknowledging the shapes it
// doesn't recognise rather than rejecting them — a run of non-2xx responses
// makes PostHog auto-disable the destination. So the schema is deliberately
// tolerant and only pins the few fields the handler reads: every field is
// optional, unknown keys pass through, and a field of the wrong type degrades
// to `undefined` via `.catch()` instead of failing the whole delivery. It
// exists to stop `any` flowing into the `string` / `Record` helpers below, not
// to filter events.
const optionalString = z.string().optional().catch(undefined);
const propertyBag = z.record(z.string(), z.unknown()).optional().catch(undefined);

const PostHogWebhookBody = z
  .object({
    event: optionalString,
    timestamp: optionalString,
    person: z
      .looseObject({
        distinct_id: optionalString,
        properties: z.looseObject({ email: optionalString }).optional().catch(undefined),
      })
      .optional()
      .catch(undefined),
    properties: propertyBag,
    // Alert-style deliveries nest the event under `data`, which doubles as the
    // property bag when there is no top-level `properties`.
    data: z.looseObject({ event_name: optionalString }).optional().catch(undefined),
  })
  .loose();

type PostHogWebhookBody = z.infer<typeof PostHogWebhookBody>;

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

export async function POST(request: Request) {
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

    const read = await readJsonBody(request);
    // readJsonBody answers 400, but PostHog auto-disables a destination after
    // repeated non-2xx responses, so an unreadable body keeps this route's
    // existing 200 { ok: false } shape.
    if ("error" in read) {
      console.error("PostHog webhook error: body was not valid JSON");
      return NextResponse.json({ ok: false, error: "internal" }, { status: 200 });
    }

    // PostHog webhook payload varies by trigger type. An unrecognised shape
    // parses to `{}` and is still acknowledged below, as before.
    const parsed = PostHogWebhookBody.safeParse(read.body);
    const body: PostHogWebhookBody = parsed.success ? parsed.data : {};

    const event = body.event ?? body.data?.event_name ?? "unknown_event";
    const personEmail = body.person?.properties?.email ?? "anonymous";
    const personId = body.person?.distinct_id ?? "unknown";
    const timestamp = body.timestamp ?? new Date().toISOString();
    const properties = body.properties ?? body.data ?? {};

    // Deduplicate — skip if we already created a ticket for this error recently
    const fingerprint = getFingerprint(event, properties);
    if (isDuplicate(fingerprint)) {
      return NextResponse.json({ ok: true, skipped: true, reason: "duplicate within dedup window" });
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
        console.warn("PostHog webhook: Linear request timed out");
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
              description: `**${title}**\n\n[View in Linear](${issue.url})\n\n**Event:** \`${event}\`\n**User:** ${personEmail}\n**Page:** ${properties.$current_url ?? "N/A"}`,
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
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatEventTitle(event: string, properties: Record<string, unknown>): string {
  switch (event) {
    case "$exception":
    case "exception": {
      const msg = String(properties.$exception_message ?? properties.message ?? "Unknown error");
      // Truncate long error messages for the title
      return `Error: ${msg.length > 80 ? msg.slice(0, 77) + "..." : msg}`;
    }
    case "$rageclick":
    case "rageclick": {
      const page = String(properties.$current_url ?? "unknown page");
      // Strip domain for cleaner title
      const path = page.replace(/^https?:\/\/[^/]+/, "") || "/";
      return `Rage clicks on ${path}`;
    }
    case "$dead_click":
    case "dead_click": {
      const deadPage = String(properties.$current_url ?? "unknown page").replace(/^https?:\/\/[^/]+/, "") || "/";
      return `Dead clicks on ${deadPage}`;
    }
    case "action_alert":
      return (properties.alert_name as string) ?? "Action alert triggered";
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
  const url = properties.$current_url ?? properties.url ?? "N/A";
  const browser = properties.$browser ?? "Unknown";
  const os = properties.$os ?? "Unknown";
  const device = properties.$device_type ?? "Unknown";
  const sessionId = properties.$session_id as string | undefined;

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
    lines.push("", `> 🎬 [Watch session replay](${posthogHost}/replay/${sessionId})`);
  }

  // Add error details if present
  if (properties.$exception_message || properties.message) {
    lines.push("", "### Error Details", "```", String(properties.$exception_message ?? properties.message));
    if (properties.$exception_stack_trace_raw) {
      lines.push(String(properties.$exception_stack_trace_raw));
    } else if (properties.$exception_source) {
      lines.push(`Source: ${properties.$exception_source}`);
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
    const selector = properties.$el_text ?? elements?.[0]?.text;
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
      lines.push(`- **${key}:** ${JSON.stringify(value)}`);
    }
  }

  lines.push("", "---", "*Auto-created by PostHog → Linear integration. Review the session replay to understand the full user experience.*");

  return lines.join("\n");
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
  const deviceType = String(properties.$device_type ?? "").toLowerCase();
  const os = String(properties.$os ?? "").toLowerCase();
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
