#!/usr/bin/env node
// Launch, check, drive and clean up a local VGC Team Report build without
// touching production. Usage and rules: ../SKILL.md
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const PORT = Number(process.env.VERIFY_PORT || 3217);
const BASE = `http://localhost:${PORT}`;
// Both live outside the repo, so a run never dirties the tree.
const HOME = join(homedir(), ".vgc-verify");
const STATE_DIR = join(HOME, `state-${PORT}`);
const STATE_FILE = join(STATE_DIR, "state.json");
const LOG = join(STATE_DIR, "server.log");
const EVIDENCE = process.env.VERIFY_EVIDENCE_DIR || join(HOME, "evidence");
const NEXT_DIR = join(ROOT, ".next");
const diskBuildId = () => (existsSync(join(NEXT_DIR, "BUILD_ID")) ? readFileSync(join(NEXT_DIR, "BUILD_ID"), "utf8").trim() : null);
const NEXT_BIN = join(ROOT, "node_modules/next/dist/bin/next");

// src/proxy.ts answers 403 to HeadlessChrome and to non-browser agents.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const TITLE = "VGC Team Report";
const NO_DB_LINE = "[db] DATABASE_URL is not set";
const SIZES = [{ width: 1280, height: 800 }, { width: 390, height: 844 }];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const assert = (ok, message) => { if (!ok) throw new Error(message); };
const readState = () => (existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : null);
const writeState = (s) => writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
const get = (path, headers = {}) => fetch(BASE + path, { headers: { "user-agent": UA, accept: "text/html", ...headers }, signal: AbortSignal.timeout(20000) });

// ── Environment ─────────────────────────────────────────────────────
// .env.local holds production secrets and Next loads it by itself. A defined
// process variable wins over the file, and Windows drops empty ones, so every
// secret becomes a single space. Names come from the env files, so a secret
// added later is neutralised too.
function safeEnv() {
  const env = { ...process.env };
  const names = new Set([
    "DATABASE_URL", "DISCORD_BUILDS_WEBHOOK", "DISCORD_FEEDBACK_WEBHOOK", "DISCORD_BOT_TOKEN", "LINEAR_API_KEY",
    "RESEND_API_KEY", "POSTHOG_API_KEY", "POSTHOG_WEBHOOK_SECRET", "MIGRATE_SECRET", "NEXT_PUBLIC_CLARITY_ID", "NEXT_PUBLIC_INTERNAL_USER_IDS",
  ]);
  for (const file of readdirSync(ROOT).filter((f) => /^\.env(\.local|\.production|\.production\.local)?$/.test(f))) {
    for (const m of readFileSync(join(ROOT, file), "utf8").matchAll(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/gm)) names.add(m[1]);
  }
  // Clerk's own pair stays: the pages do not render without it. Signed-out flows only.
  const keep = ["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY"];
  for (const name of names) if (!keep.includes(name)) env[name] = " ";
  env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN = "phc_local_verify_not_real";
  env.NEXT_PUBLIC_POSTHOG_HOST = "http://127.0.0.1:9"; // server-side events go nowhere
  env.NEXT_TELEMETRY_DISABLED = "1";
  return env;
}

// ── Process checks (Windows) ────────────────────────────────────────
/** Every pid listening on our port. IPv4 and IPv6 can have different owners. */
function portOwners() {
  const lines = ["TCP", "TCPv6"].flatMap((p) => execFileSync("netstat", ["-ano", "-p", p], { encoding: "utf8" }).split("\n"));
  return [...new Set(lines.filter((l) => new RegExp(`:${PORT}\\s+\\S+\\s+LISTENING`).test(l)).map((l) => Number(l.trim().split(/\s+/).pop())))];
}

/**
 * The live processes among `recorded` ({pid, created}) plus their descendants.
 * Windows reuses pids, so a process is ours only if its creation time matches too,
 * and a child counts only if it is not older than its parent. Throws when the
 * process list cannot be read: "unknown" must not look like "stopped".
 */
