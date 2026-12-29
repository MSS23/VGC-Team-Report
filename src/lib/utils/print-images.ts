/**
 * Pictures for print and export. They come from our own origin: a capture
 * cannot read pictures from Showdown, and a failed one shows nothing there.
 */
export const sameOriginSprite = (url: string) => `/api/sprite?u=${encodeURIComponent(url)}`;

// Kept for the life of the page. While the browser holds a loaded picture, a new <img> with the same URL is ready at once.
const pictures = new Map<string, { image: HTMLImageElement; settled: Promise<void> }>();
const missing = new Set<string>();

/** Load the first URL that works, and remember the ones that do not. Resolves when one has loaded or all have failed. */
export function preloadPrintImage(urls: string[]): Promise<void> {
  const url = urls.find((candidate) => !missing.has(candidate));
  if (!url) return Promise.resolve();
  const known = pictures.get(url);
  if (known) return known.settled;
  const image = new Image();
  const settled = new Promise<void>((resolve) => {
    image.onload = () => resolve();
    image.onerror = () => {
      pictures.delete(url);
      missing.add(url);
      resolve(preloadPrintImage(urls));
    };
  });
  pictures.set(url, { image, settled });
  image.src = sameOriginSprite(url);
  return settled;
}

/** Index of the first URL that is not known to fail. */
export const firstPrintable = (urls: string[]) => Math.max(0, urls.findIndex((url) => !missing.has(url)));
