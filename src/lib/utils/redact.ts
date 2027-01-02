/**
 * Redaction helpers for values that end up in Vercel logs.
 *
 * Vercel logs are retained and broadly readable within the project, so an
 * email address written to one is personal data sitting in a shared place
 * (VGC-412). Route and library code therefore never logs a raw address: it
 * logs a stable user id where it has one, and otherwise pipes the value
 * through here first.
 *
 * Siblings elsewhere in the codebase, kept local to their own domain:
 *   - `redactWebhookUrl` in @/lib/discord-webhook — hides the token half of a
 *     Discord webhook URL.
 *   - `redactPasteFields` in @/lib/sharing/redact-paste — strips private
 *     fields out of a shared Showdown paste.
 */

/**
 * Local part + domain of an address, loose on purpose: this runs over
 * arbitrary upstream text, where catching one address too many is cheap and
 * missing one is the bug. The local part takes every character that is legal
 * without quotes, so `to=someone@example.com` is masked from the `t`.
 */
const EMAIL = /([^\s@<>()[\]{}"'`,:;=\\][^\s@<>()[\]",:;\\]*)@((?:[\p{L}\p{M}\p{N}-]+\.)+[\p{L}\p{M}\p{N}-]{2,})/u;
const EMAIL_GLOBAL = new RegExp(EMAIL.source, "gu");

/** The same shape, anchored, for "is this one bare address?". */
const EMAIL_EXACT = new RegExp(`^${EMAIL.source}$`, "u");

/** `someone` + `example.com` → `s***@example.com`. */
function mask(local: string, domain: string): string {
  // A one-character local part is masked whole — `s***@example.com` would be
  // the address itself.
  const head = local.length > 1 ? local[0] : "";
  return `${head}***@${domain}`;
}

/**
 * Mask one email address for a log line, keeping the domain for debuggability:
 * `someone@example.com` → `s***@example.com`.
 *
 * Null-safe, and deliberately conservative: anything that is not recognisably
 * a single bare address comes back as `<redacted>` rather than being echoed,
 * so a caller cannot leak a payload by passing the wrong field. Prefer logging
 * a stable user id over a masked address whenever the call site has one.
 */
export function redactEmail(value: string | null | undefined): string {
  if (value === null || value === undefined) return "<none>";
  const trimmed = value.trim();
  if (trimmed === "") return "<none>";
  const m = EMAIL_EXACT.exec(trimmed);
  if (!m) return "<redacted>";
  return mask(m[1], m[2]);
}

/**
 * Mask every email address inside a block of free text, leaving the rest of it
 * intact. For upstream responses and error messages that may quote the
 * recipient — a Resend validation error echoes the `to` address, for example.
 */
export function redactEmails(text: string | null | undefined): string {
  if (!text) return "";
  return text.replace(EMAIL_GLOBAL, (_full, local: string, domain: string) => mask(local, domain));
}

/**
 * A caught error reduced to something safe to log: `name: message` with any
 * addresses in the message masked, or the bare type for a non-Error throw.
 *
 * Same intent as the Linear webhook handler logging only `e.name` so a
 * `JSON.parse` message cannot quote the payload, but it keeps the message,
 * which is usually the only useful part.
 */
export function redactErrorMessage(e: unknown): string {
  if (e instanceof Error) {
    const message = redactEmails(e.message);
    return message ? `${e.name}: ${message}` : e.name;
  }
  return typeof e;
}
