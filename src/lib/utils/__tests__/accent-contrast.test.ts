// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ACCENT_THEMES, applyAccentTheme } from "@/lib/accent-themes";

/**
 * Contrast guard for the accent system (VGC-315 / VGC-316).
 *
 * Both tickets were regressions of the same shape: a colour pair that nobody
 * had ever multiplied out. `bg-accent text-white` measured 1.40–2.72 : 1 in
 * dark mode across all 17 possible accents, and light mode failed for 7 of
 * the 9 gen themes. Separately, the `dark:` variant was never declared, so
 * Tailwind v4's built-in fallback pointed 142 `dark:` utilities at
 * `prefers-color-scheme` while the app themes off a `data-dark-mode`
 * attribute — the two desync the moment anyone uses the theme toggle.
 *
 * The accent values live in four places that must agree (globals.css, the
 * blocking bootstrap in layout.tsx, GEN_PRESETS in useTheme.ts and PALETTES
 * in random-accent.ts), none of which is importable as data. So this reads
 * them as text — the same approach random-accent.test.ts already uses for
 * globals.css — and does the WCAG arithmetic.
 */

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf-8");
const GLOBALS_CSS = read("src/app/globals.css");
const USE_THEME = read("src/hooks/useTheme.ts");
const LAYOUT = read("src/app/layout.tsx");
const RANDOM_ACCENT = read("src/lib/utils/random-accent.ts");

// ── WCAG 2.1 relative luminance / contrast ratio ────────────────────

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  expect(full, `not a 6-digit hex: ${hex}`).toMatch(/^[0-9a-fA-F]{6}$/);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const AA_NORMAL = 4.5;

/** Page backgrounds the accent is used as TEXT on, in light mode. */
const LIGHT_BACKGROUND = "#FAF9F6";

// ── token extraction ────────────────────────────────────────────────

/** Read a custom property out of a specific selector block in globals.css. */
function cssToken(selector: string, prop: string): string {
  const block = GLOBALS_CSS.split(selector)[1];
  expect(block, `selector not found in globals.css: ${selector}`).toBeTruthy();
  const m = block.slice(0, block.indexOf("}")).match(
    new RegExp(`${prop}:\\s*(#[0-9a-fA-F]{3,8})`)
  );
  expect(m, `${prop} not found in ${selector}`).toBeTruthy();
  return m![1];
}

const FG_LIGHT = cssToken(":root {", "--accent-foreground");
const FG_DARK = cssToken("[data-dark-mode] {", "--accent-foreground");

/**
 * The two mode palettes, read from the stylesheet so the guard tracks the
 * tokens rather than a copy of them. `:root` is light; `[data-dark-mode]`
 * re-declares the same names.
 */
const MODES = {
  light: {
    background: cssToken(":root {", "--background"),
    card: cssToken(":root {", "--surface"),
    text: cssToken(":root {", "--text-primary"),
    ink: FG_LIGHT,
  },
  dark: {
    background: cssToken("[data-dark-mode] {", "--background"),
    card: cssToken("[data-dark-mode] {", "--surface"),
    text: cssToken("[data-dark-mode] {", "--text-primary"),
    ink: FG_DARK,
  },
} as const;

/** GEN_PRESETS in useTheme.ts: nine `accent` / `accentDark` pairs. */
function genPresets(): Record<string, { light: string; dark: string }> {
  const out: Record<string, { light: string; dark: string }> = {};
  for (const m of USE_THEME.matchAll(
    /(gen[1-9]): \{[\s\S]*?accent: "(#[0-9a-fA-F]{6})"[\s\S]*?accentDark: "(#[0-9a-fA-F]{6})"/g
  )) {
    out[m[1]] = { light: m[2], dark: m[3] };
  }
  return out;
}

/** PALETTES in random-accent.ts: eight `accent` / `darkAccent` pairs. */
function randomPalettes(): Record<string, { light: string; dark: string }> {
  const out: Record<string, { light: string; dark: string }> = {};
  for (const m of RANDOM_ACCENT.matchAll(
    /name: "(\w+)",\s*accent: "(#[0-9a-fA-F]{6})",[^}]*?darkAccent: "(#[0-9a-fA-F]{6})"/g
  )) {
    out[m[1]] = { light: m[2], dark: m[3] };
  }
  return out;
}

