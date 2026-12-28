/**
 * Singleton dynamic-import wrapper around `html2canvas-pro`.
 *
 * This file holds the only `import("html2canvas-pro")` in the source tree —
 * every consumer calls `getHtml2Canvas()` instead. That buys two things:
 *
 * - **At runtime**, every caller awaits the same promise, so the library is
 *   fetched, parsed and evaluated once however many components export to PNG.
 * - **At build time**, one dynamic root means one async chunk. Measured
 *   against the Turbopack output on 2026-12-28: exactly one client chunk
 *   contains html2canvas-pro 2.0.2 (220 KB raw / 52.7 KB gzipped) and no other
 *   chunk contains any of its code.
 *
 * This docstring used to say "webpack chunk". The project has built with
 * Turbopack since Next.js 16; the chunking conclusion still holds, but the
 * bundler name did not, so do not reason about Turbopack output from webpack
 * assumptions. A second `import("html2canvas-pro")` elsewhere would be a
 * second dynamic root — `__tests__/html2canvas.test.ts` fails if one appears.
 *
 * Look-alike in the build output, not a duplicate of this library (VGC-406):
 * jsPDF declares the *legacy* `html2canvas` 1.4.1 as an optional dependency
 * and dynamically imports it inside `doc.html()`. npm installs it, so
 * Turbopack emits a chunk for it too (193 KB raw / 43.6 KB gzipped). Nothing in
 * this repo calls `doc.html()` — the OTS sheet draws vector PDF text — so no
 * browser ever requests that chunk and it costs users no bytes.
 */
let html2canvasPromise: Promise<typeof import("html2canvas-pro").default> | null = null;

export function getHtml2Canvas(): Promise<typeof import("html2canvas-pro").default> {
  if (!html2canvasPromise) {
    html2canvasPromise = import("html2canvas-pro").then((m) => m.default);
  }
  return html2canvasPromise;
}
