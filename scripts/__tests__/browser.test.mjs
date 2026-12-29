import { ESLint } from "eslint";
import { describe, expect, it, vi } from "vitest";
import { launchHeadless, takeScreenshots, UA } from "../browser.mjs";

const fakeType = () => {
  const newContext = vi.fn(), launched = vi.fn(async () => ({ newContext }));
  return { newContext, launched, type: { launch: launched } };
};

describe("launchHeadless", () => {
  it("starts without a window and gives each context a normal user agent", async () => {
    const { type, launched, newContext } = fakeType();
    const browser = await launchHeadless(type, { executablePath: "chrome.exe" });
    expect(launched).toHaveBeenCalledWith({ executablePath: "chrome.exe", headless: true });
    await browser.newContext({ viewport: null });
    expect(newContext).toHaveBeenCalledWith({ viewport: null, userAgent: UA });
  });

  it("refuses a visible browser", async () => {
    const { type, launched } = fakeType();
    // eslint-disable-next-line no-restricted-syntax -- the refusal is what this test checks
    await expect(launchHeadless(type, { headless: false })).rejects.toThrow(/headless must be true/);
    expect(launched).not.toHaveBeenCalled();
  });
});

it("takeScreenshots saves every width, each after its own resize", async () => {
  const calls = [];
  const page = {
    setViewportSize: async ({ width }) => calls.push(width),
    waitForTimeout: async () => {},
    screenshot: async ({ path, fullPage }) => calls.push([path, fullPage]),
  };
  await takeScreenshots(page, "home", { before: () => calls.push("before"), fullPage: true });
  expect(calls).toEqual([390, 768, 1024, 1280, 1440, 1920].flatMap((width) => [width, "before", [`home-${width}.png`, true]]));
});

// Regression: a proof script opened a Chrome window on the monitor.
it("lint rejects a visible browser and a launch outside the helper", async () => {
  const eslint = new ESLint();
  const errors = async (code, filePath) =>
    (await eslint.lintText(code, { filePath }))[0].messages.filter((m) => m.severity === 2).map((m) => m.ruleId);
  for (const file of ["scripts/new.mjs", ".cursor/skills/new/run.mjs", "src/lib/new.ts", "src/lib/__tests__/new.test.ts", "playwright.config.ts"]) {
    expect(await errors("export const run = (chromium) => chromium.launch();\n", file), file).toContain("no-restricted-properties");
    // Review 1: only the first spelling was rejected.
    for (const key of ["headless", '"headless"', "'headless'", '["headless"]', "[`headless`]"]) {
      expect(await errors(`export const options = { use: { ${key}: false } };\n`, file), `${file} ${key}`).toContain("no-restricted-syntax");
      expect(await errors(`export const options = { use: { ${key}: true } };\n`, file), `${file} ${key}`).toEqual([]);
    }
  }
  expect(await errors('export const run = (t) => t.launchPersistentContext("dir");\n', "scripts/new.mjs")).toContain("no-restricted-properties");
}, 60_000);
