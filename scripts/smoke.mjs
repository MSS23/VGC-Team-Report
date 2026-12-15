#!/usr/bin/env node
// Gate smoke: serve the existing production build on a free port and open the
// main public screens in headless Chromium at two sizes. Read-only: the server
// has no secrets (gate-env.mjs) and the browser may only load this server and
// Showdown sprite images.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { gateEnv } from "./gate-env.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHOTS = join(ROOT, "gate-artifacts", "screenshots");
const SIZES = [{ width: 1280, height: 800 }, { width: 390, height: 844 }];
const SCREENS = [
  { name: "home", path: "/", heading: /VGC Team Report/i },
  { name: "champions", path: "/champions", heading: /Pokemon Champions/ },
  { name: "mega-kangaskhan", path: "/champions/mega-kangaskhan", heading: /Mega Kangaskhan/ },
  { name: "ev-to-sp", path: "/tools/ev-to-sp", heading: /EV to SP Converter/ },
  { name: "faq", path: "/faq", heading: /Frequently Asked Questions/ },
];
// src/proxy.ts answers 403 to HeadlessChrome.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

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

const shotPath = (screen, size) => join(SHOTS, `${screen.name}-${size.width}.png`);

async function checkScreen(browser, base, screen, viewport) {
  const context = await browser.newContext({ viewport, userAgent: UA, serviceWorkers: "block", reducedMotion: "reduce" });
  try {
    await context.route("**/*", (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const local = url.origin === base && !url.pathname.startsWith("/ingest") && (!url.pathname.startsWith("/api/") || url.pathname === "/api/sprite");
      const sprite = url.hostname === "play.pokemonshowdown.com" && req.resourceType() === "image";
      return req.method() === "GET" && (local || sprite) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const res = await page.goto(base + screen.path);
    if (res.status() !== 200) throw new Error(`HTTP ${res.status()}`);
    await page.getByRole("heading", { level: 1, name: screen.heading }).waitFor({ timeout: 15_000 });
    // Sprites come from the network, so a slow one must not fail the gate.
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
    await page.screenshot({ path: shotPath(screen, viewport), fullPage: true });
    if (errors.length) throw new Error(`uncaught page error: ${errors.join(" | ")}`);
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
for (const screen of SCREENS) for (const size of SIZES) rmSync(shotPath(screen, size), { force: true });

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
  browser = await chromium.launch();
  for (const screen of SCREENS) {
    for (const size of SIZES) {
      const label = `${screen.name}-${size.width} ${screen.path}`;
      try {
        await checkScreen(browser, base, screen, size);
        console.log(`[smoke] PASS ${label}`);
      } catch (e) {
        failed++;
        console.error(`[smoke] FAIL ${label}: ${e.message}`);
      }
    }
  }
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