function liveTree(recorded) {
  const script = "Get-CimInstance Win32_Process | Where-Object CreationDate | ForEach-Object { \"$($_.ProcessId) $($_.ParentProcessId) $($_.CreationDate.ToFileTimeUtc())\" }";
  const all = execFileSync("powershell", ["-NoProfile", "-Command", script], { encoding: "utf8", maxBuffer: 1 << 24 })
    .trim().split(/\r?\n/).map((l) => l.split(" ")).map(([pid, parent, created]) => ({ pid: Number(pid), parent: Number(parent), created }));
  assert(all.some((p) => p.pid === process.pid), "Could not read the Windows process list, so nothing was changed.");
  const tree = all.filter((p) => recorded.some((r) => r.pid === p.pid && r.created === p.created));
  for (const p of tree) { // grows while it is walked
    tree.push(...all.filter((c) => c.parent === p.pid && BigInt(c.created) >= BigInt(p.created) && !tree.includes(c)));
  }
  return tree.map(({ pid, created }) => ({ pid, created }));
}

/** Identify a process we just spawned. Empty if it has already exited. */
function identify(pid) {
  const script = `(Get-CimInstance Win32_Process -Filter 'ProcessId=${Number(pid)}').CreationDate.ToFileTimeUtc()`;
  try {
    return [{ pid, created: execFileSync("powershell", ["-NoProfile", "-Command", script], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() }];
  } catch {
    return [];
  }
}

// ── launch / doctor / cleanup ───────────────────────────────────────
async function launch() {
  assert(process.platform === "win32", "verify.mjs uses netstat, PowerShell and taskkill: Windows only.");
  assert(!existsSync(STATE_FILE), `State already exists at ${STATE_FILE}. Run "doctor" to reuse that server or "cleanup" to remove it.`);
  assert(!portOwners().length, `Port ${PORT} is in use by pid ${portOwners()}, which this script did not start. Set VERIFY_PORT to another port.`);
  assert(!existsSync(NEXT_DIR), ".next already exists and this script did not create it. Stop any `next dev` and delete .next, then launch again.");
  await (await openBrowser()).close(); // fail before the slow build, not after it

  const env = safeEnv();
  const state = { pid: null, processes: [], port: PORT, createdNext: false, buildId: null, startedAt: new Date().toISOString() };
  mkdirSync(STATE_DIR, { recursive: true });
  writeState(state); // before the build, so cleanup works after a failed one

  console.log(`[launch] building (log: ${LOG})`);
  const log = openSync(LOG, "a");
  mkdirSync(NEXT_DIR); // atomic claim: throws if someone else created .next since the check above
  const build = spawn(process.execPath, [NEXT_BIN, "build"], { cwd: ROOT, env, stdio: ["ignore", log, log], windowsHide: true });
  const built = once(build, "close");
  try {
    await once(build, "spawn");
  } catch (e) {
    rmdirSync(NEXT_DIR); // still empty: the build never ran
    throw e;
  }
  state.createdNext = true; // only now may cleanup delete .next
  writeState(state);
  const [status] = await built;
  state.buildId = diskBuildId(); // also after a failed build, which can leave one
  writeState(state);
  assert(status === 0, `next build failed, read ${LOG}, then run "cleanup"`);
  writeFileSync(log, "\n===== next start =====\n");

  const child = spawn(process.execPath, [NEXT_BIN, "start", "-H", "localhost", "-p", String(PORT)], { cwd: ROOT, env, detached: true, stdio: ["ignore", log, log], windowsHide: true });
  child.unref();
  closeSync(log);
  state.pid = child.pid;
  state.processes = identify(child.pid);
  writeState(state);

  // The home textarea is client-rendered, so a prerendered Mega page is the HTTP
  // proof of a real render. The header is Next's on-demand revalidation: it makes
  // the running server, not the build, render the page and log NO_DB_LINE.
  const previewId = JSON.parse(readFileSync(join(NEXT_DIR, "prerender-manifest.json"), "utf8")).preview.previewModeId;
  const deadline = Date.now() + 60000;
  for (;;) {
    const html = await get("/champions/mega-kangaskhan", { "x-prerender-revalidate": previewId }).then((r) => (r.ok ? r.text() : "")).catch(() => "");
    if (/<h1[^>]*>Mega Kangaskhan/.test(html)) break;
    assert(Date.now() < deadline, `No page rendered in 60s, read ${LOG}, then run "cleanup"`);
    await sleep(500);
  }
  state.processes = liveTree(state.processes); // with any child, so it is found even if its parent exits
  writeState(state);
  console.log(`[launch] ready: ${BASE} pid=${state.pid} build=${state.buildId}`);
}

async function doctor(lines = []) {
  const state = readState();
  assert(state, 'Not launched. Run "launch" first.');
  const res = await get("/").catch((e) => ({ status: e.message, text: async () => "" }));
  const html = await res.text();
  const title = /<title>([^<]*)/.exec(html)?.[1] ?? "";
  const owners = portOwners();
  const tree = liveTree(state.processes ?? []).map((p) => p.pid);
  const serverLog = (readFileSync(LOG, "utf8").split("===== next start =====")[1] ?? "").split("\n");
  const dbLine = serverLog.find((l) => l.includes(NO_DB_LINE));
  const diskId = diskBuildId();
  const rows = [
    ["our server process is alive", tree.length > 0, `started pid ${state.pid}, live tree [${tree}]`],
    ["port is owned by our process tree", owners.length > 0 && owners.every((o) => tree.includes(o)), `port ${PORT} owner pid [${owners}]`],
    ["GET / is 200 with the app title", res.status === 200 && title.includes(TITLE), `${res.status} "${title}"`],
    ["running server has no database", Boolean(dbLine), dbLine?.trim() ?? `"${NO_DB_LINE}" not in ${LOG}`],
    ["build id matches", diskId === state.buildId && html.includes(state.buildId), `state ${state.buildId}, disk ${diskId}, served ${html.includes(state.buildId)}`],
  ];
  for (const [name, ok, detail] of rows) lines.push(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}`);
  console.log(lines.join("\n"));
  return rows.every((r) => r[1]);
}

async function cleanup() {
  const state = readState();
  if (!state) return console.log("[cleanup] nothing to do: no state file");
  const tree = liveTree(state.processes ?? []);
  if (tree.length) {
    // One pid at a time: taskkill /T follows parent pids without checking for reuse.
    for (const { pid } of tree.reverse()) try { execFileSync("taskkill", ["/PID", String(pid), "/F"], { stdio: "ignore" }); } catch { /* already gone; checked below */ }
    for (let i = 0; i < 10 && liveTree(tree).length; i++) await sleep(250);
    assert(!liveTree(tree).length, `still running: pid ${liveTree(tree).map((p) => p.pid)}`);
  }
  console.log(`[cleanup] stopped: ${tree.map((p) => p.pid).join(", ") || `nothing, recorded pid ${state.pid} is not our running server`}`);
  // Ours only if launch marked it and nobody has built into it since.
  if (state.createdNext === true && diskBuildId() === state.buildId) {
    rmSync(NEXT_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    console.log("[cleanup] removed .next");
  } else if (existsSync(NEXT_DIR)) {
    console.log("[cleanup] kept .next: this run cannot prove it created it. Delete it yourself if it is not in use.");
  }
  rmSync(STATE_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  console.log(`[cleanup] removed ${STATE_DIR}; port ${PORT} owner: ${portOwners().join(", ") || "none"}; evidence kept in ${EVIDENCE}`);
}

// ── Browser ─────────────────────────────────────────────────────────
/** Playwright and Chromium already on this PC. Each thing that can be missing has its own error. */
async function openBrowser() {
  const local = (sub, override) => {
    assert(process.env.LOCALAPPDATA, `LOCALAPPDATA is not set, so ${sub} cannot be found. Set LOCALAPPDATA, or set ${override}.`);
    return join(process.env.LOCALAPPDATA, sub);
  };
  const list = (dir) => (existsSync(dir) ? readdirSync(dir) : []);
  const version = (dir) => JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).version;

  let core = process.env.VERIFY_PLAYWRIGHT_CORE;
  if (core) {
    assert(existsSync(join(core, "package.json")), `VERIFY_PLAYWRIGHT_CORE is not a playwright-core folder: ${core}`);
  } else {
    const npx = local("npm-cache\\_npx", "VERIFY_PLAYWRIGHT_CORE");
    core = list(npx).map((d) => join(npx, d, "node_modules/playwright-core")).filter((d) => existsSync(join(d, "package.json")))
      .sort((a, b) => version(b).localeCompare(version(a), undefined, { numeric: true }))[0];
    assert(core, `playwright-core not found in ${npx}. Set VERIFY_PLAYWRIGHT_CORE to a playwright-core folder already on this PC. Do not add it to package.json.`);
  }

  let exe = process.env.VERIFY_CHROMIUM;
  if (exe) {
    assert(existsSync(exe), `VERIFY_CHROMIUM does not exist: ${exe}`);
  } else {
    const browsers = local("ms-playwright", "VERIFY_CHROMIUM");
    exe = list(browsers).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.split("-")[1] - a.split("-")[1])
      .map((d) => join(browsers, d, "chrome-win64/chrome.exe")).find((p) => existsSync(p));
    assert(exe, `No chromium-*\\chrome-win64\\chrome.exe in ${browsers}. Set VERIFY_CHROMIUM to a chrome.exe. Ask before downloading a browser.`);
  }

  const { chromium } = createRequire(import.meta.url)(core);
  try {
    return await chromium.launch({ executablePath: exe, headless: true });
  } catch (e) {
    throw new Error(`Chromium was found but did not start: ${exe} (playwright-core ${version(core)}). Set VERIFY_CHROMIUM to another chrome.exe. Cause: ${e.message.split("\n")[0]}`);
  }
}

/** PostHog bodies are gzip, base64 form data or JSON, holding an array, {batch: []} or one event. */
function decodeEvents(buffer) {
  if (!buffer?.length) return [];
  let text = (buffer[0] === 0x1f && buffer[1] === 0x8b ? gunzipSync(buffer) : buffer).toString("utf8");
  if (text.startsWith("data=")) text = Buffer.from(decodeURIComponent(text.slice(5)), "base64").toString("utf8");
  try {
    const json = JSON.parse(text);
    return Array.isArray(json) ? json : json.batch ?? [json];
  } catch {
    return [{ event: "(undecoded body)", bytes: buffer.length }];
  }
}

async function withBrowser(name, run) {
  const health = [];
  assert(await doctor(health), "doctor failed, so nothing was driven");
  const browser = await openBrowser();
  const dir = join(EVIDENCE, `${new Date().toISOString().replace(/[:.]/g, "-")}-${name}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "doctor.txt"), health.join("\n") + "\n");
  const result = { name, base: BASE, buildId: readState().buildId, commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim(), steps: [] };
  const analytics = [];
  const ctx = {
    dir, analytics, result, phase: "start",
    /** Run one assertion. A failure is recorded and the journey goes on. */
    async step(label, fn) {
      try {
        const detail = await fn();
        result.steps.push({ label, ok: true, detail });
        console.log(`PASS  ${label}${detail ? `: ${detail}` : ""}`);
      } catch (e) {
        const error = e.message.split("\n")[0];
        result.steps.push({ label, ok: false, error });
        console.log(`FAIL  ${label}: ${error}`);
      }
    },
    /** Fresh visitor: new storage, analytics intercepted, nothing that writes elsewhere. */
    async visitor({ storage = {} } = {}) {
      const context = await browser.newContext({ viewport: SIZES[0], userAgent: UA, serviceWorkers: "block", acceptDownloads: true, reducedMotion: "reduce" });
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
      await context.addInitScript((seed) => {
        Object.defineProperty(navigator, "webdriver", { get: () => false });
        window.__printCalls = 0;
        window.print = () => { window.__printCalls++; };
        for (const [k, v] of Object.entries(seed)) if (v !== null && localStorage.getItem(k) === null) localStorage.setItem(k, v);
      }, { "vgc-whats-new-v10": "1", "vgc-walkthrough-seen": "true", ...storage });
      await context.route(/\/ingest\/|posthog\.com|clarity\.ms/, async (route) => {
        const req = route.request();
        const { pathname } = new URL(req.url());
        const events = req.method() === "POST" ? decodeEvents(req.postDataBuffer()) : [];
        analytics.push({ phase: ctx.phase, at: new Date().toISOString(), method: req.method(), path: pathname, events });
        await route.fulfill({ status: 200, contentType: pathname.endsWith(".js") ? "application/javascript" : "application/json", body: "{}" });
      });
      // Production Clerk keys reject localhost, so Clerk never loads here anyway.
      await context.route(/clerk\.pokemonvgcteamreport\.com/, (route) => route.abort());
      await context.route("**/api/views/**", (route) => route.abort());
      await context.route("**/api/pokepaste", (route) => route.abort()); // POST uploads to pokepast.es
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      return page;
    },
    async shoot(page, label, target) {
      for (const size of SIZES) {
        await page.setViewportSize(size);
        if (target) await target.evaluate((el) => el.scrollIntoView({ block: "start" }));
        await page.waitForTimeout(400);
        await page.screenshot({ path: join(dir, `${label}-${size.width}.png`) });
      }
      await page.setViewportSize(SIZES[0]);
    },
  };
  try {
    await run(ctx);
  } catch (e) {
    await ctx.step("journey ran to its end", () => { throw e; });
  } finally {
    await browser.close();
  }
  result.ok = result.steps.length > 0 && result.steps.every((s) => s.ok);
  writeFileSync(join(dir, "result.json"), JSON.stringify(result, null, 2));
  writeFileSync(join(dir, "analytics.json"), JSON.stringify(analytics, null, 2));
  console.log(`\n${result.ok ? "PASS" : "FAIL"}  ${name}\nevidence: ${dir}`);
  for (const f of readdirSync(dir)) console.log(`  ${String(statSync(join(dir, f)).size).padStart(8)}  ${f}`);
  return result.ok;
}

