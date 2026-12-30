/**
 * Singleton dynamic-import wrapper around `html2canvas-pro`.
 *
 * Every consumer that calls `getHtml2Canvas()` shares the same promise (and
 * therefore the same webpack chunk), so the ~400 KB raw / ~60 KB gzipped
 * library only ships once even when multiple components export to PNG.
 *
 * Without this, each `await import("html2canvas-pro")` call at a different
 * source location creates its own async chunk in Next.js's build output.
 */
type Html2Canvas = (...args: Parameters<typeof import("html2canvas-pro").default>) => Promise<HTMLCanvasElement>;
let html2canvasPromise: Promise<Html2Canvas> | null = null;

const IMAGE_WAIT_MS = 10_000;

/**
 * Wait until every image has loaded or has no URL left to try. html2canvas draws a copy
 * of the page, and a copy does not run `onError`: a sprite that is still on its way to
 * its fallback URL is saved as an empty space.
 */
async function imagesSettled(element: HTMLElement) {
  const deadline = Date.now() + IMAGE_WAIT_MS;
  // Failed images count only when nothing has changed for three looks: React sets the next URL just after the error.
  for (let still = 0, last = ""; still < 3 && Date.now() < deadline; ) {
    // The copy loads lazy images itself.
    const images = [...element.querySelectorAll("img")].filter((image) => image.loading !== "lazy");
    if (images.every((image) => image.complete && image.naturalWidth > 0)) return;
    const now = images.map((image) => image.src).join();
    still = now === last && images.every((image) => image.complete) ? still + 1 : 0;
    last = now;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

export function getHtml2Canvas(): Promise<Html2Canvas> {
  if (!html2canvasPromise) {
    html2canvasPromise = import("html2canvas-pro").then(({ default: render }) => async (element, options) => {
      await imagesSettled(element);
      return render(element, {
        ...options,
        // A saved picture has the same size from every screen: the copy it is drawn from drops the TV zoom.
        onclone: (doc, copy) => {
          doc.querySelector("[data-shared-report]")?.removeAttribute("data-shared-report");
          doc.documentElement.removeAttribute("data-presentation-mode");
          return options?.onclone?.(doc, copy);
        },
      });
    });
  }
  return html2canvasPromise;
}
