# Discord notification — run 30-11-26

**Delivered: HTTP 204** to channel `1487202217298493493` (#builds, "VGC Team Report
Build") via `DISCORD_BUILDS_WEBHOOK`. Method 1 (webhook); the bot-token fallback
was not needed (`DISCORD_BOT_TOKEN` is not in this container anyway).

## Root cause of the first failure — worth fixing in `linear.sh` for future runs

The first POST attempt returned **403 with Cloudflare `error code: 1010`**, which
reads like an auth or permissions failure but is not. 1010 is Cloudflare's
browser-integrity rejection, triggered by the **User-Agent**.

- A plain `urllib.request` POST sends `User-Agent: Python-urllib/3.x` → **403 / 1010**.
- The same payload with `User-Agent: VGC-Team-Report-Swarm/1.0` → **204**.

Note the earlier reachability probe (a `curl` GET on the webhook URL, which
returns the webhook's metadata and posts nothing) returned **200**, because
curl sends its own UA. So reachability looked fine and only the real POST failed
— a misleading combination if the UA cause is not known.

**Recommendation:** any Discord POST helper should set an explicit, generic
User-Agent. `discord_notify_build()` in `.claude/scripts/linear.sh` uses `curl`,
so it is already safe; a Python or fetch-based path is not. Diagnosing this as
"webhook revoked" or "wrong channel" would waste a whole run.

Nothing about the webhook URL, the channel id or the credentials was wrong.
