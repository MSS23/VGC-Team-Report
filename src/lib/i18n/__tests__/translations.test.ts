import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LANGUAGES } from "..";
import en from "../translations/en";
import es from "../translations/es";
import fr from "../translations/fr";
import itLocale from "../translations/it";
import ja from "../translations/ja";
import ko from "../translations/ko";
import zh from "../translations/zh";

// `it` is vitest's test function here, so the Italian module is aliased.
const LOCALES = { en, fr, it: itLocale, es, ja, ko, zh } as const;
type Locale = keyof typeof LOCALES;
const NON_ENGLISH = (Object.keys(LOCALES) as Locale[]).filter((l) => l !== "en");

/**
 * VGC-361: the coverage charts and the comment section hardcoded English, so
 * VGC-347 deleted their keys as orphans. These are the keys that wired them
 * back up — every one of them has to be translated in all six non-English
 * locales, or those panels silently fall back to English again.
 */
const VGC_361_KEYS = [
  // Shared chart chrome
  "pokemonColumnHeader", "highlightTypeColumn", "legendNeutral",
  // Offensive coverage chart
  "offensiveProfile", "offensiveCoverageDesc", "offensiveDescSuperEffective",
  "offensiveDescDoubleSe", "noSeCoverage", "hitSeCount", "teamSeCoverageRow",
  "legendDoubleSe", "legendSuperEffective", "legendNotVeryEffective", "legendNoEffect",
  // Defensive coverage chart
  "defensiveProfile", "defensiveCoverageDesc", "defensiveDescDoubleWeak",
  "weakCountBadge", "resistCountBadge", "teamWeakRow", "legendDoubleWeak",
  "legendWeak", "legendResist", "legendDoubleResist", "legendImmune",
  // Comment section
  "comments", "displayNameLabel", "commentLabel", "commentPlaceholder",
  "postComment", "postingComment", "commentPosted", "commentPostFailed",
  "noComments", "loadMoreComments", "deleteComment", "flagComment",
  "flagThisComment", "flag",
] as const satisfies readonly (keyof typeof en)[];

/** Interpolated at the call site with `.replace()`, so the token must survive. */
const PLACEHOLDERS: Partial<Record<(typeof VGC_361_KEYS)[number], string>> = {
  highlightTypeColumn: "{type}",
  hitSeCount: "{count}",
  weakCountBadge: "{count}",
  resistCountBadge: "{count}",
  deleteComment: "{name}",
  flagComment: "{name}",
};

/**
 * Keys a locale may legitimately share with English — only where the word is
 * genuinely identical in that language, never as a licence to ship English.
 */
const MAY_MATCH_ENGLISH: Partial<Record<Locale, readonly string[]>> = {
  fr: ["pokemonColumnHeader"], // "Pokémon" is the same word
  it: ["pokemonColumnHeader"],
  es: ["pokemonColumnHeader"],
};

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8");

describe("translation files", () => {
  it("covers every supported language", () => {
    expect(Object.keys(LOCALES).sort()).toEqual(LANGUAGES.map((l) => l.code).slice().sort());
  });

  it.each(NON_ENGLISH)("%s defines every key English defines", (locale) => {
    expect(Object.keys(LOCALES[locale]).sort()).toEqual(Object.keys(en).sort());
  });

  // An empty text shows English in the middle of a translated page.
  it.each(Object.keys(LOCALES) as Locale[])("%s has no empty text, and keeps the placeholders of English", (locale) => {
    const tokens = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const [key, text] of Object.entries(LOCALES[locale])) {
      expect(text.trim(), `${locale}.${key} is empty`).not.toBe("");
      expect(tokens(text), `${locale}.${key} placeholders`).toEqual(tokens(en[key as keyof typeof en]));
    }
  });
});

describe("VGC-361 coverage-chart and comment keys", () => {
  it("are all present in English", () => {
    for (const key of VGC_361_KEYS) {
      expect(en[key], key).toBeTruthy();
    }
  });

  it.each(NON_ENGLISH)("%s translates all of them — no empty stubs, no English copies", (locale) => {
    const t = LOCALES[locale] as Record<string, string>;
    const allowed = MAY_MATCH_ENGLISH[locale] ?? [];
    for (const key of VGC_361_KEYS) {
      // An empty string is the stub the provider masks with English fallback.
      expect(t[key], `${locale}.${key} is an empty stub`).toBeTruthy();
      if (!allowed.includes(key)) {
        expect(t[key], `${locale}.${key} is still the English string`).not.toBe(en[key]);
      }
    }
  });

  it.each(Object.keys(LOCALES) as Locale[])("%s keeps every interpolation placeholder", (locale) => {
    const t = LOCALES[locale] as Record<string, string>;
    for (const [key, token] of Object.entries(PLACEHOLDERS)) {
      expect(t[key], `${locale}.${key} lost ${token}`).toContain(token);
    }
  });
});

// A message that asks the reader to act must be in their language.
it.each(NON_ENGLISH)("%s translates the failure messages of copy and export", (locale) => {
  for (const key of ["copyFailed", "exportFailed"] as const) {
    expect(LOCALES[locale][key], key).toBeTruthy();
    expect(LOCALES[locale][key], key).not.toBe(en[key]);
  }
});

describe("components that used to hardcode English (VGC-361)", () => {
  const SOURCES = {
    "src/components/report/OffensiveCoverageChart.tsx": [
      "Offensive Profile", "Best coverage each", "no SE coverage", "hit SE",
      "Team SE", "Double SE", "Super effective", "Neutral", "Not very effective", "No effect",
    ],
    "src/components/report/DefensiveCoverageChart.tsx": [
      "Defensive Profile", "How each Pok", "double weaknesses", "weak</span>",
      "Team Weak", "Double weak", "Resist", "Double resist", "Immune",
    ],
    "src/components/social/CommentSection.tsx": [
      "No comments yet. Be the first!", "Share your thoughts on this team",
      "Post Comment", "Posting...", "Comment posted!", "Failed to post comment",
      "Display name (optional)", "Load more comments", "Flag this comment",
    ],
  };

  it.each(Object.keys(SOURCES))("%s reads its copy from the translation hook", (file) => {
    const source = read(file);
    expect(source).toContain('from "@/lib/i18n"');
    expect(source).toContain("useTranslation()");
    // Blank out the `t.someKey` references first: key names such as
    // `legendNeutral` contain the very English words being searched for.
    const copy = source.replace(/\bt\.[A-Za-z0-9]+/g, "T");
    for (const literal of SOURCES[file as keyof typeof SOURCES]) {
      expect(copy, `${file} still hardcodes "${literal}"`).not.toContain(literal);
    }
  });
});
