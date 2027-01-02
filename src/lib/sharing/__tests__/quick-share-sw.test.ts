import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

// Regression: the lists of an account were cached without the account. The next person
// on the browser got them, and a resumed draft was an old copy that autosave then stored.
it.each([
  ["guest reports, so offline caches cannot bypass expiry", "/q/abcdef", "navigate"],
  ["the drafts of an account", "/api/user/drafts", "cors"],
  ["the reports of an account", "/api/user/reports", "cors"],
  ["saved reports", "/api/user/saved", "cors"],
  ["shared reports", "/api/user/collaborations", "cors"],
])("leaves %s network-only", (_name, path, mode) => {
  const listeners = new Map<string, (event: unknown) => void>();
  const cacheOpen = vi.fn();
  runInNewContext(readFileSync(resolve("public/sw.js"), "utf8"), {
    URL,
    self: { location: { origin: "https://example.test" }, addEventListener: (name: string, callback: (event: unknown) => void) => listeners.set(name, callback) },
    caches: { open: cacheOpen },
  });
  const respondWith = vi.fn();
  listeners.get("fetch")!({ request: { method: "GET", url: `https://example.test${path}`, mode }, respondWith });
  expect(respondWith).not.toHaveBeenCalled();
  expect(cacheOpen).not.toHaveBeenCalled();
});
