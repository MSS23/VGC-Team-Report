// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { TeamCardExport } from "@/components/ui/TeamCardExport";
import { getSpriteUrls } from "@/lib/utils/sprite-slug";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TEAM = ["Incineroar", "Tapu Fini", "Chien-Pao", "Flutter Mane", "Rillaboom", "Urshifu-Rapid-Strike"];

const roots: Array<{ unmount: () => void; container: HTMLElement }> = [];

function render(compact: boolean) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      createElement(TeamCardExport, {
        teamName: "Test Team",
        playerName: "Tester",
        teamSpecies: TEAM,
        format: "Reg M-C",
        compact,
      }),
    );
  });
  roots.push({ unmount: () => act(() => root.unmount()), container });
  return container;
}

afterEach(() => {
  roots.splice(0).forEach(({ unmount, container }) => {
    unmount();
    container.remove();
  });
});

describe("TeamCardExport sprites", () => {
  // Regression: both call sites built `/api/sprite?species=…`, a parameter
  // /api/sprite never read (it only accepts `u`), so every request 400'd and
  // every exported team card rendered six broken sprites.
  for (const compact of [false, true]) {
    const mode = compact ? "compact preview" : "capture card";
    it(`routes every ${mode} sprite through /api/sprite?u= and never ?species=`, () => {
      const container = render(compact);
      const imgs = [...container.querySelectorAll("img")];
      expect(imgs).toHaveLength(TEAM.length);
      imgs.forEach((img, i) => {
        const src = img.getAttribute("src") ?? "";
        expect(src).toBe(`/api/sprite?u=${encodeURIComponent(getSpriteUrls(TEAM[i])[0])}`);
        expect(src).not.toContain("species=");
      });
    });
  }

  it("keeps the 88px sizing and pixelated rendering of the card sprites", () => {
    const container = render(false);
    for (const img of container.querySelectorAll("img")) {
      expect(img.getAttribute("width")).toBe("88");
      expect(img.getAttribute("height")).toBe("88");
      expect(img.getAttribute("class")).toContain("[image-rendering:pixelated]");
    }
  });

  it("walks the proxied fallback chain when a sprite fails to load", () => {
    const container = render(false);
    const img = container.querySelector("img") as HTMLImageElement;
    const urls = getSpriteUrls(TEAM[0]);
    act(() => img.dispatchEvent(new Event("error")));
    expect(img.getAttribute("src")).toBe(`/api/sprite?u=${encodeURIComponent(urls[1])}`);
  });
});
