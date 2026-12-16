import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { apiGuard } from "@/lib/security/api-guard";
import { linearFetch } from "@/lib/linear";
import nacl from "tweetnacl";

const DISCORD_PUBLIC_KEY = "44b2cb02932ad5b5eae681352246314ffb23ecd299c2490d7875d5883e5596ae";

/**
 * How far the signed timestamp may be from now before the interaction is
 * dropped. Discord expects an interaction response within 3 seconds, so a
 * genuine request is always seconds old; 60s is purely slack for clock skew
 * between Vercel and Discord (and matches the window the Linear webhook uses).
 */
const SIGNATURE_MAX_AGE_MS = 60_000;

// Discord interaction types
const PING = 1;
const APPLICATION_COMMAND = 2;
// Response types
const PONG = 1;
const CHANNEL_MESSAGE = 4;

function getTeamId() {
  return process.env.LINEAR_TEAM_ID ?? "";
}

async function linearQuery(query: string, variables?: Record<string, unknown>) {
  const res = await linearFetch(query, variables, 10000);
  return res.json();
}

// Discord user/role IDs allowed to run mutating commands (approve/reject).
// Comma-separated list of Discord snowflake IDs in DISCORD_ADMIN_USER_IDS
// (user IDs) and/or DISCORD_ADMIN_ROLE_IDS (role IDs). An invoker is
// authorized if their user ID is in the user allowlist OR they hold any role
// in the role allowlist.
function parseIdList(value: string | undefined): Set<string> {
  return new Set((value ?? "").split(",").map((s) => s.trim()).filter(Boolean));
}

/**
 * Whether the interaction invoker may run state-changing commands.
 * Signature verification proves the request came from Discord, but not who
 * invoked the command — so we gate mutations on an explicit allowlist.
 */
function isAuthorizedInvoker(body: {
  member?: { user?: { id?: string }; roles?: string[] };
  user?: { id?: string };
}): boolean {
  const allowedUsers = parseIdList(process.env.DISCORD_ADMIN_USER_IDS);
  const allowedRoles = parseIdList(process.env.DISCORD_ADMIN_ROLE_IDS);

  // Fail closed: if no allowlist is configured, no one is authorized to mutate.
  if (allowedUsers.size === 0 && allowedRoles.size === 0) return false;

  // In guilds the invoker is body.member.user; in DMs it's body.user.
  const userId = body.member?.user?.id ?? body.user?.id;
  if (userId && allowedUsers.has(userId)) return true;

  const roles = body.member?.roles ?? [];
  return roles.some((r) => allowedRoles.has(r));
}

// Commands that change Linear/pipeline state require an authorized invoker.
const MUTATING_COMMANDS = new Set(["approve", "reject"]);

/**
 * POST /api/discord — Discord interaction endpoint
 * Handles slash commands from the VGC Team Report bot.
 */
