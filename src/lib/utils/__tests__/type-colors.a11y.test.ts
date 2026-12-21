import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TYPE_COLORS } from "@/lib/utils/type-colors";

/** Read a repo-relative source file for the duplication scan at the bottom. */
const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf-8");

/**
 * Regression guard (A11Y-CONTRAST-BATCH / audit finding B3).
 *
 * `TYPE_COLORS` used to pair `text: "#FFFFFF"` with the pastel type
 * backgrounds, which measured 2.08:1 (Grass) to 3.15:1 (Psychic) — far under
 * the WCAG 2.1 AA 4.5:1 floor. Type badges render at 10–11px
 * (`TypeBadge.tsx`), so they are "small text" and the 4.5:1 bar applies; the
 * badge's `textShadow` does not count toward contrast.
 *
 * The ratio is computed here from the WCAG relative-luminance formula rather
 * than asserted against a snapshot, so ANY future palette edit — a new Tera
 * type, a re-tinted background, a text colour flipped back to white — fails
 * this test instead of silently shipping an unreadable badge.
 */

const AA_SMALL_TEXT = 4.5;

/** WCAG 2.1 relative luminance of an opaque #rrggbb colour. */
function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => {
    const srgb = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** WCAG 2.1 contrast ratio between two opaque #rrggbb colours (1:1 – 21:1). */
function contrastRatio(a: string, b: string): number {
  const [lighter, darker] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("TYPE_COLORS contrast", () => {
  const entries = Object.entries(TYPE_COLORS);

  it("covers every type with opaque 6-digit hex values", () => {
    // A malformed hex would make parseInt return NaN and quietly render the
    // ratio assertions below meaningless, so validate the inputs first.
    expect(entries.length).toBeGreaterThan(0);
    for (const [type, colors] of entries) {
      for (const key of ["bg", "text", "border"] as const) {
        expect(colors[key], `${type}.${key}`).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
  });

  it.each(entries)("%s badge text meets AA (4.5:1) on its own background", (type, colors) => {
    const ratio = contrastRatio(colors.text, colors.bg);
    expect(
      ratio,
      `${type}: ${colors.text} on ${colors.bg} is ${ratio.toFixed(2)}:1, needs ${AA_SMALL_TEXT}:1`,
    ).toBeGreaterThanOrEqual(AA_SMALL_TEXT);
  });

  it("sanity-checks the ratio maths against known WCAG reference pairs", () => {
    // Black on white is exactly 21:1; a colour against itself is exactly 1:1.
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#7AC74C", "#7AC74C")).toBeCloseTo(1, 5);
  });
});

/**
 * Duplicate-palette guard (VGC-407).
 *
 * The contrast assertions above only protect the canonical map. They have now
 * twice been defeated the same way: a second object literal mapping type names
 * to colours is declared somewhere else, drifts from the canonical hexes, and
 * ships white ink on a pastel background. VGC-344 found two such copies
 * (`src/components/champions/type-colors.ts` and `InlinePokemonEditor.tsx`,
 * 13 of 18 types failing at 1.32–3.15:1); VGC-363 was the same defect class
 * again. Fixing the colours in each copy does not stop the next one.
 *
 * So this scans all of `src/` and asserts that exactly one file declares a
 * type-colour map. A new copy fails here regardless of whether its colours
 * happen to pass contrast — the copy itself is the regression, because nothing
 * keeps it in step with the canonical palette.
 *
 * To fix a failure: delete the new map and read from `TYPE_COLORS`, which
 * already carries a readable ink colour next to every background (see
 * `src/components/champions/type-colors.ts` for a projection that narrows the
 * canonical palette without restating any colour).
 */

const CANONICAL_MAP_FILE = "src/lib/utils/type-colors.ts";

/**
 * This guard's own file, skipped by the scan: the detector self-test below
 * contains deliberate fake palettes as string fixtures, which the scan would
 * otherwise read as a real duplicate. Only this one path is skipped — tests are
 * not excluded as a category, so a palette hidden in a fixture file elsewhere
 * still fails.
 */
const GUARD_FILE = "src/lib/utils/__tests__/type-colors.a11y.test.ts";

/**
 * Pre-existing copies that predate this guard. These are NOT permission to add
 * more: the assertions below fail if this list grows, and also fail once an
 * entry no longer contains a duplicate map, so each one is deleted from here as
 * it is fixed rather than silently becoming a permanent exemption.
 *
 * The list is now empty. Its last entry, `src/lib/sharing/team-graphic-image.tsx`,
 * declared `TYPE_BG`/`TYPE_TEXT` and rendered `TYPE_TEXT[t] ?? "#FFF"`, giving
 * white ink to the nine pastel backgrounds the canonical map gives dark ink
 * (Grass 2.08:1); it now projects `TYPE_COLORS` to the concrete hex pairs
 * satori needs, so the scan below no longer sees a map there.
 */
const KNOWN_DUPLICATE_MAPS: string[] = [];

const POKEMON_TYPE_NAMES = [
  "Normal", "Fire", "Water", "Electric", "Grass", "Ice", "Fighting", "Poison",
  "Ground", "Flying", "Psychic", "Bug", "Rock", "Ghost", "Dragon", "Dark",
  "Steel", "Fairy", "Stellar",
];

/**
 * A colour value: a hex literal, a CSS colour function, a custom-property
 * reference, or a Tailwind colour utility. Deliberately broad — a copy that
 * launders the same palette through tokens or utility classes is still a copy.
 */
const COLOR_VALUE =
  /#[0-9A-Fa-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|color-mix)\(|var\(--|\b(?:bg|text|border|ring|fill|stroke|from|via|to)-(?:\[#|white\b|black\b|slate|gray|grey|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)/;

/**
 * How many distinct type names must map to a colour before a file counts as a
 * type-colour map. Three is low enough to catch a partial copy but high enough
 * that a one-off accent (`Fire: "#EE8130"` in isolation) is not a map. At the
 * time of writing nothing under `src/` matches at a threshold as low as two, so
 * there is real headroom here: dex data, the type chart, the move tables and
 * the `/champions` projection all score zero.
 */
const MAP_THRESHOLD = 3;

/** Type names in `file` that are used as a key whose value contains a colour. */
function typeKeysWithColors(source: string): string[] {
  return POKEMON_TYPE_NAMES.filter((type) => {
    // Matches `Fire:`, `"Fire":` and `` `Fire`: `` — the key forms an object
    // literal can use. The 120-character window after the colon covers both
    // `Fire: "#EE8130"` and `Fire: { bg: "#EE8130", text: "#1A1A2E" }` without
    // running on into an unrelated later declaration.
    const keyPattern = new RegExp(`(?:^|[^\\w$])["'\`]?${type}["'\`]?\\s*:\\s*`, "g");
    let match: RegExpExecArray | null;
    while ((match = keyPattern.exec(source))) {
      const valueWindow = source.slice(match.index + match[0].length, match.index + match[0].length + 120);
      if (COLOR_VALUE.test(valueWindow)) return true;
    }
    return false;
  });
}

function sourceFilesUnderSrc(dir = "src"): string[] {
  const absolute = resolve(process.cwd(), dir);
  return readdirSync(absolute, { withFileTypes: true }).flatMap((entry) => {
    const relativePath = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sourceFilesUnderSrc(relativePath);
    return /\.tsx?$/.test(entry.name) ? [relativePath] : [];
  });
}

describe("type-colour map duplication (VGC-407)", () => {
  const filesDeclaringAMap = sourceFilesUnderSrc()
    .filter((file) => file !== GUARD_FILE)
    .filter((file) => typeKeysWithColors(read(file)).length >= MAP_THRESHOLD)
    .sort();

  it("scans the whole of src/ and can still see its own file", () => {
    // A typo in GUARD_FILE would silently skip nothing (harmless) or, worse, a
    // refactor could move this test and leave the scan excluding a stale path
    // while the real guard file goes unscanned. Assert the path is real.
    const scanned = sourceFilesUnderSrc();
    expect(scanned).toContain(GUARD_FILE);
    expect(scanned.length).toBeGreaterThan(100);
  });

  it("detects the canonical map, so the scan cannot rot into a no-op", () => {
    // If the regex or the key forms ever stop matching, every assertion below
    // would pass vacuously. Anchor the detector on the file it must always see.
    expect(typeKeysWithColors(read(CANONICAL_MAP_FILE)).length).toBeGreaterThanOrEqual(
      POKEMON_TYPE_NAMES.length,
    );
    expect(filesDeclaringAMap).toContain(CANONICAL_MAP_FILE);
  });

  it("detects a duplicate map wherever it is written", () => {
    // Guards the detector against the shapes a future copy is likely to take.
    expect(typeKeysWithColors(`const C = { Fire: "#EE8130", Grass: "#7AC74C", Water: "#6390F0" };`))
      .toHaveLength(3);
    expect(typeKeysWithColors(`{ "Fire": { bg: "#EE8130" }, "Grass": { bg: "#7AC74C" }, "Water": { bg: "#6390F0" } }`))
      .toHaveLength(3);
    expect(typeKeysWithColors(`{ Fire: "bg-orange-500", Grass: "bg-green-500", Water: "bg-blue-500" }`))
      .toHaveLength(3);
    // ...and against firing on dex data or the type-effectiveness chart, which
    // key the same names to arrays and multipliers rather than colours.
    expect(typeKeysWithColors(`{ Fire: 0.5, Grass: 2, Water: 0.5, Steel: 1 }`)).toHaveLength(0);
    expect(typeKeysWithColors(`{ charizard: ["Fire", "Flying"], venusaur: ["Grass", "Poison"] }`)).toHaveLength(0);
  });

  it("has exactly one type-colour map under src/", () => {
    const unexpected = filesDeclaringAMap.filter(
      (file) => file !== CANONICAL_MAP_FILE && !KNOWN_DUPLICATE_MAPS.includes(file),
    );
    expect(
      unexpected,
      `These files declare their own type-colour map. Delete the map and read from ` +
        `${CANONICAL_MAP_FILE} instead, which pairs a contrast-checked ink colour with every ` +
        `background. Do not add them to KNOWN_DUPLICATE_MAPS.`,
    ).toEqual([]);
  });

  it("keeps the known-duplicate list from growing or going stale", () => {
    // Growing the list is how the defect class survives a guard, so pin it.
    expect(
      KNOWN_DUPLICATE_MAPS,
      "KNOWN_DUPLICATE_MAPS is a shrinking list of pre-existing copies, not an allowlist",
    ).toEqual([]);

    for (const file of KNOWN_DUPLICATE_MAPS) {
      expect(
        filesDeclaringAMap,
        `${file} no longer declares a type-colour map — remove it from KNOWN_DUPLICATE_MAPS`,
      ).toContain(file);
    }
  });
});