const GENS = genPresets();
const PALETTES = randomPalettes();

// ── VGC-316: the dark variant must be wired to the attribute ────────

describe("dark-mode variant wiring (VGC-316)", () => {
  // REGRESSION: globals.css declared only the `creator` and `presenting`
  // custom variants, so Tailwind v4 fell back to its built-in
  // `@media (prefers-color-scheme: dark)` for `dark:`. The app sets a
  // `data-dark-mode` attribute instead, with localStorage beating the OS, so
  // toggling the theme desynced the two signals: app-dark/OS-light left 40 of
  // 122 `dark:text-*` pairs showing their light colour on #141428 (worst
  // 1.87 : 1) and app-light/OS-dark put all 122 pale colours on #FAF9F6
  // (worst 1.25 : 1).
  it("declares @custom-variant dark against [data-dark-mode]", () => {
    const m = GLOBALS_CSS.match(/@custom-variant\s+dark\s+\(([^)]*)\)/);
    expect(m, "globals.css must declare `@custom-variant dark`").toBeTruthy();
    expect(m![1]).toContain("[data-dark-mode]");
    expect(m![1]).not.toContain("prefers-color-scheme");
  });

  // Nothing in the app ever adds a `dark` CLASS — useDarkMode.ts toggles the
  // attribute — so any `.dark` selector is dead code that silently drops its
  // dark-mode treatment.
  it("has no `.dark` class selectors left in globals.css", () => {
    const dead = GLOBALS_CSS.match(/(?:^|[\s(:])\.dark[\s.,:)[]/gm);
    expect(dead ?? [], `dead \`.dark\` selectors: ${dead?.join(", ")}`).toHaveLength(0);
  });

  it("detects dark mode from the attribute, not a class, when exporting", () => {
    // Strip comments: the fix documents the old call by name, so a raw
    // substring search would match its own changelog.
    const src = read("src/lib/utils/export-report.ts")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(src).toContain('hasAttribute("data-dark-mode")');
    expect(src).not.toContain('classList.contains("dark")');
  });
});

// ── VGC-315: every accent must be legible under --accent-foreground ─

