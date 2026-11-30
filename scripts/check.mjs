#!/usr/bin/env node
// Local pre-merge gate: eslint -> cold typecheck -> vitest -> next build.
// Each tool's JS entry runs under process.execPath (no npx/npm shims): the
// project path contains `&`, which breaks those shims on Windows.
//
// Usage: node scripts/check.mjs [--no-build] [--clean] [--only=lint,typecheck,test,build]
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export const STEPS = [
  { name: "lint", entry: "node_modules/eslint/bin/eslint.js", args: [] },
  { name: "typecheck", entry: "node_modules/typescript/bin/tsc", args: ["--noEmit", "--incremental", "false"] },
  { name: "test", entry: "node_modules/vitest/vitest.mjs", args: ["run"] },
  { name: "build", entry: "node_modules/next/dist/bin/next", args: ["build"] },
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
  if (noBuild) steps = steps.filter((s) => s !== "build");
  return { steps, clean };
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
  for (const step of STEPS.filter((s) => opts.steps.includes(s.name))) {
    const entry = join(ROOT, step.entry);
    console.log(`\n[check] ${step.name}: ${step.entry} ${step.args.join(" ")}`);
    const infosBefore = step.name === "build" ? tsbuildinfos() : null;
    const start = Date.now();
    const ok =
      existsSync(entry) &&
      spawnSync(process.execPath, [entry, ...step.args], { cwd: ROOT, stdio: "inherit" }).status === 0;
    if (!existsSync(entry)) console.error(`[check] missing ${step.entry} (run npm install)`);
    results.push({ name: step.name, ok, ms: Date.now() - start });
    if (infosBefore && opts.clean) cleanBuildOutput(infosBefore);
    if (!ok) break;
  }

  console.log("\nstep       result  time");
  for (const r of results) {
    console.log(`${r.name.padEnd(10)} ${(r.ok ? "PASS" : "FAIL").padEnd(7)} ${(r.ms / 1000).toFixed(1)}s`);
  }
  const skipped = opts.steps.slice(results.length);
  if (skipped.length) console.log(`(not run: ${skipped.join(", ")})`);
  process.exit(results.every((r) => r.ok) ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
