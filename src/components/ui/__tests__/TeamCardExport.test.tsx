// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TeamCardExport } from "@/components/ui/TeamCardExport";
import { getSpriteUrls, homeSpriteUrl } from "@/lib/utils/sprite-slug";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const capture = vi.hoisted(() => vi.fn());
vi.mock("@/lib/dynamic-imports/html2canvas", () => ({ getHtml2Canvas: async () => capture }));

const TEAM = ["Incineroar", "Tapu Fini", "Chien-Pao", "Flutter Mane", "Rillaboom", "Urshifu-Rapid-Strike"];
const MEMBERS = TEAM.map((species, i) => ({ species, name: species.replace(/-/g, " "), types: i ? ["Water", "Fairy"] : ["Fire"], ability: i ? "Intimidate" : null, item: i ? "Assault Vest" : null }));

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
        team: MEMBERS,
        format: "Reg M-C",
        compact,
      }),
    );
  });
  roots.push({ unmount: () => act(() => root.unmount()), container });
  return container;
}

const sprites = (container: HTMLElement) => [...container.querySelectorAll<HTMLImageElement>("img[alt]:not([alt=''])")];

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
      const imgs = sprites(container);
      expect(imgs).toHaveLength(TEAM.length);
      imgs.forEach((img, i) => {
        const src = img.getAttribute("src") ?? "";
        expect(src).toBe(`/api/sprite?u=${encodeURIComponent(homeSpriteUrl(TEAM[i]))}`);
        expect(src).not.toContain("species=");
      });
    });
  }

  it("reserves the space of each sprite, and takes the item icons from our own origin too", () => {
    const container = render(false);
    for (const img of sprites(container)) expect([img.width, img.height]).toEqual([148, 148]);
    const icons = [...container.querySelectorAll("img[alt='']")];
    expect(icons).toHaveLength(TEAM.length - 1);
    for (const icon of icons) expect(icon.getAttribute("src")).toMatch(/^\/api\/sprite\?u=/);
  });

  it("shows the ability and the item with its icon on the saved card and in the preview", () => {
    for (const compact of [false, true]) {
      const container = render(compact);
      expect(container.textContent!.split("Intimidate")).toHaveLength(TEAM.length);
      expect(container.textContent!.split("Assault Vest")).toHaveLength(TEAM.length);
      expect(container.querySelectorAll("img[alt='']")).toHaveLength(TEAM.length - 1);
    }
  });

  it("walks the proxied fallback chain when a sprite fails to load", () => {
    const container = render(false);
    const img = container.querySelector("img") as HTMLImageElement;
    const urls = getSpriteUrls(TEAM[0]);
    act(() => img.dispatchEvent(new Event("error")));
    expect(img.getAttribute("src")).toBe(`/api/sprite?u=${encodeURIComponent(urls[0])}`);
  });
});

describe("TeamCardExport preview", () => {
  // Regression: the preview was the 600px card scaled to 47%, so its names were
  // 4px (6px on a TV) and "Tauros Paldea Blaze" ended in an ellipsis.
  it("shows full names at a text size of the page, not in a scaled copy", () => {
    const preview = render(true).querySelector("[role=group]")!;
    expect(preview.textContent).toContain("Urshifu Rapid Strike");
    for (const el of [preview, ...preview.querySelectorAll("*")]) {
      expect(el.getAttribute("style") ?? "").not.toMatch(/transform|font-size|ellipsis|nowrap/);
      expect(el.getAttribute("class") ?? "").not.toMatch(/scale-|truncate|line-clamp|whitespace-nowrap/);
    }
  });

  it("saves an 800x450 card with full names and no text under 12px", () => {
    const card = render(false).querySelector<HTMLElement>("[aria-hidden=true]")!;
    expect([card.style.width, card.style.minHeight]).toEqual(["800px", "450px"]);
    const names = [...card.querySelectorAll("[data-lane-text]")];
    expect(names.map((name) => name.firstElementChild!.textContent)).toEqual(MEMBERS.map((mon) => mon.name));
    for (const el of card.querySelectorAll<HTMLElement>("*")) {
      if (el.style.fontSize) expect(parseFloat(el.style.fontSize)).toBeGreaterThanOrEqual(12);
      expect(el.getAttribute("style") ?? "").not.toMatch(/ellipsis|nowrap/);
    }
  });
});

describe("TeamCardExport header", () => {
  // Regression: a long Japanese title with a long event was centred in a box of 122px, so the
  // picture lost the first line of the title and the lanes covered the last line of the event.
  // jsdom has no layout: here the header is as high as its title size times the number of lines.
  const savedSizes = async (lines: number) => {
    const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
      return parseFloat(this.querySelector<HTMLElement>("[data-full-size]")?.style.fontSize ?? "0") * lines;
    });
    let sizes: number[] = [];
    capture.mockImplementation(async (card: HTMLElement) => {
      sizes = [...card.querySelectorAll<HTMLElement>("[data-full-size]")].map((el) => parseFloat(el.style.fontSize));
      return { toDataURL: () => "#" };
    });
    const container = render(false);
    await act(async () => container.querySelector("button")!.click());
    height.mockRestore();
    return sizes;
  };

  it("keeps its sizes when it fits", async () => {
    expect(await savedSizes(2)).toEqual([38, 15, 14]);
  });

  it("is made smaller before the capture until it fits", async () => {
    const [title, credits] = await savedSizes(5);
    expect(title * 5).toBeLessThanOrEqual(122);
    expect(title).toBeGreaterThan(20);
    expect(credits).toBeGreaterThanOrEqual(12);
  });

  it("stops at 12px, and the picture may grow", async () => {
    expect(await savedSizes(100)).toEqual([12, 12, 12]);
    expect(render(false).querySelector<HTMLElement>("[data-card-header]")!.style.height).toBe("");
  });
});
