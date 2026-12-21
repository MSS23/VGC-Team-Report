import { parseFetchedShareState } from "@/hooks/useShareUrl";
import type { ShareableState } from "@/lib/sharing/url-codec";

/** A validated `GET /api/share/{id}/versions/{n}` body. */
export interface VersionSnapshot {
  data: ShareableState;
  editorName: string | null;
}

/**
 * Validator for the version-compare fetch, used with `fetchJson`.
 *
 * This is the third `ShareableState`-from-network path in the app. It was the
 * one that still read `await res.json() as { data: ShareableState }` while the
 * other two validated, even though the snapshot comes out of the same
 * `share_versions.data` jsonb column — so any shape drift crashed the
 * version-compare modal inside `computeVersionDiff`'s render pass.
 *
 * Reuses `parseFetchedShareState` (and therefore `ShareableStateSchema`)
 * rather than declaring a second schema, so the three paths cannot drift
 * apart. Returns `null` to reject, which `fetchJson` reports as
 * `reason: "invalid-shape"`.
 */
export async function parseVersionSnapshot(raw: unknown): Promise<VersionSnapshot | null> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { data, editorName } = raw as { data?: unknown; editorName?: unknown };

  const state = await parseFetchedShareState(data);
  if (!state) return null;

  // `editorName` is nullable in the column and optional in the response; any
  // other type is drift and is normalised away rather than rendered.
  return { data: state, editorName: typeof editorName === "string" ? editorName : null };
}
