#!/usr/bin/env node
// Local pre-merge gate: eslint -> cold typecheck -> vitest -> next build ->
// Playwright smoke. Build and smoke run without the secrets in .env.local.
// Each tool's JS entry runs under process.execPath (no npx/npm shims): the
// project path contains `&`, which breaks those shims on Windows.
//
// Usage: node scripts/check.mjs [--no-build] [--clean] [--only=lint,typecheck,test,build,smoke]
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gateEnv } from "./gate-env.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export const STEPS = [
  { name: "lint", entry: "node_modules/eslint/bin/eslint.js", args: [] },
  { name: "typecheck", entry: "node_modules/typescript/bin/tsc", args: ["--noEmit", "--incremental", "false"] },
  // Cold page imports can pass vitest's 5 s default while other agents load this PC.
  { name: "test", entry: "node_modules/vitest/vitest.mjs", args: ["run", "--testTimeout=20000"] },
  { name: "build", entry: "node_modules/next/dist/bin/next", args: ["build"], isolated: true },
  { name: "smoke", entry: "scripts/smoke.mjs", args: [] },
];
const STEP_NAMES = STEPS.map((s) => s.name);

/** Parse CLI flags into { steps: string[], clean: boolean }. Throws on bad input. */
export function parseArgs(argv) {
  let only = null;
  let noBuild = false;
  let clean = false;
  for (const arg of argv) {
    if (arg === "--no-build") noBuild = true;
    else if (arg === "--clean") clean = true;
    else if (arg.startsWith("--only=")) {
      only = arg.slice("--only=".length).split(",").map((s) => s.trim()).filter(Boolean);
      const unknown = only.filter((s) => !STEP_NAMES.includes(s));
      if (unknown.length || only.length === 0) {
        throw new Error(`--only expects a comma list of: ${STEP_NAMES.join(", ")} (got "${arg}")`);
      }
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  let steps = only ? STEP_NAMES.filter((s) => only.includes(s)) : [...STEP_NAMES];
  if (noBuild) {
    const kept = steps.filter((s) => s !== "build" && s !== "smoke");
    if (steps.length > 0 && kept.length === 0) {
      throw new Error(`--no-build cancels every step selected by --only (${steps.join(", ")}): nothing would run`);
    }
    steps = kept;
  }
  return { steps, clean };
}

/** Exit code for a finished run. A run that executed no steps is never a pass. */
export function exitCode(results) {
  if (results.length === 0) return 2;
  return results.every((r) => r.ok) ? 0 : 1;
}

/** What --clean will actually do once the steps are resolved: "off" | "clean" | "noop". */
export function cleanMode({ steps, clean }) {
  if (!clean) return "off";
  return steps.includes("build") ? "clean" : "noop";
}

const tsbuildinfos = () => new Set(readdirSync(ROOT).filter((f) => f.endsWith(".tsbuildinfo")));

function cleanBuildOutput(before) {
  rmSync(join(ROOT, ".next"), { recursive: true, force: true });
  for (const f of tsbuildinfos()) if (!before.has(f)) rmSync(join(ROOT, f), { force: true });
  console.log("\n[check] --clean: removed .next and new root *.tsbuildinfo");
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[check] ${err.message}`);
    process.exit(2);
  }

  const results = [];
  const infosBefore = tsbuildinfos();
  for (const step of STEPS.filter((s) => opts.steps.includes(s.name))) {
    const entry = join(ROOT, step.entry);
    console.log(`\n[check] ${step.name}: ${step.entry} ${step.args.join(" ")}`);
    const start = Date.now();
    const ok =
      existsSync(entry) &&
      spawnSync(process.execPath, [entry, ...step.args], {
        cwd: ROOT,
        stdio: "inherit",
        env: step.isolated ? gateEnv(ROOT) : process.env,
      }).status === 0;
    if (!existsSync(entry)) console.error(`[check] missing ${step.entry} (run npm install)`);
    results.push({ name: step.name, ok, ms: Date.now() - start });
    if (!ok) break;
  }
  if (opts.clean && results.some((r) => r.name === "build")) cleanBuildOutput(infosBefore);

  console.log("\nstep       result  time");
  for (const r of results) {
    console.log(`${r.name.padEnd(10)} ${(r.ok ? "PASS" : "FAIL").padEnd(7)} ${(r.ms / 1000).toFixed(1)}s`);
  }
  const skipped = opts.steps.slice(results.length);
  if (skipped.length) console.log(`(not run: ${skipped.join(", ")})`);
  if (cleanMode(opts) === "noop") console.log("[check] --clean: nothing to clean (the build step did not run)");
  if (results.length === 0) console.error("[check] no steps ran — this is NOT a pass. Check your --only/--no-build flags.");
  process.exit(exitCode(results));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
