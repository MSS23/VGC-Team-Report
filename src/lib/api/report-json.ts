import { pasteLengthError } from "@/lib/sharing/paste-limit";
import { NextResponse } from "next/server";

/**
 * The JSON of a report for `shares.data` and `share_versions.data`. Every route
 * that writes one of them must get it here, so no route can store a team or
 * opponent paste over the limit. Reading older, longer reports is not limited.
 *   const stored = reportJson(state);
 *   if ("error" in stored) return stored.error;
 */
export function reportJson(report: unknown): { json: string } | { error: NextResponse } {
  const error = pasteLengthError(report);
  return error ? { error: NextResponse.json({ error }, { status: 400 }) } : { json: JSON.stringify(report) };
}
