"use client";

import { useEffect } from "react";
import { applyRandomAccent } from "@/lib/utils/random-accent";

/**
 * Apply a random accent palette in a post-mount effect, with no cleanup —
 * the same `useEffect(() => { applyRandomAccent(); }, [...])` every page had
 * inline. Call it with no arguments for the usual one-shot roll. Pass a value
 * only when a *change* in it should deliberately re-roll the palette, e.g.
 * `useRandomAccent(name)` on the creator profile, where navigating between
 * creators keeps the component mounted. The number of arguments must stay
 * fixed per call site, as with any dependency list.
 *
 * Never pass something that merely resolves later. `useRandomAccent(posthog)`
 * re-rolled the palette when the deferred PostHog import landed — a visible
 * colour flash a moment after load (VGC-366).
 */
export function useRandomAccent(...rerunOn: unknown[]): void {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- rerunOn IS the caller's dependency list
  useEffect(() => { applyRandomAccent(); }, rerunOn);
}
