/**
 * Regression: the Content-Security-Policy had no Microsoft Clarity hosts, so
 * the browser blocked Clarity even after the visitor accepted analytics.
 * Hosts: https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-csp
 */

import { buildCustomRoute } from "next/dist/lib/build-custom-route";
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

/** The headers of a path, by the rules that Next.js writes into the build. The last rule for a key wins. */
async function headersOf(path: string) {
  const { default: nextConfig } = await import("../../next.config");
  const found = new Map<string, string>();
  for (const rule of await nextConfig.headers!()) {
    if (new RegExp(buildCustomRoute("header", rule).regex).test(path)) for (const { key, value } of rule.headers) found.set(key, value);
  }
  return found;
}

// Every embed that the share dialog offers was blocked. Nothing else may be framed.
describe("framing", () => {
  it.each(["/embed/abcd1234", "/embed/abcd1234/"])("%s may be shown in a frame on any site", async (path) => {
    const headers = await headersOf(path);
    expect(headers.has("X-Frame-Options")).toBe(false);
    expect(headers.get("Content-Security-Policy")).toContain("frame-ancestors *;");
    expect(headers.get("Content-Security-Policy")).toContain("script-src 'self'");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it.each([
    "/", "/s/abcd1234", "/q/abcd1234", "/dashboard", "/explore", "/api/share/abcd1234",
    "/embed", "/embed/", "/embed/abcd1234/more", "/embed/short", "/embed/abcd1234extra",
    "/embedded", "/embedded/abcd1234", "/embed-abcd1234", "/embed.html", "/embed%2Fabcd1234", "/s/embed/abcd1234", "/api/embed/abcd1234", "//embed/abcd1234",
  ])("%s may not", async (path) => {
    const headers = await headersOf(path);
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none';");
  });
});
