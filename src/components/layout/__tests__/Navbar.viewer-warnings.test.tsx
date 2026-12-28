// @vitest-environment jsdom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Regression guard (VGC-432): the parse-warning popover was rendered only
 * inside the Navbar's `isLocalDraft` branch, so the warnings reached the
 * person pasting the team and nobody who opened the shared report afterwards
 * — the viewer being the one most misled by a Pokemon or a spread that was
 * dropped on import, since they may copy the incomplete team into their game.
 *
 * Warnings stay a property of the parse, recomputed on read; only where and
 * how they are rendered changed.
 */

vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isSignedIn: false, isLoaded: true }),
  SignInButton: ({ children }: { children?: ReactNode }) => children ?? null,
  UserButton: () => null,
}));

import { Navbar } from "@/components/layout/Navbar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};

const baseProps = {
  isPresentationStyle: false,
  isSharedView: false,
  isEditingUnlocked: false,
  creatorMode: false,
  currentSlide: 0,
  totalSlides: 3,
  slideLabels: ["Team", "Speed", "Calcs"],
  darkMode: false,
  onDarkModeChange: noop,
  genTheme: "gen9" as const,
  onGenThemeChange: noop,
  warnings: [] as string[],
  saveFlash: false,
  shareStatus: "idle",
  shareButtonText: "Share",
  onShareClick: noop,
  onReshare: noop,
  isOwner: false,
  onShowShortcuts: noop,
  onSetCreatorMode: noop,
  onSetPresentationMode: noop,
  onReset: noop,
};

const mounted: { container: HTMLElement; root: Root }[] = [];

function render(props: Partial<typeof baseProps>) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ container, root });
  act(() => {
    root.render(createElement(Navbar, { ...baseProps, ...props }));
  });
  return container;
}

afterEach(() => {
  mounted.splice(0).forEach(({ container, root }) => {
    act(() => root.unmount());
    container.remove();
  });
});

/** The viewer's affordance, found by its accessible name rather than styling. */
function incompleteTrigger(container: HTMLElement): HTMLButtonElement | null {
  return [...container.querySelectorAll("button")].find((b) =>
    (b.getAttribute("aria-label") ?? "").includes("may be incomplete"),
  ) ?? null;
}

const WARNINGS = [
  "Flutter Mane: EV total 600 exceeds maximum of 510",
  "Incineroar: No moves found",
];

describe("VGC-432 — a viewer of a shared report sees the parse warnings", () => {
  it("shows the incomplete-report affordance to a read-only viewer", () => {
    const container = render({ isSharedView: true, warnings: WARNINGS });
    expect(incompleteTrigger(container)).not.toBeNull();
  });

  it("shows nothing when the paste parsed cleanly", () => {
    const container = render({ isSharedView: true, warnings: [] });
    expect(incompleteTrigger(container)).toBeNull();
  });

  it("reveals the unreadable lines themselves on demand", () => {
    const container = render({ isSharedView: true, warnings: WARNINGS });
    const trigger = incompleteTrigger(container)!;

    // Quiet by default: the detail is behind the trigger, not shouted inline.
    expect(container.textContent).not.toContain("EV total 600");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    act(() => {
      trigger.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    for (const warning of WARNINGS) {
      expect(container.textContent).toContain(warning);
    }
  });

  it("words it for someone who cannot fix the paste, not for the author", () => {
    const container = render({ isSharedView: true, warnings: WARNINGS });
    const trigger = incompleteTrigger(container)!;
    act(() => {
      trigger.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    // The viewer is told the report may be incomplete and to check with the
    // creator — never asked to correct a line they do not own.
    expect(container.textContent).toContain("may be missing");
    expect(container.textContent).toContain("Check with the creator");
    expect(container.textContent).not.toContain("Reduce EVs");
    expect(container.textContent).not.toContain("your PokePaste");
  });

  it("closes on Escape and hands focus back to the trigger", () => {
    const container = render({ isSharedView: true, warnings: WARNINGS });
    const trigger = incompleteTrigger(container)!;
    act(() => {
      trigger.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });

    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
  });

  it("meets the touch-target, focus-ring and icon rules", () => {
    const container = render({ isSharedView: true, warnings: WARNINGS });
    const trigger = incompleteTrigger(container)!;

    expect(trigger.className).toContain("min-h-11");
    expect(trigger.className).toContain("focus-visible:ring-2");
    // SVG icon, never an HTML entity glyph.
    expect(trigger.querySelector("svg")).not.toBeNull();
    expect(container.innerHTML).not.toContain("\u26a0");
    // Semantic tokens only — no raw hex or one-off palette colours.
    expect(trigger.className).toMatch(/text-text-secondary/);
  });

  it("stays visible on a phone, where most shared reports are read", () => {
    const container = render({ isSharedView: true, warnings: WARNINGS });
    const wrapper = incompleteTrigger(container)!.parentElement!;
    expect(wrapper.className).not.toContain("hidden");
  });

  it("keeps the author's own count-and-fix wording on a local draft", () => {
    const container = render({ isSharedView: false, warnings: WARNINGS });
    // No viewer marker on the draft — the author gets the actionable version.
    expect(incompleteTrigger(container)).toBeNull();

    const counter = [...container.querySelectorAll("button")].find((b) =>
      (b.textContent ?? "").includes("2 warnings"),
    );
    expect(counter).toBeDefined();

    act(() => {
      counter!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.textContent).toContain("Reduce EVs");
  });

  it("gives an owner with editing unlocked the author wording, not the viewer's", () => {
    const container = render({ isSharedView: true, isEditingUnlocked: true, warnings: WARNINGS });
    expect(incompleteTrigger(container)).toBeNull();
    const counter = [...container.querySelectorAll("button")].find((b) =>
      (b.textContent ?? "").includes("2 warnings"),
    );
    expect(counter).toBeDefined();
  });
});
