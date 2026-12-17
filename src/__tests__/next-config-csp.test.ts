/**
 * Regression: the Content-Security-Policy had no Microsoft Clarity hosts, so
 * the browser blocked Clarity even after the visitor accepted analytics.
 * Hosts: https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-csp
 */

import { afterEach, describe, it, expect, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** next.config.ts reads NODE_ENV when it loads, so each call re-imports it. */
async function cspDirectives(nodeEnv: "production" | "development"): Promise<Map<string, string[]>> {
  vi.stubEnv("NODE_ENV", nodeEnv);
  vi.resetModules();
  const { default: nextConfig } = await import("../../next.config");
  const rules = await nextConfig.headers!();
  const csp = rules
    .find((rule) => rule.source === "/(.*)")!
    .headers.find((header) => header.key === "Content-Security-Policy")!.value;
  return new Map(
    csp.split(";").map((part) => {
      const [name, ...sources] = part.trim().split(/\s+/);
      return [name, sources];
    }),
  );
}

/** CSP host matching for the `https://host` and `https://*.host` forms used here. */
function allows(sources: string[], url: string): boolean {
  const { origin, hostname } = new URL(url);
  return sources.some((source) =>
    source.startsWith("https://*.")
      ? hostname.endsWith(source.slice("https://*".length))
      : source === origin,
  );
}

describe("Content-Security-Policy", () => {
  it.each(["script-src", "connect-src", "img-src"])("%s lets Microsoft Clarity through", async (name) => {
    const sources = (await cspDirectives("production")).get(name)!;
    expect(allows(sources, "https://www.clarity.ms/tag/abc")).toBe(true);
    expect(allows(sources, "https://e.clarity.ms/collect")).toBe(true);
    expect(allows(sources, "https://c.bing.com/c.gif")).toBe(true);
    expect(allows(sources, "https://clarity.ms.evil.example/x.js")).toBe(false);
  });

  it("lets the browser call Gemini for the team photo import, in connect-src only", async () => {
    const directives = await cspDirectives("production");
    const allowing = [...directives].filter(([, sources]) => allows(sources, "https://generativelanguage.googleapis.com/v1beta"));
    expect(allowing.map(([name]) => name)).toEqual(["connect-src"]);
  });

  it("allows eval in scripts in development only, never in production", async () => {
    // The development half proves the stubbed NODE_ENV really reaches the config.
    expect((await cspDirectives("development")).get("script-src")).toContain("'unsafe-eval'");
    expect((await cspDirectives("production")).get("script-src")).not.toContain("'unsafe-eval'");
  });
});
