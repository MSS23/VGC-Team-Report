# Discord notification — 21-12-26: first attempt FAILED, retry SUCCEEDED

**Final status: ✅ delivered** to channel `1487202217298493493` (message id `1584386945927217245`).

## Container quirk worth knowing for future runs

Posting the webhook with **Python `urllib.request`** returned:

```
HTTP Error 403: Forbidden
error code: 1010
```

Cloudflare error **1010** is a user-agent block — Discord sits behind Cloudflare, which
rejects `Python-urllib/3.x` outright. This is not a credential problem: a `GET` on the same
webhook URL during preflight returned 200 and correctly reported
`channel_id: 1487202217298493493`.

**Retrying the identical payload with `curl` succeeded immediately (HTTP 200).**

### Guidance

Use `curl` for Discord from this container, as `.claude/scripts/linear.sh` already does.
If a script must post from Python, set an explicit non-default `User-Agent` header. Do not
interpret a 1010 as a missing or revoked webhook.

(The payload originally saved here has been replaced by this note now that delivery
succeeded; the message is live in #builds.)