// ── Page helpers ────────────────────────────────────────────────────
const banner = (page) => page.locator("#cc-main .cm");
const slideNav = (page) => page.locator("[data-walkthrough='slide-nav']");

async function answerBanner(page, button) {
  await banner(page).getByRole("button", { name: button, exact: true }).click();
  await banner(page).waitFor({ state: "hidden" });
}

/** The release-notes dialog closes by its button. Escape works only while focus is inside it. */
async function closeWhatsNew(page) {
  const dialog = page.locator("[role=dialog][aria-labelledby=whats-new-title]");
  if (await dialog.isVisible()) {
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
  }
}

async function open(page, path) {
  const res = await page.goto(BASE + path);
  assert(res.status() === 200, `${path} returned ${res.status()}`);
  if (await banner(page).waitFor({ timeout: 8000 }).then(() => true, () => false)) await answerBanner(page, "Reject all");
  await closeWhatsNew(page);
}

const SPECIES = ["Kangaskhan", "Incineroar", "Garchomp", "Sylveon", "Rotom-Wash", "Whimsicott"];
const TEAM = `Kangaskhan-Mega @ Kangaskhanite
Ability: Parental Bond
EVs: 2 HP / 32 Atk / 32 Spe
Jolly Nature
- Fake Out
- Double-Edge
- Sucker Punch
- Protect

Incineroar @ Sitrus Berry
Ability: Intimidate
EVs: 32 HP / 18 Def / 16 SpD
Careful Nature
- Fake Out
- Knock Off
- Flare Blitz
- Parting Shot

Garchomp @ Life Orb
Ability: Rough Skin
EVs: 2 HP / 32 Atk / 32 Spe
Jolly Nature
- Earthquake
- Dragon Claw
- Rock Slide
- Protect

Sylveon @ Leftovers
Ability: Pixilate
EVs: 32 HP / 2 Def / 32 SpA
Modest Nature
- Hyper Voice
- Quick Attack
- Detect
- Yawn

Rotom-Wash @ Choice Scarf
Ability: Levitate
EVs: 2 HP / 32 SpA / 32 Spe
Timid Nature
- Hydro Pump
- Thunderbolt
- Volt Switch
- Trick

Whimsicott @ Focus Sash
Ability: Prankster
EVs: 2 HP / 32 SpA / 32 Spe
Timid Nature
- Tailwind
- Moonblast
- Encore
- Protect`;

