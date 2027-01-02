#!/usr/bin/env node
// Gate smoke: serve the existing production build on a free port and open the
// main public screens in headless Chromium at every size of SCREENSHOT_SIZES. Read-only: the server
// has no secrets (gate-env.mjs) and the browser may only load this server and
// Showdown sprite images.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { launchHeadless, SCREENSHOT_SIZES, shotPath, takeScreenshots, UA } from "./browser.mjs";
import { gateEnv } from "./gate-env.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = join(ROOT, "gate-artifacts", "screenshots");
const SCREENS = [
  { name: "home", path: "/", heading: /VGC Team Report/i },
  { name: "champions", path: "/champions", heading: /Pokemon Champions/ },
  { name: "mega-kangaskhan", path: "/champions/mega-kangaskhan", heading: /Mega Kangaskhan/ },
  { name: "ev-to-sp", path: "/tools/ev-to-sp", heading: /EV to SP Converter/ },
  { name: "faq", path: "/faq", heading: /Frequently Asked Questions/ },
];
// The editable matchup sheet, with everything a row can hold. jsdom has no layout, so only a browser can check it.
const TEAM = ["Incineroar", "Sylveon", "Garchomp", "Kingambit", "Dragonite", "Pelipper"];
const SHEET_WIDTHS = [390, 640, 660, 768, 1024, 1280];
const NAVBAR_WIDTHS = [360, 390, 480, 640, 660, 768, 900, 1024, 1280];
const OPPONENT = "Rillaboom, Urshifu-Rapid-Strike, Iron Hands and Tornadus-Therian balance";

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = createServer().once("error", reject);
    probe.listen(0, "localhost", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

async function waitForServer(base, server) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`next start exited with code ${server.exitCode}`);
    const up = await fetch(`${base}/faq`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false);
    if (up) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server not ready after 60s");
}

/** Stop the server and anything it started, and wait until it is gone. */
async function stopServer(server) {
  if (server.exitCode !== null || server.signalCode !== null) return;
  const exited = once(server, "exit");
  // On Windows kill() ends only the process itself, so end the whole tree.
  const treeKilled = process.platform === "win32" && spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" }).status === 0;
  if (!treeKilled) server.kill();
  await exited;
}

async function openContext(browser, base, viewport) {
  const context = await browser.newContext({ viewport, serviceWorkers: "block", reducedMotion: "reduce" });
  await context.route("**/*", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const local = url.origin === base && !url.pathname.startsWith("/ingest") && (!url.pathname.startsWith("/api/") || url.pathname === "/api/sprite");
    const sprite = url.hostname === "play.pokemonshowdown.com" && req.resourceType() === "image";
    return req.method() === "GET" && (local || sprite) ? route.continue() : route.abort();
  });
  return context;
}

async function checkScreen(browser, base, screen, viewport) {
  const context = await openContext(browser, base, viewport);
  try {
    const page = await context.newPage();
    const errors = [];
    // openContext blocks Clerk, and after 15 s Clerk reports that. On a busy computer the home page is still open then.
    page.on("pageerror", (e) => { if (!e.message.includes("failed_to_load_clerk_js")) errors.push(e.message); });
    const res = await page.goto(base + screen.path);
    if (res.status() !== 200) throw new Error(`HTTP ${res.status()}`);
    await page.getByRole("heading", { level: 1, name: screen.heading }).waitFor({ timeout: 15_000 });
    // Sprites come from the network, so a slow one must not fail the gate.
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
    await takeScreenshots(page, join(SHOTS, screen.name), { sizes: [viewport], fullPage: true });
    if (errors.length) throw new Error(`uncaught page error: ${errors.join(" | ")}`);
  } finally {
    await context.close();
  }
}

