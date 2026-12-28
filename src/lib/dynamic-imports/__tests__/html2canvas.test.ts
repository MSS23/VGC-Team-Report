import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Guards the single dynamic root for `html2canvas-pro` (VGC-406).
 *
 * What this test can and cannot prove:
 *
 * - It **can** pin the source-level invariant that produces one async chunk:
 *   exactly one file in `src/` dynamically imports `html2canvas-pro`, and it
 *   is `src/lib/dynamic-imports/html2canvas.ts`. A second `import()` at
 *   another source location is what would give the bundler a second root.
 * - It **can** pin the runtime singleton: repeated `getHtml2Canvas()` calls
 *   resolve from one module evaluation.
 * - It **cannot** assert how many chunks Turbopack actually emits — that is a
 *   property of build output, not of anything importable here. Measuring it
 *   needs `next build` plus a scan of `.next/static/chunks`, which is what
 *   VGC-406 did by hand. This test guards the input to that result.
 */

/** `src/` — this file lives at `src/lib/dynamic-imports/__tests__/`. */
const SRC = join(__dirname, "..", "..", "..");

const SINGLETON = "lib/dynamic-imports/html2canvas.ts";
const PARSEABLE = /\.(ts|tsx|mts)$/;

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const abs = join(dir, entry);
    if (statSync(abs).isDirectory()) {
      // Test files are never bundled for the browser, and this file quotes the
      // specifier itself, so they are out of scope.
      if (entry === "__tests__" || entry === "node_modules") continue;
      sourceFiles(abs, out);
    } else if (PARSEABLE.test(entry)) {
      out.push(abs);
    }
  }
  return out;
}

/** Drop comments so a doc comment quoting an import is not read as an edge. */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !/^\s*\/\//.test(line))
    .join("\n");
}

/**
 * Every reference to `html2canvas-pro` in a file, split into the ones that
 * create a bundler root and the ones that are erased at compile time.
 *
 * `typeof import("html2canvas-pro")` is a TypeScript type query: it has no
 * runtime form and creates no chunk, so the singleton's own two type
 * annotations must not count against it. `import type … from` is erased too.
 */
function html2canvasProRefs(source: string): { roots: number; typeOnly: number } {
  const code = stripComments(source);
  let roots = 0;
  let typeOnly = 0;

  for (const match of code.matchAll(/["']html2canvas-pro["']/g)) {
    const before = code.slice(Math.max(0, match.index - 48), match.index);
    if (/typeof\s+import\s*\(\s*$/.test(before)) typeOnly++;
    else if (/\bimport\s+type\b[^;]*\sfrom\s+$/.test(before)) typeOnly++;
    else roots++;
  }

  return { roots, typeOnly };
}

describe("html2canvas-pro has exactly one dynamic root", () => {
  it("is imported from src/lib/dynamic-imports/html2canvas.ts and nowhere else", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(SRC)) {
      const rel = relative(SRC, file).replace(/\\/g, "/");
      if (rel === SINGLETON) continue;
      if (html2canvasProRefs(readFileSync(file, "utf8")).roots > 0) offenders.push(rel);
    }

    expect(
      offenders,
      "These files import `html2canvas-pro` directly, giving the bundler a second " +
        "dynamic root and a second copy of the library in the build output:\n  " +
        `${offenders.join("\n  ")}\nCall getHtml2Canvas() from ` +
        `@/lib/dynamic-imports/html2canvas instead.`,
    ).toEqual([]);
  });

  it("the singleton itself holds one runtime import and only type queries besides", () => {
    const refs = html2canvasProRefs(readFileSync(join(SRC, SINGLETON), "utf8"));
    expect(refs.roots).toBe(1);
    expect(refs.typeOnly).toBe(2);
  });

  it("has consumers, so the guard above is not vacuous", () => {
    const consumers = sourceFiles(SRC)
      .filter((file) => /getHtml2Canvas/.test(readFileSync(file, "utf8")))
      .map((file) => relative(SRC, file).replace(/\\/g, "/"))
      .filter((rel) => rel !== SINGLETON);

    // TeamCardExport.tsx, OTSSheetModal.tsx and lib/utils/export-report.ts at
    // the time of writing. The count is a floor, not an exact match.
    expect(consumers.length).toBeGreaterThanOrEqual(3);
  });

  it("classifies roots vs. erased type references", () => {
    expect(html2canvasProRefs(`const m = await import("html2canvas-pro");`)).toEqual({
      roots: 1,
      typeOnly: 0,
    });
    expect(html2canvasProRefs(`import h from "html2canvas-pro";`)).toEqual({
      roots: 1,
      typeOnly: 0,
    });
    expect(
      html2canvasProRefs(`let p: Promise<typeof import("html2canvas-pro").default> | null = null;`),
    ).toEqual({ roots: 0, typeOnly: 1 });
    expect(html2canvasProRefs(`// import "html2canvas-pro";`)).toEqual({ roots: 0, typeOnly: 0 });
  });
});

describe("getHtml2Canvas memoizes the import", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("returns the identical promise and evaluates the module once", async () => {
    const capture = vi.fn();
    const factory = vi.fn(() => ({ default: capture }));
    vi.doMock("html2canvas-pro", factory);

    const { getHtml2Canvas } = await import("../html2canvas");
    const first = getHtml2Canvas();
    const second = getHtml2Canvas();

    expect(second).toBe(first);
    expect(await first).toBe(capture);
    expect(await second).toBe(capture);
    expect(factory).toHaveBeenCalledTimes(1);
  });
});
