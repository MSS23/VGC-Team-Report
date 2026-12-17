import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { existsSync, readFileSync } from "fs";
import path from "path";
import { describe, expect, it, vi } from "vitest";

/**
 * Regression guard for the homepage prerender.
 *
 * `/` is the page search engines and AI assistants fetch for every brand and
 * category query. Three times it has shipped with no content in the static
 * HTML: `HomePageClient` calls `useSearchParams()`, Next.js bails the client
 * subtree out to the nearest Suspense fallback during prerender, and every
 * static section was passed *into* that subtree as a prop — so
 * `.next/server/app/index.html` carried 31KB of script tags, 91 visible
 * characters ("… Skip to content Loading team builder...") and zero headings.
 * Two earlier refactors moved that code around without moving it out of the
 * boundary and were believed to have fixed it.
 *
 * So this test measures the thing that actually matters — rendered visible
 * text — the same way the audit did: drop script/style/template blocks and
 * comments, drop tags, unescape entities, collapse whitespace, count what is
 * left. If someone puts the landing copy back inside the client tree, the
 * character count collapses and this fails.
 */

vi.mock("next/link", () => ({
  default: ({ children, ...rest }: { children?: ReactNode } & Record<string, unknown>) =>
    createElement("a", rest, children),
}));

import { LandingShell } from "@/components/home/LandingShell";

/** Visible characters a crawler that does not execute JavaScript would read. */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<template[\s\S]*?<\/template>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&[a-zA-Z]+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function countTag(html: string, tag: string): number {
  return (html.match(new RegExp(`<${tag}[\\s>]`, "gi")) ?? []).length;
}

describe("homepage server-rendered shell", () => {
  const html = renderToStaticMarkup(createElement(LandingShell));
  const text = visibleText(html);

  it("renders enough visible prose for a crawler to understand the product", () => {
    // The broken builds measured 91. Anything near that means the copy is
    // trapped inside the client tree again.
    expect(text.length).toBeGreaterThanOrEqual(1200);
  });

  it("renders exactly one h1 and at least three h2 headings", () => {
    expect(countTag(html, "h1")).toBe(1);
    expect(countTag(html, "h2")).toBeGreaterThanOrEqual(3);
  });

  it("states what a VGC team report is, not just a loading message", () => {
    expect(text).toContain("VGC Team Report");
    expect(text).toContain("What is a VGC team report?");
    expect(text).not.toMatch(/^VGC Team Report[^.]*Loading team builder\.\.\.$/);
  });

  it("does not hide the prose from sighted visitors", () => {
    // sr-only is fine for the loading status, never for the content itself.
    expect(html).not.toMatch(/class="[^"]*sr-only[^"]*"[^>]*>\s*<h[12]/i);
    const srOnlyText = [...html.matchAll(/class="[^"]*\bsr-only\b[^"]*"[^>]*>([^<]*)/gi)]
      .map((m) => m[1])
      .join(" ");
    expect(visibleText(srOnlyText).length).toBeLessThan(60);
  });
});

/**
 * The real artifact. Skipped when there is no build in the tree — CI runs
 * typecheck/lint/vitest without `next build`, and `npm run check` runs vitest
 * before the build — but it is the authoritative check after a local build.
 */
const builtHtml = path.join(process.cwd(), ".next", "server", "app", "index.html");
const hasBuild = existsSync(builtHtml);

describe.skipIf(!hasBuild)("prerendered .next/server/app/index.html", () => {
  it("ships real content, one h1 and headings to non-JS crawlers", () => {
    const built = readFileSync(builtHtml, "utf8");
    const text = visibleText(built);
    expect({
      visibleChars: text.length,
      h1: countTag(built, "h1"),
      h2: countTag(built, "h2"),
    }).toEqual({
      visibleChars: expect.any(Number),
      h1: 1,
      h2: expect.any(Number),
    });
    expect(text.length).toBeGreaterThanOrEqual(800);
    expect(countTag(built, "h2")).toBeGreaterThanOrEqual(3);
    expect(text).toContain("What is a VGC team report?");
  });
});