/** The opponent name keeps a readable column at every width: at 640 px it was once 17 px wide and 1,248 px high. */
async function checkMatchupSheet(browser, base) {
  const context = await openContext(browser, base, { width: 1280, height: 800 });
  try {
    const paste = TEAM.map((species) => `${species}\nAbility: Pressure\n- Protect`).join("\n\n");
    await context.addInitScript(([key, plans]) => localStorage.setItem(key, plans), [
      `vgc-matchup-plans-v2-${[...TEAM].sort().join(",")}`,
      JSON.stringify([{ id: "smoke", opponentLabel: OPPONENT, opponentPaste: paste, showSlide: false, gamePlans: [{ id: "g", bring: [0, 1, 2, 3], notes: "", result: null }] }]),
    ]);
    const page = await context.newPage();
    await page.goto(base);
    await page.locator("textarea").first().fill(paste);
    await page.getByRole("button", { name: /Analyze Team/ }).click();
    await page.locator("[data-walkthrough='pokemon-grid']").waitFor();
    await page.keyboard.press("End");
    const name = page.locator("[data-opponent-label]");
    await name.waitFor();
    for (const width of SHEET_WIDTHS) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(300); // the row animates to its new size
      const row = await name.evaluate((el) => {
        const card = el.closest("[draggable]");
        const { width, height } = el.getBoundingClientRect();
        return { width: Math.round(width), height: Math.round(height), images: [...card.querySelectorAll("img")].filter((img) => img.checkVisibility()).length, remove: !!card.querySelector("button[aria-label]") };
      });
      const label = `matchup-sheet-${width} ${JSON.stringify(row)}`;
      if (row.images !== 10 || !row.remove) throw new Error(`${label}: expected 6 opponent sprites, 4 picks and the remove button`);
      if (row.width < 160 || row.height > 150) throw new Error(`${label}: the opponent name needs a column of 160 px or more and at most 150 px of height`);
      console.log(`[smoke] PASS ${label}`);
    }
  } finally {
    await context.close();
  }
}

/** The site navbar fits on one line. Spanish, because the "Beta" badge makes the account group wider. At 640 px "Sign in" was once off-screen. */
async function checkNavbar(browser, base) {
  const context = await openContext(browser, base, { width: 1280, height: 800 });
  try {
    const page = await context.newPage();
    await page.goto(base + "/faq");
    await page.locator("header.sticky-header-standalone").waitFor();
    for (const width of NAVBAR_WIDTHS) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(100);
      // Without Clerk the "Sign in" button is an invisible placeholder of the same width, so it counts too.
      const rects = await page.locator("header.sticky-header-standalone").evaluate((header) =>
        [...header.querySelectorAll("a, button, span.invisible")].filter((el) => el.checkVisibility() && !el.closest("#nav-more-menu")).map((el) => {
          const { left, right } = el.getBoundingClientRect();
          return { name: el.textContent || el.getAttribute("aria-label"), left, right };
        }).sort((a, b) => a.left - b.left));
      const bad = rects.filter((r, i) => r.left < 0 || r.right > width || (i > 0 && r.left < rects[i - 1].right - 0.5));
      if (rects.length < 4 || bad.length) throw new Error(`navbar-${width}: controls off-screen or on top of each other: ${JSON.stringify(bad)}`);
      console.log(`[smoke] PASS navbar-${width} ${rects.length} controls`);
    }
  } finally {
    await context.close();
  }
}

if (!existsSync(join(ROOT, ".next", "BUILD_ID"))) {
  console.error("[smoke] no production build: run the build step first");
  process.exit(1);
}
mkdirSync(SHOTS, { recursive: true });
// Only this smoke's own files, so a failed screen cannot leave an old shot behind.
for (const screen of SCREENS) for (const size of SCREENSHOT_SIZES) rmSync(shotPath(join(SHOTS, screen.name), size), { force: true });

const port = await freePort();
const base = `http://localhost:${port}`;
const server = spawn(process.execPath, [join(ROOT, "node_modules/next/dist/bin/next"), "start", "-H", "localhost", "-p", String(port)], {
  cwd: ROOT,
  env: gateEnv(ROOT),
  stdio: ["ignore", "inherit", "inherit"],
});
let browser;
let failed = 0;
try {
  await waitForServer(base, server);
  browser = await launchHeadless(chromium);
  for (const screen of SCREENS) {
    // Each size gets its own page load, because a screen can depend on the width that it starts with.
    await Promise.all(SCREENSHOT_SIZES.map(async (size) => {
      const label = `${screen.name}-${size.width} ${screen.path}`;
      try {
        await checkScreen(browser, base, screen, size);
        console.log(`[smoke] PASS ${label}`);
      } catch (e) {
        failed++;
        console.error(`[smoke] FAIL ${label}: ${e.message}`);
      }
    }));
  }
  await checkNavbar(browser, base);
  await checkMatchupSheet(browser, base);
} catch (e) {
  failed++;
  console.error(`[smoke] FAIL ${e.message}`);
} finally {
  try {
    await browser?.close();
  } finally {
    await stopServer(server);
  }
}
process.exitCode = failed ? 1 : 0;