describe("accent foreground contrast (VGC-315)", () => {
  it("defines --accent-foreground in both modes and exposes it to Tailwind", () => {
    expect(FG_LIGHT).toBeTruthy();
    expect(FG_DARK).toBeTruthy();
    // Without the @theme mapping there is no `text-accent-foreground` utility.
    expect(GLOBALS_CSS).toContain("--color-accent-foreground: var(--accent-foreground)");
  });

  it("found all nine gen presets and all eight random palettes", () => {
    expect(Object.keys(GENS)).toHaveLength(9);
    expect(Object.keys(PALETTES)).toHaveLength(8);
  });

  const all = () => [
    ...Object.entries(GENS).map(([k, v]) => [`gen:${k}`, v] as const),
    ...Object.entries(PALETTES).map(([k, v]) => [`random:${k}`, v] as const),
  ];

  // REGRESSION: `bg-accent text-white` measured 1.40 : 1 (gen3, white on the
  // #86efac pastel) through 2.72 : 1 in dark mode — the primary CTA on every
  // page was effectively invisible. Dark mode now inks with #0B0B1A.
  it.each(all())("%s: dark accent clears AA under --accent-foreground", (_name, v) => {
    expect(contrast(FG_DARK, v.dark)).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  // REGRESSION: light mode failed too, for 7 of the 9 gen themes (gen5 was
  // 2.77 : 1) and 4 of the 8 random palettes. White ink cannot be made to
  // work on a mid-tone accent, so the light accents were darkened instead.
  it.each(all())("%s: light accent clears AA under --accent-foreground", (_name, v) => {
    expect(contrast(FG_LIGHT, v.light)).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  // `text-accent` body copy and links, which sit ON the page background. This
  // is the stricter of the two constraints and is what sets how dark the
  // light accents have to be.
  it.each(all())("%s: light accent is legible as text on the page", (_name, v) => {
    expect(contrast(v.light, LIGHT_BACKGROUND)).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it("dark accents stay legible as text on the dark background", () => {
    for (const [name, v] of all()) {
      expect(contrast(v.dark, "#0B0B1A"), name).toBeGreaterThanOrEqual(AA_NORMAL);
    }
  });
});

// ── ACCENT_THEMES: the /dashboard/profile unlockable picker ─────────

/**
 * VGC-427: `applyAccentTheme` wrote the LIGHT half unconditionally, so every
 * palette the picker could apply shipped its light accent into dark mode:
 * `text-accent` 3.42-4.10 : 1 on #0B0B1A, and a near-white `--accent-surface`
 * pinned there where the dark `--text-primary` measured 1.06-1.13 : 1. The
 * dark halves existed in the data and nothing selected them.
 *
 * Every pair below is asserted for EVERY palette in BOTH modes, which is the
 * matrix the old guard only covered one cell of.
 */
describe("ACCENT_THEMES contrast (VGC-315 / VGC-427)", () => {
  /** [label, the half that is live in that mode, that mode's palette]. */
  const matrix = ACCENT_THEMES.flatMap((t) => [
    [
      `${t.id}/light`,
      { accent: t.accent, surface: t.accentSurface, tint: t.accentLight },
      MODES.light,
    ] as const,
    [
      `${t.id}/dark`,
      { accent: t.darkAccent, surface: t.darkSurface, tint: t.accentLight },
      MODES.dark,
    ] as const,
  ]);

  it("covers every palette in both modes", () => {
    expect(matrix).toHaveLength(ACCENT_THEMES.length * 2);
    expect(ACCENT_THEMES.length).toBeGreaterThanOrEqual(6);
  });

  // `text-accent` — links and body copy — on the page and on a card.
  it.each(matrix)("%s: accent is legible as text on the page", (_label, half, mode) => {
    expect(contrast(half.accent, mode.background)).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it.each(matrix)("%s: accent is legible as text on a card", (_label, half, mode) => {
    expect(contrast(half.accent, mode.card)).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  // `bg-accent text-accent-foreground` — the primary CTA. The ink is no longer
  // pinned inline, so it is whichever value the live mode's block declares.
  it.each(matrix)("%s: the mode's ink is legible on the accent", (_label, half, mode) => {
    expect(contrast(mode.ink, half.accent)).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  // `bg-accent-surface` — tinted panels. The 1.06 : 1 failure was body text on
  // a light surface pinned into dark mode, so this is the assertion that
  // catches it.
  it.each(matrix)("%s: body text is legible on the accent surface", (_label, half, mode) => {
    expect(contrast(mode.text, half.surface)).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  // ...and the surface has to read as a surface. In dark mode the pinned light
  // surface was a near-white slab (17.75 : 1 against the background) — not a
  // weak distinction but the wrong side of it entirely, which is why the bound
  // is an upper one. The light surfaces are pale tints separated from #FAF9F6
  // by hue rather than luminance (1.00-1.04 : 1, emerald's #ECFDF5 is
  // identical in luminance), so only the dark half carries a lower bound;
  // raising the light tints means moving the nine gen presets with them.
  it.each(matrix)("%s: the accent surface sits near the page background", (_label, half, mode) => {
    expect(contrast(half.surface, mode.background)).toBeLessThanOrEqual(3);
  });

  it.each(ACCENT_THEMES.map((t) => [t.id, t] as const))(
    "%s: the dark surface is still distinguishable from the dark background",
    (_id, theme) => {
      expect(contrast(theme.darkSurface, MODES.dark.background)).toBeGreaterThanOrEqual(1.15);
    }
  );

  // The pale tint (`--accent-light`) is shared by both modes, so it has to
  // clear the dark background as well as serve as a light-mode tint.
  it.each(ACCENT_THEMES.map((t) => [t.id, t] as const))(
    "%s: the shared tint is legible on the dark background",
    (_id, theme) => {
      expect(contrast(theme.accentLight, MODES.dark.background)).toBeGreaterThanOrEqual(AA_NORMAL);
    }
  );

  it("is stripped by random-accent so a pinned ink cannot outlive its accent", () => {
    expect(read("src/lib/utils/random-accent.ts")).toMatch(
      /THEME_PROPS[\s\S]*?"--accent-foreground"[\s\S]*?\] as const/
    );
  });
});

// ── applyAccentTheme must select the half, not pin one (VGC-427) ────

describe("applyAccentTheme writes the live mode's half", () => {
  const root = () => document.documentElement;
  const inline = (prop: string) => root().style.getPropertyValue(prop);

  afterEach(() => {
    root().removeAttribute("data-dark-mode");
    root().removeAttribute("style");
  });

  it.each(ACCENT_THEMES.map((t) => [t.id, t] as const))(
    "%s: light mode gets the light half",
    (_id, theme) => {
      applyAccentTheme(theme);
      expect(inline("--accent")).toBe(theme.accent);
      expect(inline("--accent-surface")).toBe(theme.accentSurface);
      expect(inline("--accent-light")).toBe(theme.accentLight);
    }
  );

  it.each(ACCENT_THEMES.map((t) => [t.id, t] as const))(
    "%s: dark mode gets the dark half",
    (_id, theme) => {
      root().setAttribute("data-dark-mode", "");
      applyAccentTheme(theme);
      expect(inline("--accent")).toBe(theme.darkAccent);
      expect(inline("--accent-surface")).toBe(theme.darkSurface);
    }
  );

  // Pinning the ink inline outranks both `--accent-foreground` blocks, so it
  // would survive into the other mode and pair with the wrong accent (white on
  // a dark pastel: 1.67-2.72 : 1; #0B0B1A on a light accent: 3.42-4.10 : 1).
  it("never pins --accent-foreground, in either mode", () => {
    applyAccentTheme(ACCENT_THEMES[0]);
    expect(inline("--accent-foreground")).toBe("");
    root().setAttribute("data-dark-mode", "");
    applyAccentTheme(ACCENT_THEMES[0]);
    expect(inline("--accent-foreground")).toBe("");
  });

  it("clears an ink or legacy token left by an earlier apply", () => {
    root().style.setProperty("--accent-foreground", "#FFFFFF");
    root().style.setProperty("--accent-dark", "#FB7185");
    root().style.setProperty("--accent-surface-dark", "#3B1525");
    applyAccentTheme(ACCENT_THEMES[1]);
    for (const dead of ["--accent-foreground", "--accent-dark", "--accent-surface-dark"]) {
      expect(inline(dead), dead).toBe("");
    }
  });

  it("writes only tokens the stylesheet consumes", () => {
    root().setAttribute("data-dark-mode", "");
    applyAccentTheme(ACCENT_THEMES[2]);
    const written = (root().getAttribute("style") ?? "")
      .split(";")
      .map((decl) => decl.split(":")[0].trim())
      .filter((prop) => prop.startsWith("--"));
    expect(written.sort()).toEqual(["--accent", "--accent-light", "--accent-surface"]);
  });
});

// ── the sources of accent truth must not drift apart ────────────────

describe("accent values stay in sync across their four sources", () => {
  /** The blocking bootstrap in layout.tsx mirrors GEN_PRESETS inline. */
  function bootstrapPresets(): Record<string, { light: string; dark: string }> {
    const out: Record<string, { light: string; dark: string }> = {};
    for (const m of LAYOUT.matchAll(
      /"(gen[1-9])":\{a:"(#[0-9a-fA-F]{6})",l:"#[0-9a-fA-F]{6}",s:"#[0-9a-fA-F]{6}",ad:"(#[0-9a-fA-F]{6})"/g
    )) {
      out[m[1]] = { light: m[2], dark: m[3] };
    }
    return out;
  }

  // The bootstrap paints before hydration; if it disagrees with GEN_PRESETS
  // the accent visibly jumps when useTheme's observer re-applies it.
  it("layout.tsx's bootstrap script matches GEN_PRESETS exactly", () => {
    const boot = bootstrapPresets();
    expect(Object.keys(boot)).toHaveLength(9);
    for (const [gen, v] of Object.entries(GENS)) {
      expect(boot[gen]?.light.toLowerCase(), `${gen} light`).toBe(v.light.toLowerCase());
      expect(boot[gen]?.dark.toLowerCase(), `${gen} dark`).toBe(v.dark.toLowerCase());
    }
  });

  // The stylesheet's own --accent is the value that renders before any inline
  // accent is written (and inside the export/print containers). It tracks the
  // `rose` palette, not gen9: the light halves coincide at #DF1D47 but the
  // dark halves differ (rose-400 #FB7185 vs gen9's rose-300 #fda4af), so
  // asserting against gen9 would be wrong.
  it("globals.css's --accent fallbacks match the rose palette", () => {
    expect(cssToken(":root {", "--accent").toLowerCase()).toBe(
      PALETTES.rose.light.toLowerCase()
    );
    expect(cssToken("[data-dark-mode] {", "--accent").toLowerCase()).toBe(
      PALETTES.rose.dark.toLowerCase()
    );
  });
});

// ── no accent background may ink itself with white ──────────────────

/**
 * VGC-363: the same defect drifted back twice. Both audits found it with a
 * single-line `grep "bg-accent text-white"`, which is exactly why it keeps
 * coming back — the classes often sit on different lines of one `className`
 * (the /feedback submit button put `text-white` in the shared half and
 * `bg-accent` in a ternary branch six lines below), and every missed site
 * ships at 1.40-2.72 : 1 in dark mode. This walks whole `className`
 * expressions instead, so line breaks, template literals and branches can't
 * hide a pair.
 */
describe("no `bg-accent` is inked with white (VGC-363)", () => {
  const SRC = resolve(process.cwd(), "src");

  /** Every `className=` value in a file, as whole expressions. */
  function classNameExpressions(src: string): string[] {
    const out: string[] = [];
    for (const m of src.matchAll(/className=(["'{])/g)) {
      const open = m[1];
      let i = m.index + m[0].length;
      if (open !== "{") {
        const end = src.indexOf(open, i);
        if (end > -1) out.push(src.slice(i, end));
        continue;
      }
      // Balanced braces: a className expression can nest template literals
      // and ternaries with their own `{}`.
      let depth = 1;
      const start = i;
      for (; i < src.length && depth > 0; i++) {
        if (src[i] === "{") depth++;
        else if (src[i] === "}") depth--;
      }
      out.push(src.slice(start, i - 1));
    }
    return out;
  }

  // `bg-accent` but not `bg-accent-surface`/`bg-accent-light`; any variant
  // prefix (`hover:`) and any opacity suffix (`/90`) still needs legible ink.
  const ACCENT_BG = /(?:^|[\s"'`:{])(?:[a-z-]+:)*bg-accent(?![\w-])/;
  const WHITE_INK = /(?:^|[\s"'`:{])(?:[a-z-]+:)*text-white(?![\w-])/;

  /**
   * The class strings a single expression can actually render: the part
   * outside any quoted branch (always applied) plus each branch of its
   * ternaries in turn. Checking the raw expression instead would flag the
   * /feedback submit button, which pairs `text-white` with `bg-red-500` and
   * `text-accent-foreground` with `bg-accent` in sibling branches.
   */
  function outcomes(expr: string): string[] {
    const branches = [...expr.matchAll(/"([^"]*)"|'([^']*)'/g)].map(
      (m) => m[1] ?? m[2] ?? ""
    );
    const shared = expr.replace(/"[^"]*"|'[^']*'/g, " ");
    return branches.length ? branches.map((b) => `${shared} ${b}`) : [shared];
  }

  const files = readdirSync(SRC, { recursive: true, encoding: "utf-8" })
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => resolve(SRC, f));

  it("found the component tree to scan", () => {
    expect(files.length).toBeGreaterThan(100);
  });

  it("pairs every accent background with --accent-foreground, not white", () => {
    const offenders: string[] = [];
    for (const file of files) {
      for (const expr of classNameExpressions(readFileSync(file, "utf-8"))) {
        for (const rendered of outcomes(expr)) {
          if (ACCENT_BG.test(rendered) && WHITE_INK.test(rendered)) {
            offenders.push(file.slice(SRC.length + 1));
          }
        }
      }
    }
    expect(
      offenders,
      `white ink on an accent background (use text-accent-foreground): ${offenders.join(", ")}`
    ).toHaveLength(0);
  });
});
