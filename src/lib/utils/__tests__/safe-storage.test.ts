// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SESSION_STORAGE_KEYS,
  STORAGE_KEYS,
  STORAGE_KEY_BUILDERS,
  isStorageAvailable,
  readSessionStorage,
  readSessionStorageJSON,
  readStorage,
  readStorageJSON,
  removeSessionStorage,
  removeStorage,
  writeSessionStorage,
  writeSessionStorageJSON,
  writeStorage,
  writeStorageJSON,
} from "@/lib/utils/safe-storage";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

function blockStorage() {
  const err = () => {
    throw new DOMException("blocked", "SecurityError");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(err);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(err);
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(err);
}

describe("safe-storage strings", () => {
  it("round-trips and removes", () => {
    expect(writeStorage("k", "v")).toBe(true);
    expect(readStorage("k")).toBe("v");
    expect(removeStorage("k")).toBe(true);
    expect(readStorage("k")).toBeNull();
  });

  it("swallows blocked storage", () => {
    blockStorage();
    expect(readStorage("k")).toBeNull();
    expect(writeStorage("k", "v")).toBe(false);
    expect(removeStorage("k")).toBe(false);
  });

  it("reports whether storage can be reached at all", () => {
    expect(isStorageAvailable()).toBe(true);
    blockStorage();
    expect(isStorageAvailable()).toBe(false);
  });
});

describe("safe-storage sessionStorage", () => {
  it("round-trips, removes, and parses JSON per tab", () => {
    expect(writeSessionStorage("k", "v")).toBe(true);
    expect(readSessionStorage("k")).toBe("v");
    expect(removeSessionStorage("k")).toBe(true);
    expect(readSessionStorage("k")).toBeNull();
    expect(writeSessionStorageJSON("j", { a: 1 })).toBe(true);
    expect(sessionStorage.getItem("j")).toBe('{"a":1}');
    expect(readSessionStorageJSON("j", null)).toEqual({ a: 1 });
  });

  it("swallows blocked storage and falls back", () => {
    const fallback = { a: 0 };
    blockStorage();
    expect(readSessionStorage("k")).toBeNull();
    expect(writeSessionStorage("k", "v")).toBe(false);
    expect(removeSessionStorage("k")).toBe(false);
    expect(readSessionStorageJSON("j", fallback)).toBe(fallback);
    expect(writeSessionStorageJSON("j", { a: 1 })).toBe(false);
  });
});

describe("safe-storage JSON", () => {
  it("parses stored JSON", () => {
    localStorage.setItem("k", '{"a":1}');
    expect(readStorageJSON("k", {})).toEqual({ a: 1 });
  });

  it("returns the fallback for missing, empty, bad or unreadable values", () => {
    const fallback = { roles: {} };
    expect(readStorageJSON("missing", fallback)).toBe(fallback);
    localStorage.setItem("empty", "");
    expect(readStorageJSON("empty", fallback)).toBe(fallback);
    localStorage.setItem("bad", "{nope");
    expect(readStorageJSON("bad", fallback)).toBe(fallback);
    blockStorage();
    expect(readStorageJSON("bad", fallback)).toBe(fallback);
  });

  // Regression: a stored literal `"null"` parsed to null and was returned as a
  // `T`, so the signature lied and callers that read a field off the result
  // (useTeamMeta's `meta.roles`) threw "cannot read properties of null" during
  // render. A stored `"null"` must read as absent, never as a present value.
  it("treats a stored \"null\" as absent, not as a value typed T", () => {
    const fallback = { roles: {}, summary: "" };
    localStorage.setItem("nullish", "null");
    const result = readStorageJSON("nullish", fallback);
    expect(result).toBe(fallback);
    expect(result).not.toBeNull();
    // What the crashing caller actually does with the result.
    expect(result.roles).toEqual({});
  });

  it("keeps falsy-but-real stored values instead of falling back", () => {
    localStorage.setItem("zero", "0");
    expect(readStorageJSON<number>("zero", 7)).toBe(0);
    localStorage.setItem("false", "false");
    expect(readStorageJSON<boolean>("false", true)).toBe(false);
  });

  it("writes the same string as the inline JSON.stringify call", () => {
    expect(writeStorageJSON("k", ["a", "b"])).toBe(true);
    expect(localStorage.getItem("k")).toBe('["a","b"]');
  });

  it("reports quota and stringify failures", () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(writeStorageJSON("k", cyclic)).toBe(false);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(writeStorageJSON("k", { a: 1 })).toBe(false);
  });
});

// Changing any of these orphans users' saved data, so pin them verbatim.
describe("storage key strings", () => {
  it("match the inline keys exactly", () => {
    expect(STORAGE_KEYS).toMatchInlineSnapshot(`
      {
        "championsBannerDismissed": "vgc-champions-banner-dismissed",
        "darkMode": "vgc-dark-mode",
        "displayName": "vgc-display-name",
        "draftId": "vgc-draft-id",
        "genTheme": "vgc-gen-theme",
        "hasVisited": "vgc-has-visited",
        "hideStatColorNote": "vgc.display.hideStatColorNote",
        "installDismissed": "vgc-install-dismissed",
        "internalUser": "vgc-internal-user",
        "notificationPreferencesLegacy": "vgc-notification-preferences",
        "pasteHintSeen": "vgc-paste-hint-seen",
        "pushOwner": "vgc-push-owner",
        "reportLang": "vgc-report-lang",
        "sessionId": "vgc-session-id",
        "shareTokens": "vgc-share-tokens",
        "signUpTracked": "vgc-sign-up-tracked",
        "swipeHintSeen": "vgc-swipe-hint-seen",
        "teamPaste": "vgc-team-paste-v2",
        "teamPastePublished": "vgc-team-paste-published-v2",
        "teamPasteSavedAt": "vgc-team-paste-saved-at-v2",
        "teamPasteSource": "vgc-team-paste-source-v2",
        "utmAttribution": "vgc-utm-attribution",
        "visited": "vgc-visited",
        "walkthroughSeen": "vgc-walkthrough-seen",
        "whatsNewSeen": "vgc-whats-new-v10",
      }
    `);
  });

  it("match the inline sessionStorage keys exactly", () => {
    expect(SESSION_STORAGE_KEYS).toMatchInlineSnapshot(`
      {
        "chunkReload": "chunk-reload",
        "spotlight": "vgc-spotlight",
      }
    `);
  });

  it("builds per-team keys from sorted species, like the hooks do", () => {
    const team = ["incineroar", "amoonguss"];
    expect(STORAGE_KEY_BUILDERS.calcs(team)).toBe("vgc-calcs-v2-amoonguss,incineroar");
    expect(STORAGE_KEY_BUILDERS.meta(team)).toBe("vgc-meta-v2-amoonguss,incineroar");
    expect(STORAGE_KEY_BUILDERS.notes(team)).toBe("vgc-notes-v2-amoonguss,incineroar");
    expect(STORAGE_KEY_BUILDERS.matchupPlans(team)).toBe("vgc-matchup-plans-v2-amoonguss,incineroar");
    expect(STORAGE_KEY_BUILDERS.hiddenSlides(team)).toBe("vgc-hidden-slides-v2-amoonguss,incineroar");
    expect(team).toEqual(["incineroar", "amoonguss"]);
    expect(STORAGE_KEY_BUILDERS.shareCtaDismissed("abc")).toBe("vgc-share-cta-dismissed:abc");
  });
});
