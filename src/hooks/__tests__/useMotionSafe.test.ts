// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useMotionSafe } from "@/hooks/useMotionSafe";
import { renderHook } from "./render-hook";

const { useReducedMotion } = vi.hoisted(() => ({ useReducedMotion: vi.fn() }));
vi.mock("motion/react", () => ({ useReducedMotion }));

beforeEach(() => useReducedMotion.mockReset());

describe("useMotionSafe", () => {
  it("passes the props straight through when motion is fine", () => {
    useReducedMotion.mockReturnValue(false);
    const props = {
      initial: { opacity: 0, y: 12 },
      animate: { opacity: 1, y: 0 },
      transition: { duration: 0.4 },
    };
    expect(renderHook(() => useMotionSafe()).current(props)).toBe(props);
  });

  // REGRESSION (VGC-366): ten motion/react files animated slides, scales,
  // springs and a width sweep with no regard for the media query.
  it("starts the element in its final state under reduced motion", () => {
    useReducedMotion.mockReturnValue(true);
    const out = renderHook(() => useMotionSafe()).current({
      initial: { opacity: 0, y: 12 },
      animate: { opacity: 1, y: 0 },
      transition: { duration: 0.4, ease: "easeOut" },
    });
    expect(out.initial).toEqual({ opacity: 1, y: 0 });
    expect(out.animate).toEqual({ opacity: 1, y: 0 });
    expect(out.transition).toEqual({ duration: 0 });
  });

  it("collapses variant labels so staggered children render immediately", () => {
    useReducedMotion.mockReturnValue(true);
    const out = renderHook(() => useMotionSafe()).current({
      initial: "hidden",
      animate: "visible",
      variants: { hidden: {}, visible: { transition: { staggerChildren: 0.05 } } },
    });
    expect(out.initial).toBe("visible");
    expect(out.variants).toEqual({ hidden: {}, visible: { transition: { staggerChildren: 0.05 } } });
  });

  it("keeps non-animation props and leaves exit alone unless the caller had one", () => {
    useReducedMotion.mockReturnValue(true);
    const safe = renderHook(() => useMotionSafe()).current;
    const withoutExit = safe({ className: "card", animate: { opacity: 1 } });
    expect(withoutExit.className).toBe("card");
    expect("exit" in withoutExit).toBe(false);

    const withExit = safe({ animate: { y: 0, opacity: 1 }, exit: { y: 80, opacity: 0 } });
    expect(withExit.exit).toEqual({ y: 0, opacity: 1 });
  });
});

// ── the backstop: no new motion file may skip the gate ──────────────

/**
 * VGC-366 was ten files deep because nothing stopped the eleventh. A root
 * `<MotionConfig reducedMotion="user">` would catch them at runtime, but it
 * pulls motion/react into the shared layout bundle for every route — the SSG
 * Mega guides included, where nothing animates today. This is the same
 * backstop at zero runtime cost: any file that animates has to say how it
 * handles the preference.
 */
describe("every motion/react file consults the motion preference", () => {
  const SRC = resolve(process.cwd(), "src");

  // Owned by another agent on the same ticket tonight; it is allowed to land
  // its own gate (either hook satisfies this test once it does).
  const EXEMPT = new Set(["components/ui/WhatsNewModal.tsx"]);

  it("imports useMotionSafe (or useReducedMotion) wherever it imports motion", () => {
    const offenders = readdirSync(SRC, { recursive: true, encoding: "utf-8" })
      .filter((f) => f.endsWith(".tsx") || f.endsWith(".ts"))
      .filter((f) => !EXEMPT.has(f.split(sep).join("/")))
      .filter((f) => {
        const src = readFileSync(resolve(SRC, f), "utf-8");
        if (!/from "motion\/react"/.test(src)) return false;
        return !/useMotionSafe|useReducedMotion/.test(src);
      });
    expect(
      offenders,
      `animates without a prefers-reduced-motion gate: ${offenders.join(", ")}`
    ).toHaveLength(0);
  });
});
