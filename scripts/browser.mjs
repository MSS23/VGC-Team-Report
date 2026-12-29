// The one place that starts a browser. Agents run these scripts on a PC that is in use, so no window may ever open.
// ESLint rejects a launch anywhere else (eslint.config.mjs).

/** src/proxy.ts answers 403 to HeadlessChrome and to non-browser agents. */
export const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

/** Start `browserType` without a window. Every context has a normal Chrome user agent, unless it sets its own. */
export async function launchHeadless(browserType, options = {}) {
  if ((options.headless ?? true) !== true) throw new Error("A visible browser is not allowed: headless must be true.");
  // eslint-disable-next-line no-restricted-properties -- this is the shared launch helper
  const browser = await browserType.launch({ ...options, headless: true });
  const newContext = browser.newContext.bind(browser);
  browser.newContext = (context) => newContext({ userAgent: UA, ...context });
  return browser;
}

/** The sizes that every changed screen is checked at: phone, tablet, laptops, desktop and TV. */
export const SCREENSHOT_SIZES = [[390, 844], [768, 1024], [1024, 768], [1280, 800], [1440, 900], [1920, 1080]].map(([width, height]) => ({ width, height }));
/** A spot-check for a 4K TV. Add it to `sizes` when a layout changes. */
export const SIZE_4K = { width: 3840, height: 2160 };

export const shotPath = (file, { width }) => `${file}-${width}.png`;

/** Save `<file>-<width>.png` at each size. `before` runs after each resize. Other options go to Playwright. */
export async function takeScreenshots(page, file, { sizes = SCREENSHOT_SIZES, before, ...options } = {}) {
  for (const size of sizes) {
    await page.setViewportSize(size);
    await before?.(size);
    await page.waitForTimeout(400); // the layout animates to its new size
    await page.screenshot({ ...options, path: shotPath(file, size) });
  }
}
