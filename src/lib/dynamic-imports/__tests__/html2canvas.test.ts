// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";

const render = vi.hoisted(() => vi.fn());
vi.mock("html2canvas-pro", () => ({ default: render }));

import { getHtml2Canvas } from "../html2canvas";

afterEach(() => vi.useRealTimers());

it("draws a saved picture without the TV zoom, and still runs the caller's onclone", async () => {
  document.body.innerHTML = "<div data-shared-report><p id='sheet'></p></div>";
  document.documentElement.setAttribute("data-presentation-mode", "");
  const copy = document.cloneNode(true) as Document;
  const sheet = copy.getElementById("sheet")!;
  render.mockImplementation(async (_, options) => options.onclone(copy, sheet));
  const onclone = vi.fn();

  await (await getHtml2Canvas())(document.getElementById("sheet")!, { scale: 2, onclone });

  expect(render.mock.calls[0][1].scale).toBe(2);
  expect(onclone).toHaveBeenCalledWith(copy, sheet);
  expect(copy.querySelector("[data-shared-report]")).toBeNull();
  expect(copy.documentElement.hasAttribute("data-presentation-mode")).toBe(false);
  expect(document.querySelector("[data-shared-report]")).not.toBeNull();
});

/** jsdom loads no images, so the test says what each one has done. */
function sheetWithSprite() {
  document.body.innerHTML = "<div id='sheet'><img src='/first.gif'></div>";
  const sheet = document.getElementById("sheet")!, sprite = sheet.querySelector("img")!;
  const set = (complete: boolean, naturalWidth: number) => {
    Object.defineProperty(sprite, "complete", { value: complete, configurable: true });
    Object.defineProperty(sprite, "naturalWidth", { value: naturalWidth, configurable: true });
  };
  render.mockReset().mockResolvedValue(document.createElement("canvas"));
  vi.useFakeTimers();
  return { sheet, sprite, set };
}

it("saves a sprite whose first URL fails, instead of an empty space", async () => {
  const { sheet, sprite, set } = sheetWithSprite();
  set(false, 0);
  void (await getHtml2Canvas())(sheet);
  await vi.advanceTimersByTimeAsync(1000);
  expect(render).not.toHaveBeenCalled();

  set(true, 0); // the first URL failed
  await vi.advanceTimersByTimeAsync(60);
  sprite.src = "/fallback.png";
  set(false, 0);
  await vi.advanceTimersByTimeAsync(1000);
  expect(render).not.toHaveBeenCalled();

  set(true, 96);
  await vi.advanceTimersByTimeAsync(60);
  expect(render).toHaveBeenCalledOnce();
});

it("still saves when no URL works or an image never answers", async () => {
  const { sheet, set } = sheetWithSprite();
  set(true, 0);
  void (await getHtml2Canvas())(sheet);
  await vi.advanceTimersByTimeAsync(300);
  expect(render).toHaveBeenCalledOnce();

  set(false, 0);
  void (await getHtml2Canvas())(sheet);
  await vi.advanceTimersByTimeAsync(10_100);
  expect(render).toHaveBeenCalledTimes(2);
});
