/**
 * PostHog rage-click opt-out: controls people legitimately click fast (number
 * spinners, slide prev/next) carry `ph-no-rageclick`, which posthog-js honours
 * to skip $rageclick autocapture. Without it /tools/ev-to-sp spammed Linear
 * with false-positive tickets (VGC-380..384).
 *
 * Rendered with react-dom/server to avoid pulling in a DOM test harness.
 */

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { EvToSpConverter } from "@/app/tools/ev-to-sp/EvToSpConverter";
import { SlideNavControls } from "../SlideNavControls";

const noop = () => {};

describe("ph-no-rageclick opt-out", () => {
  it("marks all 12 EV and SP number inputs on the EV→SP converter", () => {
    const html = renderToStaticMarkup(<EvToSpConverter />);
    const inputs = html.match(/<input[^>]*type="number"[^>]*>/g) ?? [];
    expect(inputs).toHaveLength(12);
    for (const input of inputs) expect(input).toContain("ph-no-rageclick");
  });

  it("marks the Previous slide and Next slide buttons", () => {
    const html = renderToStaticMarkup(
      <SlideNavControls
        currentSlide={1}
        totalSlides={3}
        isFirst={false}
        isLast={false}
        onPrev={noop}
        onNext={noop}
        onGoTo={noop}
        slideLabels={["A", "B", "C"]}
        visibleIndices={[0, 1, 2]}
        allSlideKeys={["overview", "speed-tiers", "pokemon-0"]}
      />,
    );
    for (const label of ["Previous slide", "Next slide"]) {
      const button = html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0];
      expect(button, label).toBeDefined();
      expect(button).toContain("ph-no-rageclick");
    }
  });
});
