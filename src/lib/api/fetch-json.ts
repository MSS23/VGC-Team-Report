/**
 * Outbound mirror of `readJsonBody` (./json-body.ts).
 *
 * `readJsonBody` exists because `request.json()` is typed `any`, so an inbound
 * route body reaches a typed slot with no diagnostic. It fixes that by handing
 * back `unknown`, which forces the caller to validate. `Response.json()` is
 * typed `any` for exactly the same reason, and until this module there was no
 * equivalent for the responses we *fetch* — so every call site re-decided, and
 * most decided wrong (see `.swarm/c2-typescript-21-12-26.md`, §2).
 *
 * The rule here is the same as the inbound one: nothing typed is produced
 * without a validator having said yes. Every failure mode — the request not
 * completing, a non-OK status, a body that is not JSON, a body of the wrong
 * shape, or a validator that throws — returns `{ error }` and never a `data`,
 * so a caller that checks `"error" in result` cannot be handed a value that
 * was not validated.
 *
 * Deliberately takes a validator *function*, not a zod schema: the share
 * schemas are loaded with `await import()` to keep ~63 kB gzip of zod out of
 * the eager homepage bundle (VGC-256), so the validator has to be allowed to
 * be async. `parseFetchedShareState` is the canonical one.
 */

/**
 * Narrows an untrusted body to `T`, or returns `null`/`undefined` to reject it.
 *
 * `T` must not itself be nullish — a nullish return is read as a rejection.
 */
export type JsonValidator<T> = (raw: unknown) => T | null | undefined | Promise<T | null | undefined>;

export type FetchJsonErrorReason =
  /** The request never completed (offline, aborted, DNS, CORS). */
  | "network"
  /** The server answered with a non-OK status. */
  | "http"
  /** The body was not parseable JSON. */
  | "invalid-json"
  /** The body parsed but the validator rejected it, or threw. */
  | "invalid-shape";

export interface FetchJsonError {
  reason: FetchJsonErrorReason;
  /** Human-readable; safe to surface in UI. */
  message: string;
  /** HTTP status, or `null` when the request never completed. */
  status: number | null;
}

export type FetchJsonResult<T> = { data: T } | { error: FetchJsonError };

/**
 * Reads a fetched response's JSON body as `unknown`. The direct mirror of
 * `readJsonBody`: a malformed or empty body yields an error value instead of
 * throwing past the caller's error handling.
 *
 *   const parsed = await readJsonResponse(res);
 *   if ("error" in parsed) return;
 *   const validated = await parseFetchedShareState(parsed.body);
 */
export async function readJsonResponse(
  res: Response,
): Promise<{ body: unknown } | { error: FetchJsonError }> {
  try {
    const body: unknown = await res.json();
    return { body };
  } catch {
    return {
      error: { reason: "invalid-json", message: "Invalid JSON response", status: res.status },
    };
  }
}

/**
 * Fetches `input` and returns a validated body, or an error describing which
 * boundary failed. Never throws.
 */
export async function fetchJson<T>(
  input: RequestInfo | URL,
  validate: JsonValidator<T>,
  init?: RequestInit,
): Promise<FetchJsonResult<T>> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch (e) {
    return {
      error: {
        reason: "network",
        message: e instanceof Error && e.message ? e.message : "Network error",
        status: null,
      },
    };
  }

  if (!res.ok) {
    return {
      error: { reason: "http", message: `Request failed (${res.status})`, status: res.status },
    };
  }

  const parsed = await readJsonResponse(res);
  if ("error" in parsed) return parsed;

  // A validator that throws (e.g. a lazily imported schema chunk that fails to
  // load) must fail closed like a rejection, not escape as an exception that
  // some outer catch turns into a generic "network" message.
  let validated: T | null | undefined;
  try {
    validated = await validate(parsed.body);
  } catch {
    validated = null;
  }
  if (validated === null || validated === undefined) {
    return {
      error: { reason: "invalid-shape", message: "Unexpected response shape", status: res.status },
    };
  }

  return { data: validated };
}