export async function POST(request: NextRequest) {
  // Rate limit. src/proxy.ts excludes /api/discord from the middleware (both
  // in the matcher and with an early return), so this route gets no bot
  // detection, CORS or CSRF and must carry its own limit: otherwise a flood
  // burns an Ed25519 verification per request, and a command burns
  // Linear/Postgres round trips. Same apiGuard pattern as the other public
  // routes: Upstash when UPSTASH_REDIS_REST_* are set, falling back to the
  // in-memory window otherwise, so the route still works with no Upstash env
  // vars configured. 60/min per IP is far above real slash-command traffic
  // from Discord's interaction gateways.
  const guard = await apiGuard(request, { rateLimit: { key: "discord-interactions", max: 60 } });
  if (guard) return guard;

  // Ed25519 signature verification (required by Discord)
  const signature = request.headers.get("x-signature-ed25519");
  const timestamp = request.headers.get("x-signature-timestamp");
  const rawBody = await request.text();

  if (!signature || !timestamp) {
    return NextResponse.json({ error: "Missing signature" }, { status: 401 });
  }

  const isValid = nacl.sign.detached.verify(
    new TextEncoder().encode(timestamp + rawBody),
    hexToUint8(signature),
    hexToUint8(DISCORD_PUBLIC_KEY),
  );

  if (!isValid) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  // Replay protection: Discord signs `timestamp + body`, so a captured
  // interaction stays validly signed forever. Without a freshness check a
  // recorded `approve`/`reject` could be replayed indefinitely, moving Linear
  // issues each time. We refuse to ACT on anything outside the window —
  // dropping the event before command dispatch is what enforces this, not the
  // status code.
  //
  // Unlike the Linear webhook (which answers a stale payload with 200 because
  // Linear retries a failed delivery, replays the ORIGINAL timestamp, and
  // auto-disables a webhook that keeps failing), Discord does not retry
  // interaction deliveries: a non-2xx only surfaces "the application did not
  // respond" to the invoker, and Discord's endpoint validation actually
  // expects 401 for a request that fails verification. There is no retry loop
  // to poison here, so a stale signature gets the same 401 as a bad one and
  // tells a replayer nothing extra.
  const signedAtMs = Number(timestamp) * 1000;
  if (!Number.isFinite(signedAtMs) || Math.abs(Date.now() - signedAtMs) > SIGNATURE_MAX_AGE_MS) {
    return NextResponse.json({ error: "Stale signature" }, { status: 401 });
  }

  const body = JSON.parse(rawBody);

  // Handle Discord ping (required for registering the endpoint)
  if (body.type === PING) {
    return NextResponse.json({ type: PONG });
  }

  if (body.type !== APPLICATION_COMMAND) {
    return NextResponse.json({ type: PONG });
  }

  const command = body.data?.name;
  const options = body.data?.options ?? [];
  const getOption = (name: string) => options.find((o: { name: string }) => o.name === name)?.value as string | undefined;

  // Signature verification proves the request is from Discord, not WHO invoked
  // it. Mutating commands (approve/reject) drive the autonomous-build pipeline,
  // so restrict them to an allowlist of admin user/role IDs. Reject with an
  // ephemeral (flags: 64) message so only the invoker sees it.
  if (MUTATING_COMMANDS.has(command) && !isAuthorizedInvoker(body)) {
    return NextResponse.json({
      type: CHANNEL_MESSAGE,
      data: {
        content: "You are not authorized to run this command.",
        flags: 64,
      },
    });
  }

  try {
    if (command === "summary") {
      const sql = getDb();
      const stats = await sql`
        SELECT
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE type = 'bug') as bugs,
          COUNT(*) FILTER (WHERE type = 'feature') as features,
          COUNT(*) FILTER (WHERE type = 'improvement') as improvements
        FROM feedback WHERE created_at > NOW() - INTERVAL '7 days'
      `;
      const openBugs = await sql`SELECT COUNT(*) as c FROM feedback WHERE type = 'bug' AND status = 'new'`;

      const s = stats[0];
      const lines = [
        `**This week:** ${s.total} new submissions`,
        `> 💡 Features: **${s.features}** | 🐛 Bugs: **${s.bugs}** | ⚡ Improvements: **${s.improvements}**`,
        `> 🐛 Open bugs: **${openBugs[0].c}**`,
      ];

      return NextResponse.json({
        type: CHANNEL_MESSAGE,
        data: {
          embeds: [{
            title: "📊 Weekly Summary",
            description: lines.join("\n"),
            color: 0xe11d48,
            footer: { text: "Last 7 days" },
            timestamp: new Date().toISOString(),
          }],
        },
      });
    }

    if (command === "popular") {
      const sql = getDb();
      const popular = await sql`
        SELECT title, COUNT(*) as count FROM feedback
        WHERE type = 'feature' AND created_at > NOW() - INTERVAL '90 days'
        GROUP BY title ORDER BY count DESC LIMIT 10
      `;
      const lines = popular.length > 0
        ? popular.map((r, i) => `${i + 1}. **${r.title}** — ${r.count}x`).join("\n")
        : "No feature requests yet.";

      return NextResponse.json({
        type: CHANNEL_MESSAGE,
        data: {
          embeds: [{
            title: "🔥 Most Requested Features",
            description: lines,
            color: 0x10b981,
            footer: { text: "Last 90 days" },
          }],
        },
      });
    }

    if (command === "bugs") {
      const sql = getDb();
      const bugs = await sql`
        SELECT title, submitter_name, created_at FROM feedback
        WHERE type = 'bug' AND status = 'new' ORDER BY created_at DESC LIMIT 10
      `;
      const lines = bugs.length > 0
        ? bugs.map((r) => {
            const date = new Date(r.created_at as string).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
            return `🐛 **${r.title}** — ${r.submitter_name ?? "Unknown"} (${date})`;
          }).join("\n")
        : "No open bugs! 🎉";

      return NextResponse.json({
        type: CHANNEL_MESSAGE,
        data: {
          embeds: [{
            title: "🐛 Open Bugs",
            description: lines,
            color: 0xef4444,
            footer: { text: `${bugs.length} open` },
          }],
        },
      });
    }

    if (command === "status") {
      const issueId = getOption("issue")?.toUpperCase();
      if (!issueId) {
        return NextResponse.json({ type: CHANNEL_MESSAGE, data: { content: "Provide an issue ID (e.g., VGC-10)" } });
      }

      const result = await linearQuery(
        `query($issueId: String!) {
          issue(id: $issueId) { identifier title description priority state { name } labels { nodes { name } } project { name } url }
        }`,
        { issueId },
      );

      // Try by identifier if direct ID fails
      let issue = result.data?.issue;
      if (!issue) {
        const searchResult = await linearQuery(
          `query($teamId: String!, $issueNum: Float!) {
            team(id: $teamId) {
              issues(filter: { number: { eq: $issueNum } }, first: 1) {
                nodes { identifier title description priority state { name } labels { nodes { name } } project { name } url }
              }
            }
          }`,
          { teamId: getTeamId(), issueNum: parseInt(issueId.replace(/\D/g, "")) || 0 },
        );
        issue = searchResult.data?.team?.issues?.nodes?.[0];
      }

      if (!issue) {
        return NextResponse.json({ type: CHANNEL_MESSAGE, data: { content: `Issue ${issueId} not found.` } });
      }

      const priMap: Record<number, string> = { 1: "🔴 Urgent", 2: "🟠 High", 3: "🟡 Normal", 4: "⚪ Low" };
      const labels = issue.labels?.nodes?.map((l: { name: string }) => l.name).join(", ") || "None";

      return NextResponse.json({
        type: CHANNEL_MESSAGE,
        data: {
          embeds: [{
            title: `${issue.identifier}: ${issue.title}`,
            description: issue.description?.slice(0, 500) || "No description",
            color: 0x6366f1,
            fields: [
              { name: "Status", value: issue.state?.name ?? "Unknown", inline: true },
              { name: "Priority", value: priMap[issue.priority] ?? "None", inline: true },
              { name: "Labels", value: labels, inline: true },
              { name: "Project", value: issue.project?.name ?? "None", inline: true },
            ],
            url: issue.url,
            footer: { text: "Linear" },
          }],
        },
      });
    }

    if (command === "approve") {
      const issueId = getOption("issue")?.toUpperCase();
      if (!issueId) {
        return NextResponse.json({ type: CHANNEL_MESSAGE, data: { content: "Provide an issue ID (e.g., VGC-10)" } });
      }

      // Get Todo state ID and find the issue
      const teamData = await linearQuery(
        `query($teamId: String!, $issueNum: Float!) {
          team(id: $teamId) {
            states { nodes { id name type } }
            issues(filter: { number: { eq: $issueNum } }, first: 1) {
              nodes { id identifier title state { name } }
            }
          }
        }`,
        { teamId: getTeamId(), issueNum: parseInt(issueId.replace(/\D/g, "")) || 0 },
      );

      const todoState = teamData.data?.team?.states?.nodes?.find((s: { type: string }) => s.type === "unstarted");
      const issue = teamData.data?.team?.issues?.nodes?.[0];

      if (!issue) {
        return NextResponse.json({ type: CHANNEL_MESSAGE, data: { content: `Issue ${issueId} not found.` } });
      }
      if (!todoState) {
        return NextResponse.json({ type: CHANNEL_MESSAGE, data: { content: "Could not find Todo state." } });
      }

      await linearQuery(
        `mutation($issueId: String!, $stateId: String!) { issueUpdate(id: $issueId, input: { stateId: $stateId }) { issue { identifier state { name } } } }`,
        { issueId: issue.id, stateId: todoState.id },
      );

      return NextResponse.json({
        type: CHANNEL_MESSAGE,
        data: {
          embeds: [{
            title: `✅ Approved: ${issue.identifier}`,
            description: `**${issue.title}**\n\nMoved to **Todo**. The autonomous builder will pick this up when enabled.`,
            color: 0x10b981,
          }],
        },
      });
    }

    if (command === "reject") {
      const issueId = getOption("issue")?.toUpperCase();
      const reason = getOption("reason") ?? "No reason provided";
      if (!issueId) {
        return NextResponse.json({ type: CHANNEL_MESSAGE, data: { content: "Provide an issue ID (e.g., VGC-10)" } });
      }

      const teamData = await linearQuery(
        `query($teamId: String!, $issueNum: Float!) {
          team(id: $teamId) {
            states { nodes { id name type } }
            issues(filter: { number: { eq: $issueNum } }, first: 1) {
              nodes { id identifier title }
            }
          }
        }`,
        { teamId: getTeamId(), issueNum: parseInt(issueId.replace(/\D/g, "")) || 0 },
      );

      const wontDoState = teamData.data?.team?.states?.nodes?.find((s: { name: string }) => s.name === "Won't Do");
      const issue = teamData.data?.team?.issues?.nodes?.[0];

      if (!issue || !wontDoState) {
        return NextResponse.json({ type: CHANNEL_MESSAGE, data: { content: `Issue ${issueId} not found or missing state.` } });
      }

      await linearQuery(
        `mutation($issueId: String!, $stateId: String!) { issueUpdate(id: $issueId, input: { stateId: $stateId }) { issue { identifier } } }`,
        { issueId: issue.id, stateId: wontDoState.id },
      );
      await linearQuery(
        `mutation($issueId: String!, $body: String!) { commentCreate(input: { issueId: $issueId, body: $body }) { comment { id } } }`,
        { issueId: issue.id, body: `Rejected via Discord: ${reason}` },
      );

      return NextResponse.json({
        type: CHANNEL_MESSAGE,
        data: {
          embeds: [{
            title: `❌ Rejected: ${issue.identifier}`,
            description: `**${issue.title}**\n\nMoved to **Won't Do**.\nReason: ${reason}`,
            color: 0xef4444,
          }],
        },
      });
    }

    return NextResponse.json({ type: CHANNEL_MESSAGE, data: { content: "Unknown command." } });
  } catch (e) {
    console.error("Discord interaction error:", e);
    return NextResponse.json({ type: CHANNEL_MESSAGE, data: { content: "Something went wrong. Check the logs." } });
  }
}

function hexToUint8(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}