async function pasteTeam(page, submit = () => page.getByRole("button", { name: /Analyze Team/ }).click()) {
  await page.locator("textarea").first().fill(TEAM);
  await submit();
  await slideNav(page).waitFor();
}

// ── Journeys (one per file in ../features) ──────────────────────────
const JOURNEYS = {
  async "paste-import-report"(ctx) {
    const page = await ctx.visitor();
    await open(page, "/");
    const analyze = page.getByRole("button", { name: /Analyze Team/ });
    await ctx.step("Analyze Team is disabled while the box is empty", async () => {
      await analyze.waitFor();
      assert(await analyze.isDisabled(), "button is enabled");
    });
    await ctx.step("text that is not a team shows an inline error", async () => {
      await page.locator("textarea").first().fill("this is not a team");
      await analyze.click();
      return (await page.locator("p[role=alert]").first().innerText()).trim();
    });
    await ctx.step("button: pasting a team opens the report", () => pasteTeam(page));
    await ctx.step("the report shows all six Pokémon", async () => {
      const text = await page.locator("[data-walkthrough='pokemon-grid']").innerText();
      const missing = SPECIES.filter((s) => !text.includes(s));
      assert(!missing.length, `missing ${missing.join(", ")}`);
      return SPECIES.join(", ");
    });
    await ctx.step("Next slide leaves the overview", async () => {
      await page.getByRole("button", { name: "Next slide" }).click();
      await page.locator("[data-walkthrough='pokemon-grid']").waitFor({ state: "hidden" });
      await page.getByRole("button", { name: "Previous slide" }).click();
      await page.locator("[data-walkthrough='pokemon-grid']").waitFor();
    });
    await ctx.shoot(page, "report", page.locator("[data-walkthrough='pokemon-grid']"));

    const second = await ctx.visitor();
    await open(second, "/");
    await ctx.step("keyboard: Ctrl+Enter in the box opens the report", () => pasteTeam(second, () => second.locator("textarea").first().press("Control+Enter")));

    const third = await ctx.visitor();
    await open(third, "/");
    await ctx.step("sample card opens a report without pasting", async () => {
      await third.getByRole("button", { name: "Try Primal Groudon Sun sample team" }).click();
      await slideNav(third).waitFor();
      await third.locator("[data-walkthrough='pokemon-grid']").getByText("Xerneas").first().waitFor();
    });

    const returning = await ctx.visitor({ storage: { "vgc-has-visited": "1", "vgc-whats-new-v10": null } });
    await ctx.step("returning visitor: What's new opens and its Close button dismisses it", async () => {
      await returning.goto(BASE + "/");
      await banner(returning).waitFor();
      assert(!(await returning.locator("[aria-labelledby=whats-new-title]").isVisible()), "What's new opened over the cookie notice");
      await answerBanner(returning, "Reject all");
      await returning.locator("[aria-labelledby=whats-new-title]").waitFor();
      await closeWhatsNew(returning);
      assert(await returning.evaluate(() => localStorage.getItem("vgc-whats-new-v10")) === "1", "the dismissal was not stored");
    });
  },

  async "report-export"(ctx) {
    const page = await ctx.visitor();
    await open(page, "/");
    await pasteTeam(page);
    const menu = async (item) => {
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await page.getByRole("button", { name: item, exact: true }).click();
    };
    const download = async (click, name) => {
      const [file] = await Promise.all([page.waitForEvent("download", { timeout: 45000 }), click()]);
      const path = join(ctx.dir, name);
      await file.saveAs(path);
      return { bytes: readFileSync(path), suggested: file.suggestedFilename() };
    };
    const isPng = (b) => b.subarray(1, 4).toString() === "PNG";
    const ots = page.getByRole("dialog", { name: "Open Team Sheet" });

    await ctx.step("Settings > Visual OTS Sheet opens the sheet", async () => {
      await menu("Visual OTS Sheet");
      await ots.waitFor();
      const text = await ots.innerText();
      assert(SPECIES.every((s) => text.includes(s)), "a species is missing");
      assert(!/Nature|EVs/.test(text), "an open sheet must not show spreads");
    });
    await ctx.shoot(page, "ots-sheet");
    await ctx.step("Copy text OTS copies the team without spreads", async () => {
      await ots.getByRole("button", { name: "Copy text OTS" }).click();
      await ots.getByRole("button", { name: "Copied!" }).waitFor();
      const text = await page.evaluate(() => navigator.clipboard.readText());
      assert(text.includes("Incineroar @ Sitrus Berry") && !/EVs:|Nature/.test(text), `unexpected clipboard text: ${text.slice(0, 80)}`);
      return `${text.length} characters`;
    });
    await ctx.step("Download OTS PDF saves a PDF", async () => {
      const { bytes, suggested } = await download(() => ots.getByRole("button", { name: "Download OTS PDF" }).click(), "ots.pdf");
      assert(bytes.subarray(0, 5).toString() === "%PDF-", "not a PDF");
      return `${suggested}, ${bytes.length} bytes`;
    });
    await ctx.step("Save as PNG saves an image", async () => {
      const { bytes, suggested } = await download(() => ots.getByRole("button", { name: "Save as PNG" }).click(), "ots.png");
      assert(isPng(bytes), "not a PNG");
      return `${suggested}, ${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
    });
    await ots.getByRole("button", { name: "Close", exact: true }).click();
    await ctx.step("Settings > Copy Paste copies the full team with spreads", async () => {
      await menu("Copy Paste");
      const text = await page.evaluate(() => navigator.clipboard.readText());
      assert(/Careful Nature/.test(text) && /EVs:/.test(text), `unexpected clipboard text: ${text.slice(0, 80)}`);
      await page.getByRole("button", { name: "Settings", exact: true }).click(); // this item leaves the menu open
    });
    // The team is a Champions one, so the report starts in SP. The export follows the EV/SP switch.
    for (const [unit, name] of [["SP", "tournament-sp.png"], ["Stats", "tournament-stats.png"], ["EVs", "tournament-evs.png"]]) {
      await ctx.step(`Export Tournament (${unit}) saves an image`, async () => {
        if (unit === "EVs") await page.getByRole("button", { name: "EV — Show Effort Values" }).first().click();
        await menu(`Export Tournament (${unit})`);
        const { bytes, suggested } = await download(() => page.getByRole("button", { name: `Download PNG (${unit})` }).click(), name);
        assert(isPng(bytes), "not a PNG");
        return `${suggested}, ${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
      });
    }
    await ctx.step("Export All Slides opens the print dialog", async () => {
      await menu("Export All Slides");
      await page.waitForFunction(() => window.__printCalls === 1);
    });
  },

  async "champions-megas"(ctx) {
    const page = await ctx.visitor();
    await open(page, "/champions");
    for (const id of ["megas-reg-m-c", "megas-reg-m-b", "megas-reg-m-a"]) {
      await ctx.step(`hub group ${id} lists as many cards as it counts`, async () => {
        const heading = page.locator(`h3#${id}`);
        const count = Number(/\((\d+)\)/.exec(await heading.innerText())[1]);
        const cards = await heading.locator("xpath=..").locator("ul > li").count();
        assert(count > 0 && count === cards, `heading says ${count}, found ${cards}`);
        return `${cards} cards`;
      });
    }
    await ctx.shoot(page, "champions-hub");
    await ctx.step("a hub card opens its Mega page", async () => {
      await page.locator("a[href='/champions/mega-kangaskhan']").first().click();
      await page.waitForURL("**/champions/mega-kangaskhan");
      await page.getByRole("heading", { level: 1, name: "Mega Kangaskhan" }).waitFor();
      await page.getByRole("heading", { level: 2, name: "Base Stats" }).waitFor();
      return (await page.getByText("Legal in:").innerText()).trim();
    });
    await ctx.shoot(page, "mega-page");
    await open(page, "/");
    await pasteTeam(page);
    const regulation = page.getByLabel("Tournament regulation");
    await ctx.step("the report detects a Champions regulation for a Mega team", async () => {
      await page.waitForFunction(() => /^Reg M-/.test(document.querySelector("select[aria-label='Tournament regulation']")?.value ?? ""));
      return regulation.inputValue();
    });
    await ctx.step("the regulation selector changes the report from SP to EVs", async () => {
      const grid = page.locator("[data-walkthrough='pokemon-grid']");
      await regulation.selectOption("Reg M-C");
      await grid.getByText(/\bSP\b/).first().waitFor();
      await regulation.selectOption("Reg I");
      await grid.getByText(/\bSP\b/).first().waitFor({ state: "hidden" });
      await regulation.selectOption("Reg M-C");
      await grid.getByText(/\bSP\b/).first().waitFor();
    });
    await ctx.shoot(page, "report-reg-m-c");
  },

  async "explore-spreads"(ctx) {
    const page = await ctx.visitor();
    await open(page, "/explore");
    await ctx.step("/explore renders its heading and search box", async () => {
      await page.getByRole("heading", { level: 1 }).waitFor();
      await page.getByLabel("Search team reports").waitFor();
    });
    await ctx.step("a regulation chip puts the filter in the URL", async () => {
      await page.getByRole("button", { name: "M-C", exact: true }).click();
      await page.waitForURL(/regulation=Reg(\+|%20)M-C/);
    });
    await ctx.step("/explore lists public reports", () => page.locator("a[href^='/s/']").first().waitFor());
    await ctx.shoot(page, "explore");
    await open(page, "/explore/spreads");
    await ctx.step("/explore/spreads renders its heading", () => page.getByRole("heading", { level: 1, name: "Most-Used Pokémon" }).waitFor());
    await ctx.step("/explore/spreads ranks at least one Pokémon", () => page.locator("a[href^='/explore/spreads/']").first().waitFor());
    await ctx.shoot(page, "spreads");
  },

  async "consent-analytics"(ctx) {
    const sent = (phase) => ctx.analytics.filter((r) => r.phase === phase).flatMap((r) => r.events.map((e) => e.event)).filter(Boolean);
    const stored = (page) => page.evaluate(() => ({
      cookie: document.cookie.split("; ").filter((c) => c.startsWith("ph_")).length,
      local: Object.keys(localStorage).filter((k) => k.startsWith("ph_")).length,
    }));
    const waitForEvent = async (phase, event) => {
      for (let i = 0; i < 75 && !sent(phase).includes(event); i++) await sleep(200);
      assert(sent(phase).includes(event), `no ${event} in phase ${phase}`);
    };
    const visit = async (phase) => {
      const page = await ctx.visitor();
      ctx.phase = phase;
      await page.goto(BASE + "/");
      await banner(page).waitFor();
      return page;
    };

    const page = await visit("before-choice");
    await ctx.step("the banner offers all three choices", async () => {
      for (const name of ["Accept all", "Reject all", "Preferences"]) await banner(page).getByRole("button", { name, exact: true }).waitFor();
    });
    await ctx.shoot(page, "banner");
    await ctx.step("before a choice: anonymous $pageview, nothing stored", async () => {
      await waitForEvent("before-choice", "$pageview");
      const s = await stored(page);
      assert(s.cookie === 0 && s.local === 0, `stored ${JSON.stringify(s)}`);
      return [...new Set(sent("before-choice"))].join(", ");
    });
    await ctx.step("Accept all: PostHog stores its cookie and keys", async () => {
      ctx.phase = "after-accept";
      await answerBanner(page, "Accept all");
      await page.waitForFunction(() => document.cookie.includes("ph_") && Object.keys(localStorage).some((k) => k.startsWith("ph_")));
      return JSON.stringify(await stored(page));
    });
    await ctx.step("Accept all: later events are captured", async () => {
      await pasteTeam(page);
      await waitForEvent("after-accept", "team_created");
      return [...new Set(sent("after-accept"))].join(", ");
    });

    const rejecting = await visit("before-reject");
    await ctx.step("Reject all: nothing is stored, also after a reload", async () => {
      await answerBanner(rejecting, "Reject all");
      ctx.phase = "after-reject";
      await rejecting.reload();
      await waitForEvent("after-reject", "$pageview");
      assert(!(await banner(rejecting).isVisible()), "the banner came back");
      const s = await stored(rejecting);
      assert(s.cookie === 0 && s.local === 0, `stored ${JSON.stringify(s)}`);
    });
    await ctx.step("footer Cookie Settings reopens the preferences", async () => {
      await rejecting.goto(BASE + "/champions", { waitUntil: "networkidle" }); // home has no footer; a click before hydration is lost
      await rejecting.getByRole("button", { name: "Cookie Settings" }).click();
      await rejecting.locator("#cc-main .pm").waitFor();
    });

    const managing = await visit("before-manage");
    await ctx.step("Preferences: analytics is off until switched on", async () => {
      await banner(managing).getByRole("button", { name: "Preferences", exact: true }).click();
      const toggle = managing.locator("#cc-main .pm input.section__toggle[value=analytics]");
      await toggle.waitFor({ state: "attached" });
      assert(!(await toggle.isChecked()), "analytics is on by default");
      await toggle.locator("xpath=..").click(); // the label: the input itself is covered
      assert(await toggle.isChecked(), "the switch did not turn on");
      ctx.phase = "after-manage";
      await managing.locator("#cc-main .pm").getByRole("button", { name: "Save preferences" }).click();
      await managing.waitForFunction(() => document.cookie.includes("ph_"));
    });
  },
};

