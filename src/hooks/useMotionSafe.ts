"use client";

import { useCallback } from "react";
import { useReducedMotion, type MotionProps } from "motion/react";

/**
 * One shared `prefers-reduced-motion` gate for every `motion/react` call site
 * (VGC-366). CLAUDE.md's UI standards require reduced motion to be respected,
 * and the `@media (prefers-reduced-motion: reduce)` block in globals.css only
 * neutralises CSS animations and transitions — motion drives inline styles
 * from its own animation loop, so it sails straight past that block.
 *
 * Wrap the animation props instead of hand-rolling a ternary per element:
 *
 * ```tsx
 * const motionSafe = useMotionSafe();
 * <motion.div {...motionSafe({
 *   initial: { opacity: 0, y: 12 },
 *   animate: { opacity: 1, y: 0 },
 *   transition: { duration: 0.4 },
 * })} />
 * ```
 *
 * Normally the props pass through untouched. When the user has asked for less
 * motion, the element starts in its FINAL state (`initial` — and `exit`, where
 * the call site had one — become the `animate` target) with a zero-length
 * transition, so the content is simply *there*: no slide, scale, spring,
 * width sweep or stagger, and nothing that only becomes visible once an
 * animation has run. Variant labels work the same way (`initial: "hidden"`
 * with `animate: "visible"` collapses to "visible"), and children inherit
 * that resolved state through normal variant propagation — so a stagger
 * container only needs wrapping at the container.
 *
 * `useReducedMotion` reads the media query once, at mount, so the returned
 * function is stable for the life of the component.
 */
export function useMotionSafe(): <T extends MotionProps>(props: T) => T {
  const shouldReduceMotion = useReducedMotion();

  return useCallback(
    <T extends MotionProps>(props: T): T => {
      if (!shouldReduceMotion) return props;
      const reduced: MotionProps = {
        ...props,
        initial: props.animate as MotionProps["initial"],
        transition: { duration: 0 },
      };
      // Only when the call site animates on exit: an `exit` identical to
      // `animate` unmounts instantly, where adding one where there was none
      // would change how AnimatePresence treats the element.
      if (props.exit !== undefined) {
        reduced.exit = props.animate as MotionProps["exit"];
      }
      return reduced as T;
    },
    [shouldReduceMotion]
  );
}
