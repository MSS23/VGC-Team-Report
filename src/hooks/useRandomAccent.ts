"use client";

import { useEffect } from "react";
import { applyRandomAccent } from "@/lib/utils/random-accent";

/**
 * Apply a random accent palette in a post-mount effect, with no cleanup —
 * the same `useEffect(() => { applyRandomAccent(); }, [...])` every page had
 * inline. Pass values to re-roll the palette whenever one changes, for pages
 * whose effect listed them (e.g. `useRandomAccent(name)` on a creator page,
 * where a different creator should get a different accent). The number of
 * arguments must stay fixed per call site, as with any dependency list.
 *
 * Never pass a deferred/lazily-resolved value such as `posthog`: its identity
 * changes once it resolves, which re-rolls the palette and flashes a new
 * accent colour shortly after load (VGC-366).
 */
export function useRandomAccent(...rerunOn: unknown[]): void {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- rerunOn IS the caller's dependency list
  useEffect(() => { applyRandomAccent(); }, rerunOn);
}