async function shots(paths) {
  assert(paths.length > 0 && paths.every((p) => p.startsWith("/")), "Give routes that start with /, for example: shots / /champions. In Git Bash put MSYS_NO_PATHCONV=1 first, or it rewrites / to a Windows path.");
  return withBrowser("shots", async (ctx) => {
    for (const path of paths) {
      const page = await ctx.visitor();
      await ctx.step(`${path} without banner or release notes`, async () => {
        await open(page, path);
        assert(!(await banner(page).isVisible()), "the cookie banner is visible");
        assert(!(await page.locator("[aria-labelledby=whats-new-title]").isVisible()), "the What's new dialog is visible");
        await ctx.shoot(page, path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home");
      });
    }
  });
}

const [command, ...args] = process.argv.slice(2);
const drive = () => {
  assert(Object.hasOwn(JOURNEYS, args[0] ?? ""), `Unknown feature. Use one of: ${Object.keys(JOURNEYS).join(", ")}`);
  return withBrowser(args[0], JOURNEYS[args[0]]);
};
const commands = { launch, doctor, drive, shots: () => shots(args), cleanup };
try {
  assert(Object.hasOwn(commands, command ?? ""), `Usage: node verify.mjs ${Object.keys(commands).join(" | ")}`);
  process.exitCode = (await commands[command]()) === false ? 1 : 0;
} catch (e) {
  console.error(`[verify] ${e.message}`);
  process.exitCode = 1;
}
