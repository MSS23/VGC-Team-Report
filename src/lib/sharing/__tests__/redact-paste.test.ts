import { describe, it, expect } from "vitest";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { extractSpecies } from "@/lib/utils/extract-species";
import {
  applyPrivateFieldRedaction,
  normalizePrivateFields,
  publicPaste,
  redactPasteFields, type PrivateField } from "@/lib/sharing/redact-paste";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const GARCHOMP_BLOCK = `Garchomp @ Life Orb
Ability: Rough Skin
Level: 50
Tera Type: Steel
EVs: 252 Atk / 4 SpD / 252 Spe
Jolly Nature
IVs: 31 Spe
- Scale Shot
- Earthquake
- Iron Head
- Protect`;

const INCINEROAR_BLOCK = `Incineroar @ Safety Goggles
Ability: Intimidate
Level: 50
Tera Type: Fire
EVs: 252 HP / 4 Atk / 252 SpD
Careful Nature
- Fake Out
- Knock Off
- Flare Blitz
- Parting Shot`;

/** A realistic two-Pokemon paste with a blank line separator. */
const TWO_POKEMON_PASTE = `${GARCHOMP_BLOCK}\n\n${INCINEROAR_BLOCK}`;

// ---------------------------------------------------------------------------
// normalizePrivateFields
// ---------------------------------------------------------------------------

describe("normalizePrivateFields", () => {
  it("returns [] for undefined input", () => {
    expect(normalizePrivateFields(undefined)).toEqual([]);
  });

  it("returns [] for empty array", () => {
    expect(normalizePrivateFields([])).toEqual([]);
  });

  it("passes through all four known fields", () => {
    const result = normalizePrivateFields(["evs", "ivs", "nature", "item"]);
    expect(result).toHaveLength(4);
    expect(result).toContain("evs");
    expect(result).toContain("ivs");
    expect(result).toContain("nature");
    expect(result).toContain("item");
  });

  it("filters out unknown/garbage strings", () => {
    expect(normalizePrivateFields(["evs", "hax", "moveset", ""])).toEqual(["evs"]);
  });

  it("filters out all unknown strings leaving an empty array", () => {
    expect(normalizePrivateFields(["speed", "attack", "injected"])).toEqual([]);
  });

  it("deduplicates repeated known fields", () => {
    const result = normalizePrivateFields(["evs", "evs", "evs", "nature"]);
    expect(result).toHaveLength(2);
    expect(result).toContain("evs");
    expect(result).toContain("nature");
  });

  it("is case-sensitive — uppercase variants are filtered out", () => {
    expect(normalizePrivateFields(["EVs", "IVs", "Nature", "Item"])).toEqual([]);
  });

  // Regression (TS audit 16-11-26 #3): `privateFields` arrives from a JSONB
  // column and from URL state, so it can be any shape. A non-array value used
  // to normalize to [] — "nothing is private" — which silently disabled
  // redaction for the whole report in both the rendered report and the PNG
  // team graphic. Malformed input must fail CLOSED: redact everything.
  it("fails closed for a non-array privateFields (string row)", () => {
    const result = normalizePrivateFields("item,evs" as unknown);
    expect(result).toHaveLength(4);
    expect(result).toEqual(expect.arrayContaining(["evs", "ivs", "nature", "item"]));
  });

  it("fails closed for other malformed shapes", () => {
    for (const bad of ["evs", 1, true, {}, { evs: true }]) {
      expect(normalizePrivateFields(bad as unknown)).toHaveLength(4);
    }
  });

  it("still returns [] for null (no privateFields recorded)", () => {
    expect(normalizePrivateFields(null as unknown)).toEqual([]);
  });

  it("ignores non-string entries inside an array", () => {
    expect(normalizePrivateFields(["evs", 7, null, { ivs: true }] as unknown)).toEqual(["evs"]);
  });
});

// ---------------------------------------------------------------------------
// applyPrivateFieldRedaction — the composition every reader shares
// ---------------------------------------------------------------------------

describe("applyPrivateFieldRedaction", () => {
  it("strips the declared fields from the paste without mutating the input", () => {
    const data = { paste: GARCHOMP_BLOCK, privateFields: ["evs", "item"] };
    const { data: viewable, redactedFields } = applyPrivateFieldRedaction(data);
    expect(redactedFields).toEqual(expect.arrayContaining(["evs", "item"]));
    expect(viewable.paste).not.toContain("EVs:");
    expect(viewable.paste).not.toContain("Life Orb");
    expect(data.paste).toBe(GARCHOMP_BLOCK);
  });

  it("is a no-op when nothing is marked private", () => {
    const data = { paste: GARCHOMP_BLOCK, privateFields: [] };
    const { data: viewable, redactedFields } = applyPrivateFieldRedaction(data);
    expect(redactedFields).toEqual([]);
    expect(viewable.paste).toBe(GARCHOMP_BLOCK);
  });

  it("redacts everything when privateFields is malformed (fail closed)", () => {
    const data = { paste: GARCHOMP_BLOCK, privateFields: "evs" };
    const { data: viewable, redactedFields } = applyPrivateFieldRedaction(data);
    expect(redactedFields).toHaveLength(4);
    expect(viewable.paste).not.toContain("EVs:");
    expect(viewable.paste).not.toContain("IVs:");
    expect(viewable.paste).not.toContain("Life Orb");
    expect(viewable.paste).not.toContain("Jolly Nature");
    expect(viewable.paste).toContain("Garchomp");
  });
});

// ---------------------------------------------------------------------------
// redactPasteFields — empty / no-op cases
// ---------------------------------------------------------------------------

describe("redactPasteFields — no-op cases", () => {
  it("returns paste unchanged when fields array is empty", () => {
    expect(redactPasteFields(GARCHOMP_BLOCK, [])).toBe(GARCHOMP_BLOCK);
  });

  it("returns empty string unchanged", () => {
    expect(redactPasteFields("", ["evs"])).toBe("");
  });

  it("returns empty string unchanged when fields is also empty", () => {
    expect(redactPasteFields("", [])).toBe("");
  });
});

// ---------------------------------------------------------------------------
// redactPasteFields — EVs
// ---------------------------------------------------------------------------

describe("redactPasteFields — evs", () => {
  it("removes the EVs line", () => {
    const result = redactPasteFields(GARCHOMP_BLOCK, ["evs"]);
    expect(result).not.toMatch(/^\s*EVs\s*:/im);
  });

  it("preserves all other lines", () => {
    const result = redactPasteFields(GARCHOMP_BLOCK, ["evs"]);
    expect(result).toContain("Garchomp @ Life Orb");
    expect(result).toContain("Ability: Rough Skin");
    expect(result).toContain("Level: 50");
    expect(result).toContain("Tera Type: Steel");
    expect(result).toContain("Jolly Nature");
    expect(result).toContain("IVs: 31 Spe");
    expect(result).toContain("- Scale Shot");
    expect(result).toContain("- Earthquake");
  });
});

// ---------------------------------------------------------------------------
// redactPasteFields — IVs
// ---------------------------------------------------------------------------

describe("redactPasteFields — ivs", () => {
  it("removes the IVs line", () => {
    const result = redactPasteFields(GARCHOMP_BLOCK, ["ivs"]);
    expect(result).not.toMatch(/^\s*IVs\s*:/im);
  });

  it("preserves all other lines", () => {
    const result = redactPasteFields(GARCHOMP_BLOCK, ["ivs"]);
    expect(result).toContain("Garchomp @ Life Orb");
    expect(result).toContain("Ability: Rough Skin");
    expect(result).toContain("EVs: 252 Atk / 4 SpD / 252 Spe");
    expect(result).toContain("Jolly Nature");
    expect(result).toContain("- Protect");
  });
});

// ---------------------------------------------------------------------------
// redactPasteFields — Nature
// ---------------------------------------------------------------------------

describe("redactPasteFields — nature", () => {
  it("removes the Nature line", () => {
    const result = redactPasteFields(GARCHOMP_BLOCK, ["nature"]);
    expect(result).not.toMatch(/\bNature\b/i);
  });

  it("preserves all other lines", () => {
    const result = redactPasteFields(GARCHOMP_BLOCK, ["nature"]);
    expect(result).toContain("Garchomp @ Life Orb");
    expect(result).toContain("EVs: 252 Atk / 4 SpD / 252 Spe");
    expect(result).toContain("IVs: 31 Spe");
    expect(result).toContain("- Iron Head");
  });
});

// ---------------------------------------------------------------------------
// redactPasteFields — Item
// ---------------------------------------------------------------------------

describe("redactPasteFields — item", () => {
  it("strips the @ Item suffix from the header line", () => {
    const result = redactPasteFields(GARCHOMP_BLOCK, ["item"]);
    const firstLine = result.split("\n")[0];
    expect(firstLine).toBe("Garchomp");
  });

  it("preserves everything else when only item is redacted", () => {
    const result = redactPasteFields(GARCHOMP_BLOCK, ["item"]);
    expect(result).toContain("Ability: Rough Skin");
    expect(result).toContain("EVs: 252 Atk / 4 SpD / 252 Spe");
    expect(result).toContain("Jolly Nature");
    expect(result).toContain("IVs: 31 Spe");
    expect(result).toContain("- Scale Shot");
  });

  it("leaves header unchanged when there is no @ on the header line", () => {
    const pasteNoItem = `Garchomp
Ability: Rough Skin
Level: 50
EVs: 252 Atk / 4 SpD / 252 Spe
Jolly Nature
- Earthquake`;
    const result = redactPasteFields(pasteNoItem, ["item"]);
    expect(result.split("\n")[0]).toBe("Garchomp");
  });
});

// ---------------------------------------------------------------------------
// redactPasteFields — multiple fields at once
// ---------------------------------------------------------------------------

describe("redactPasteFields — multiple fields", () => {
  it("removes EVs and IVs when both requested", () => {
    const result = redactPasteFields(GARCHOMP_BLOCK, ["evs", "ivs"]);
    expect(result).not.toMatch(/^\s*EVs\s*:/im);
    expect(result).not.toMatch(/^\s*IVs\s*:/im);
    expect(result).toContain("Jolly Nature");
    expect(result).toContain("Garchomp @ Life Orb");
  });

  it("removes EVs, IVs, and Nature when all three requested", () => {
    const result = redactPasteFields(GARCHOMP_BLOCK, ["evs", "ivs", "nature"]);
    expect(result).not.toMatch(/^\s*EVs\s*:/im);
    expect(result).not.toMatch(/^\s*IVs\s*:/im);
    expect(result).not.toMatch(/\bNature\b/i);
    expect(result).toContain("Garchomp @ Life Orb");
    expect(result).toContain("Ability: Rough Skin");
  });

  it("redacts all four fields leaving only species, ability, level, tera, and moves", () => {
    const result = redactPasteFields(GARCHOMP_BLOCK, ["evs", "ivs", "nature", "item"]);
    expect(result).not.toMatch(/^\s*EVs\s*:/im);
    expect(result).not.toMatch(/^\s*IVs\s*:/im);
    expect(result).not.toMatch(/\bNature\b/i);
    expect(result).not.toContain("Life Orb");
    // Public shell still present
    expect(result.split("\n")[0]).toBe("Garchomp");
    expect(result).toContain("Ability: Rough Skin");
    expect(result).toContain("Level: 50");
    expect(result).toContain("Tera Type: Steel");
    expect(result).toContain("- Scale Shot");
    expect(result).toContain("- Earthquake");
    expect(result).toContain("- Iron Head");
    expect(result).toContain("- Protect");
  });
});

// ---------------------------------------------------------------------------
// redactPasteFields — edge cases
// ---------------------------------------------------------------------------

describe("redactPasteFields — edge cases", () => {
  it("does not crash when Pokemon has no EVs line", () => {
    const noEvs = `Garchomp @ Life Orb
Ability: Rough Skin
Level: 50
Jolly Nature
- Earthquake`;
    expect(() => redactPasteFields(noEvs, ["evs"])).not.toThrow();
    const result = redactPasteFields(noEvs, ["evs"]);
    expect(result).toContain("Garchomp @ Life Orb");
    expect(result).toContain("Jolly Nature");
  });

  it("does not crash when Pokemon has no IVs line", () => {
    const noIvs = `Garchomp @ Life Orb
Ability: Rough Skin
Level: 50
EVs: 252 Atk / 4 SpD / 252 Spe
Jolly Nature
- Earthquake`;
    expect(() => redactPasteFields(noIvs, ["ivs"])).not.toThrow();
    const result = redactPasteFields(noIvs, ["ivs"]);
    expect(result).toContain("EVs: 252 Atk / 4 SpD / 252 Spe");
    expect(result).toContain("Jolly Nature");
  });

  it("does not crash when Pokemon has no Nature line", () => {
    const noNature = `Garchomp @ Life Orb
Ability: Rough Skin
Level: 50
EVs: 252 Atk / 4 SpD / 252 Spe
- Earthquake`;
    expect(() => redactPasteFields(noNature, ["nature"])).not.toThrow();
    const result = redactPasteFields(noNature, ["nature"]);
    expect(result).toContain("EVs: 252 Atk / 4 SpD / 252 Spe");
  });

  it("does not crash when Pokemon has no item (no @ in header)", () => {
    const noItem = `Garchomp
Ability: Rough Skin
Level: 50
EVs: 252 Atk / 4 SpD / 252 Spe
Jolly Nature
- Earthquake`;
    expect(() => redactPasteFields(noItem, ["item"])).not.toThrow();
    const result = redactPasteFields(noItem, ["item"]);
    expect(result.split("\n")[0]).toBe("Garchomp");
  });

  it("handles CRLF line endings without crashing and still redacts EVs", () => {
    const crlf = GARCHOMP_BLOCK.replace(/\n/g, "\r\n");
    const result = redactPasteFields(crlf, ["evs"]);
    // After split-on-\n, each line retains \r — EVs line should still be gone
    expect(result).not.toMatch(/EVs\s*:/i);
    expect(result).toContain("Garchomp");
  });

  it("handles CRLF line endings without crashing and still redacts item", () => {
    const crlf = GARCHOMP_BLOCK.replace(/\n/g, "\r\n");
    const result = redactPasteFields(crlf, ["item"]);
    // Header line may have trailing \r — item portion should be stripped
    expect(result).not.toContain("Life Orb");
    // Species name still present on first line
    expect(result.split("\n")[0]).toMatch(/^Garchomp/);
  });

  it("in a multi-Pokemon paste only the matching lines are removed", () => {
    const result = redactPasteFields(TWO_POKEMON_PASTE, ["evs"]);
    // Both EVs lines gone
    expect(result).not.toMatch(/^\s*EVs\s*:/im);
    // Abilities for both still present
    expect(result).toContain("Ability: Rough Skin");
    expect(result).toContain("Ability: Intimidate");
    // Natures for both still present
    expect(result).toContain("Jolly Nature");
    expect(result).toContain("Careful Nature");
    // Items for both still present
    expect(result).toContain("Garchomp @ Life Orb");
    expect(result).toContain("Incineroar @ Safety Goggles");
    // Moves for both still present
    expect(result).toContain("- Scale Shot");
    expect(result).toContain("- Fake Out");
  });

  it("in a multi-Pokemon paste item redaction strips @ from every block header", () => {
    const result = redactPasteFields(TWO_POKEMON_PASTE, ["item"]);
    const lines = result.split("\n");
    // First header should be "Garchomp" (no item)
    expect(lines[0]).toBe("Garchomp");
    // Find the line that starts with "Incineroar" — should have no @
    const incineroarHeader = lines.find((l) => l.startsWith("Incineroar"));
    expect(incineroarHeader).toBeDefined();
    expect(incineroarHeader).not.toContain("@");
    expect(incineroarHeader).toBe("Incineroar");
  });

  it("empty lines between blocks are preserved", () => {
    const result = redactPasteFields(TWO_POKEMON_PASTE, ["evs"]);
    // The blank line separating blocks should still be there
    expect(result).toContain("\n\n");
  });

  it("Pokemon nickname containing @ symbol does not have nickname stripped", () => {
    // A nickname with @ is unusual but should not cause the species to be
    // truncated on the header line when item is NOT private.
    const nicknameAtPaste = `Chomp@Speed (Garchomp) @ Life Orb
Ability: Rough Skin
Level: 50
EVs: 252 Atk / 4 SpD / 252 Spe
Jolly Nature
- Earthquake`;
    // When "item" is NOT in fields, header must be untouched
    const noItemRedact = redactPasteFields(nicknameAtPaste, ["evs"]);
    expect(noItemRedact.split("\n")[0]).toBe("Chomp@Speed (Garchomp) @ Life Orb");
  });

  it("keeps a nickname with an @ when the item is private", () => {
    const paste = "Chomp@Speed (Garchomp) @ Life Orb\nAbility: Rough Skin\n- Earthquake";
    expect(redactPasteFields(paste, ["item"])).toBe("Chomp@Speed (Garchomp)\nAbility: Rough Skin\n- Earthquake");
  });
});

it.each(["SP", "SPs", "Stat Points"])("removes private %s spreads as well as EVs", label => {
  const paste = `Heatran\n${label}: 32 HP / 32 SpA / 2 Spe\n- Protect`;
  expect(redactPasteFields(paste, ["evs"])).toBe("Heatran\n- Protect");
});

// ---------------------------------------------------------------------------
// Every line shape the parser accepts must be redacted
// ---------------------------------------------------------------------------

describe("redaction covers what parseShowdownPaste reads", () => {
  const ALL = ["evs", "ivs", "nature", "item"] as const;
  const SECRET = /Life Orb|Safety Goggles|252|31 Spe|Jolly|Careful/;

  it.each([
    ["a title directly above the first Pokemon", `=== [gen9vgc2026] Worlds ===\n${TWO_POKEMON_PASTE}`],
    ["bare \\r line endings", TWO_POKEMON_PASTE.replace(/\n/g, "\r")],
    ["\\r\\n line endings", TWO_POKEMON_PASTE.replace(/\n/g, "\r\n")],
    ["a blank line between every line", TWO_POKEMON_PASTE.replace(/\n/g, "\n\n")],
    ["no blank line between Pokemon", TWO_POKEMON_PASTE.replace(/\n\n/g, "\n")],
  ])("%s", (_name, paste) => {
    expect(paste).toMatch(SECRET);
    const redacted = redactPasteFields(paste, ALL);
    expect(redacted).not.toMatch(SECRET);
    expect(redacted).toContain("Garchomp");
    expect(redacted).toContain("- Earthquake");
  });

  // Redacting must remove every value the parser can read, and nothing else.
  it.each([
    ["a nonbreaking space inside Stat Points", "Pikachu @ Light Ball\nStat\u00a0Points: 32 Spe\nTimid Nature\n- Protect"],
    ["a nickname that starts like a move", "- Ace (Pikachu) @ Light Ball\nEVs: 252 Spe\n- Protect"],
    ["a nickname with an @", "S@sh (Pikachu) @ Light Ball\nEVs: 252 Spe\n- Protect"],
    ["no spaces around the item @", "Pikachu@Light Ball\nEVs: 252 Spe\n- Protect"],
    ["nonbreaking spaces around the item @", "Pikachu\u00a0@\u00a0Light Ball\nEVs: 252 Spe\n- Protect"],
    ["wide spaces and a space before the colon", "Pikachu\n\u3000EVs\u2009: 252 Spe\nIVs\u00a0: 0 Atk\nTimid\u202fNature\u00a0\n- Protect"],
    ["invisible characters", "Pikachu @\u200b Light Ball\n\ufeffE\u200bVs: 252 Spe\nTimid Nat\u00adure\n- Protect"],
    ["a Unicode line separator", "Pikachu @ Light Ball\u2028EVs: 252 Spe\u2028- Protect"],
  ])("agrees with the parser on %s", (_name, paste) => {
    const before = parseShowdownPaste(paste).pokemon;
    const redacted = redactPasteFields(paste, ALL);
    const after = parseShowdownPaste(redacted).pokemon;

    expect(before).toHaveLength(1);
    expect(before[0].item ?? before[0].evs.spe).toBeTruthy();
    const zero = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    expect(after).toEqual([expect.objectContaining({ species: "Pikachu", nickname: before[0].nickname, moves: ["Protect"], item: null, evs: zero, natureOmitted: true })]);
    expect(after[0].ivs.atk).toBe(31);
    expect(redacted).not.toMatch(/Light|Ball|252|32|Spe|Atk|Timid/);
  });

  // A label and its value can sit on different lines. The label alone was
  // hidden, and a blank line in between made the value look like a species.
  it.each([
    ["a spread after two Unicode separators", "Pikachu\nEVs:\u2028\u2028252 Spe\n- Protect"],
    ["a spread after blank lines", "Pikachu\nEVs:\n\n\n252 Spe\n- Protect"],
    ["a spread broken after a slash", "Pikachu\nEVs: 252 Spe /\u2028\u20284 SpD\n- Protect"],
    ["a second stat below the first", "Pikachu\nEVs: 252 Spe\n\n4 SpD\n- Protect"],
    ["a broken label", "Pikachu\nStat\u2028Points\u2028: 32 Spe\n- Protect"],
    ["a broken nature", "Pikachu\nTimid\u2028\u2028Nature\n- Protect"],
    ["text after a nature", "Pikachu\nTimid Nature\u2028fast\n- Protect"],
    ["an item below its @", "Pikachu @\n\nLight Ball\n- Protect"],
    ["an @ below the name", "Pikachu\n@ Light Ball\n- Protect"],
    ["a broken item name", "Pikachu @ Light\u2028\u2028Ball\n- Protect"],
    ["an item split from a nickname that starts like a move", "- Ace (Pikachu) @\u2028\u2028Choice Band\n- Protect"],
    ["an item that starts with a nature", "Pikachu @\u2028Adamant\u2028Orb\n- Protect"],
    ["an item name broken by a newline", "Pikachu @ Light\nBall\n- Protect"],
    ["numbers with no label", "Pikachu\n- Protect\n\n252 Spe"],
  ])("hides %s", (_name, paste) => {
    const redacted = redactPasteFields(paste, ALL);
    expect(redacted).not.toMatch(/Light|Ball|Choice|Band|Adamant|Orb|252|32|Sp[de]|Timid|Nature/i);
    expect(redacted).toContain("- Protect");
    // Pages that list species read the paste as stored, so that list must be clean too.
    expect(extractSpecies(paste)).toEqual(["Pikachu"]);
    expect(extractSpecies(redacted)).toEqual(["Pikachu"]);
  });

  // The first line of a block names the Pokemon, whatever its nickname looks like.
  it.each([":)", "EVs: lol", "Level: 9", "Timid", "Mr - X", "- Ace", "3 Stooges", "Porygon2 fan"])(
    "keeps the Pokemon nicknamed %s",
    (nickname) => {
      const paste = `Raichu\n- Fake Out\n\n${nickname} (Pikachu) @ Light Ball\nEVs: 252 Spe\n- Protect`;
      expect(redactPasteFields(paste, ["evs"])).toBe(`Raichu\n- Fake Out\n\n${nickname} (Pikachu) @ Light Ball\n- Protect`);
      expect(redactPasteFields(paste, ALL)).toBe(`Raichu\n- Fake Out\n\n${nickname} (Pikachu)\n- Protect`);
      expect(extractSpecies(paste)).toEqual(["Raichu", "Pikachu"]);
      expect(extractSpecies(redactPasteFields(paste, ALL))).toEqual(["Raichu", "Pikachu"]);
      expect(parseShowdownPaste(paste).pokemon[1]).toMatchObject({ species: "Pikachu", nickname, item: "Light Ball" });
    },
  );

  it.each([
    "Pikachu @ Light Ball",
    "- Big Ace (Pikachu) (F) @ Light Ball",
    "Mr - X (Pikachu) @ Light Ball",
    "252 HP (Pikachu) @ Adamant Orb",
  ])("hides every field with a separator at any two places in the set of %s", (header) => {
    const set = header + "\nAbility: Static\nEVs: 252 Spe / 4 SpD\nIVs: 7 Atk\nTimid Nature\n- Protect";
    const gaps = [...set.matchAll(/\s|(?<=@)|(?<=:)/g)].map((m) => [m.index, m.index + m[0].length]);
    const leaks: string[] = [];
    for (const sep of ["\u2028", "\u2029\u2029", "\v", "\f \f", "\u0085\u0085"]) {
      gaps.forEach(([from, to], i) => {
        for (const [from2, to2] of gaps.slice(i + 1)) {
          const paste = set.slice(0, from) + sep + set.slice(to, from2) + sep + set.slice(to2);
          const redacted = redactPasteFields(paste, ALL);
          if (/Light|Ball|Adamant|Orb|252 Spe|SpD|Atk|Timid/.test(redacted) || extractSpecies(redacted)[0] !== "Pikachu") leaks.push(paste);
        }
      });
    }
    expect(leaks).toEqual([]);
  });

  // Critic pass 2: `SP: 1 HP (pikachu)` is a nickname or a real spread, and nothing in the
  // paste proves which. The Pokemon and its item stay, the numbers never do.
  it.each([
    ["SP: 1 HP (pikachu)", "pikachu", ""],
    ["SP: 1 HP (pikachu) @ Light Ball", "pikachu", " @ Light Ball"],
    ["SP: 1 HP (Pikachu) @ Light Ball", "Pikachu", " @ Light Ball"],
    ["EVs: 252 Spe (pikachu) (F) @ Light Ball", "pikachu (F)", " @ Light Ball"],
    ["SP: 1 HP (iron hands)@Assault Vest", "iron hands", " @ Assault Vest"],
    ["EVs: 252 Spe ( miraidon )", "miraidon", ""],
    ["EVs: 252 Spe (Miraidon)", "Miraidon", ""],
    ["EVs: 252 Spe (Raichu-Alola)", "Raichu-Alola", ""],
    ["EVs: 252 Spe (miraidon) @ 4 HP", "miraidon", ""],
    ["252 HP (Pikachu)", "Pikachu", ""],
    ["max 252 Speed (Pikachu)", "Pikachu", ""],
    ["- 252 Spe (Pikachu)", "Pikachu", ""],
    ["252/0/0/4/0/252 (Pikachu)", "Pikachu", ""],
    ["/ 4 (Pikachu)", "Pikachu", ""],
    ["7 (Pikachu)", "Pikachu", ""],
  ])("keeps the Pokemon of the header %s without its numbers", (header, name, item) => {
    for (const below of ["", "EVs: 4 HP\n", "Ability: Static\nEVs: 4 HP\nTimid Nature\n"]) {
      const paste = `Raichu\n- Fake Out\n\n${header}\n${below}- Protect`;
      const rest = below.replace("EVs: 4 HP\n", "") + "- Protect";
      const redacted = redactPasteFields(paste, ["evs"]);
      expect(redacted).toBe(`Raichu\n- Fake Out\n\n${name}${item}\n${rest}`);
      expect(redactPasteFields(redacted, ["evs"])).toBe(redacted);
      const all = redactPasteFields(paste, ALL);
      expect(all).toBe(`Raichu\n- Fake Out\n\n${name}\n${rest.replace("Timid Nature\n", "")}`);
      // The viewer's browser parses the redacted paste again, so it must still name both Pokemon.
      for (const text of [paste, redacted, all]) {
        expect(extractSpecies(text)).toHaveLength(2);
        expect(parseShowdownPaste(text).pokemon.map((p) => p.moves)).toEqual([["Fake Out"], ["Protect"]]);
      }
    }
  });

  it("hides the numbers of a header whatever stands below a team title", () => {
    const paste = "Pikachu\n- Fake Out\n\nEVs: 252 Spe (miraidon)\n=== Team ===\nRaichu\nEVs: 4 HP";
    expect(redactPasteFields(paste, ["evs"])).toBe("Pikachu\n- Fake Out\n\nmiraidon\n=== Team ===\nRaichu");
  });

  it.each([
    "- 252 Spe", "-252 HP, (M)", "- 4 HP / 252 Atk (Miraidon)", "- 252 (max)", "Spe 252 [Miraidon]", "252 speed (miraidon) (max)",
    "252 (max) @ tailwind", "252+ SpA (Miraidon-matchup) @ 252 Spe", "EVs:\n\n252 / 4 / 252 (M) @ Light Ball", "EVs:\n\n252 (max)",
  ])("hides the spread numbers in %j wherever they stand", (text) => {
    for (const header of ["Pikachu", "Pikachu @ Light Ball", "Ace (Pikachu)"]) {
      for (const sep of ["\n", "\n\n", "\v", "\u2028\u2028"]) {
        for (const below of ["\n", "\n\nEVs: 4 HP\n"]) {
          const redacted = redactPasteFields(header + sep + text + below + "- Protect", ALL);
          expect(redacted).not.toMatch(/\d/);
          // Below a blank line, a spread with a species in brackets is a nickname.
          const isNickname = text.endsWith("(Miraidon)") && sep.length === 2;
          expect(extractSpecies(redacted)).toEqual(isNickname ? ["Pikachu", "Miraidon"] : ["Pikachu"]);
          expect(redacted).toContain("- Protect");
        }
      }
    }
  });

  it("keeps public lines that hold numbers", () => {
    const paste = "Agent 47 (Porygon2) @ Never-Melt Ice\nAbility: Download\nLevel: 50\nDynamax Level: 10\nTera Type: Ice\n- 10,000,000 Volt Thunderbolt\n- Speed Swap";
    expect(redactPasteFields(paste, ["evs", "ivs", "nature"])).toBe(paste);
  });

  it("hides spread numbers written where the item goes", () => {
    expect(redactPasteFields("Pikachu @ 252 Spe\n- Protect", ["evs"])).toBe("Pikachu\n- Protect");
    expect(redactPasteFields("Pikachu @ Light Ball\n- Protect", ["evs"])).toBe("Pikachu @ Light Ball\n- Protect");
  });

  it("shows the header as written when the spread is public", () => {
    const paste = "SP: 1 HP (pikachu) @ Light Ball\nIVs: 0 Atk\n- Protect";
    expect(redactPasteFields(paste, ["ivs"])).toBe("SP: 1 HP (pikachu) @ Light Ball\n- Protect");
  });

  it("keeps a header that looks like a spread when only its item is hidden", () => {
    const paste = "Raichu\n- Fake Out\n\nSP: 1 HP (pikachu) @ Light Ball\nAbility: Static\n- Protect";
    const redacted = redactPasteFields(paste, ["item"]);
    expect(redacted).toBe(paste.replace(" @ Light Ball", ""));
    expect(extractSpecies(redacted)).toEqual(["Raichu", "pikachu"]);
    expect(redactPasteFields(redacted, ["item"])).toBe(redacted);
  });

  it.each([
    "EVs: 252 Spe (max)",
    "EVs: 252 Spe (Max)",
    "252 Spe (max)",
    "SP: 32 Spe (outspeeds base 100)",
    "IVs: 0 Atk (foul play)",
    "EVs: 252 Spe (max) @ tailwind",
    "EVs: 4 HP / 252 Atk / 252 Spe (max) @ tailwind",
    "EVs: 4 HP / 252 Atk / 252 Spe (Pikachu)",
    "EVs: HP 4 / Spe 252 (pikachu)",
    "EVs: 252 Spe (Miraidon-matchup)",
  ])("still hides the real spread %s below a stray blank line", (spread) => {
    for (const paste of [`Pikachu\n\n${spread}\n- Protect`, `Pikachu\n- Protect\n\n${spread}`]) {
      expect(extractSpecies(paste)).toEqual(["Pikachu"]);
      expect(parseShowdownPaste(paste).pokemon).toEqual([expect.objectContaining({ species: "Pikachu", moves: ["Protect"] })]);
      for (const fields of [ALL, ["evs", "ivs", "item"] as const]) {
        expect(redactPasteFields(paste, fields).split("\n").filter(Boolean)).toEqual(["Pikachu", "- Protect"]);
      }
    }
  });

  it("hides the numbers of a spread whose note names a species", () => {
    for (const paste of [
      "Pikachu\n\nEVs: 252 Spe (miraidon)\n- Protect",
      "Pikachu\vEVs: 252 Spe (miraidon)\n- Protect",
      "Pikachu\n\n252 Spe (miraidon)\n- Protect",
      "SP: 1 HP (Pikachu)\n252 Spe (Miraidon)\n- Protect",
      "Pikachu @ Light Ball\u2028\u2028252 Spe (Miraidon)\n- Protect",
    ]) {
      expect(redactPasteFields(paste, ["evs", "item"])).not.toContain("252");
    }
  });

  it.each(["max", "Max"])("hides a spread with the note %s after a stray blank line and a Unicode separator", (note) => {
    const paste = `Pikachu\n\nAbility: Static\vEVs: 252 Spe (${note})\n- Protect`;
    expect(redactPasteFields(paste, ALL)).not.toMatch(/252|max/i);
    expect(extractSpecies(paste)).toEqual(["Pikachu"]);
  });

  it.each([
    "Timid Nature",
    "Timid Nature (fast)",
    "Timid Nature # fast",
    "timid nature, fast",
    "TIMID  NATURE - fast",
    "Timid\u2028Nature\u2028(fast)",
    "Timid\u00a0Nature\v# fast",
    "Timid\nNature (fast)",
    "TimidNature (fast)",
    "Nature: Timid",
    "Timid",
    "Timid (fast)",
    "- Timid Nature",
    "Ability: Static\u2028Timid Nature (fast)",
    "EVs: 252 Spe Timid",
  ])("hides the nature in %j, wherever the line stands", (nature) => {
    for (const paste of [
      `Pikachu\n${nature}\n- Protect`,
      `Pikachu\u2028${nature}\n- Protect`,
      `Pikachu @ Light Ball\u2028${nature}\n- Protect`,
      `Pikachu\n- Protect\n${nature}`,
      `Pikachu\n- Protect\u2028${nature}\n- Thunderbolt`,
    ]) {
      const redacted = redactPasteFields(paste, ["nature"]);
      expect(redacted).not.toMatch(/timid|nature|fast/i);
      expect(redacted).toMatch(/^Pikachu/);
    }
    if (!nature.includes("Ability")) expect(redactPasteFields(`Pikachu\n${nature}\n- Protect`, ["nature"])).toBe("Pikachu\n- Protect");
  });

  it.each(["Timid (Miraidon)", "Timid Nature (Miraidon)"])("hides %j, whose note names a species", (nature) => {
    for (const paste of [`Pikachu\n${nature}\n- Protect`, `Pikachu\n- Protect\n${nature}`]) {
      expect(redactPasteFields(paste, ["nature"])).toBe("Pikachu\n- Protect");
    }
    for (const paste of [`Pikachu\u2028${nature}\n- Protect`, `Pikachu @ Light Ball\u2028${nature}\n- Protect`]) {
      expect(redactPasteFields(paste, ["nature"])).not.toMatch(/timid|nature/i);
    }
  });

  it("hides a nature below a stray blank line and keeps the set whole", () => {
    for (const nature of ["Timid Nature (fast)", "Nature: Timid", "Timid (fast)"]) {
      const paste = `Pikachu\nAbility: Static\n\n${nature}\n- Protect`;
      expect(redactPasteFields(paste, ["nature"])).toBe("Pikachu\nAbility: Static\n- Protect");
      expect(parseShowdownPaste(paste).pokemon).toEqual([expect.objectContaining({ species: "Pikachu", moves: ["Protect"] })]);
    }
  });

  it("keeps the Pokemon and drops a nature written into its first line", () => {
    expect(redactPasteFields("Timid Nature (Pikachu) (F) @ Light Ball\n- Protect", ["nature"])).toBe("Pikachu (F) @ Light Ball\n- Protect");
    expect(redactPasteFields("Pikachu Timid Nature @ Light Ball\n- Protect", ["nature"])).toBe("Pikachu @ Light Ball\n- Protect");
  });

  it("hides an item with a note and no spaces around the @, and keeps an @ in a nickname", () => {
    expect(redactPasteFields("Pikachu@Light Ball (fast)\n- Protect", ["item"])).toBe("Pikachu\n- Protect");
    expect(redactPasteFields("Pikachu@Light Ball (Raichu)\n- Protect", ["item"])).toBe("Pikachu\n- Protect");
    expect(redactPasteFields("S@sh (Pikachu)\n- Protect", ["item"])).toBe("S@sh (Pikachu)\n- Protect");
  });

  it("keeps the Pokemon when its item runs into a hidden nature", () => {
    expect(redactPasteFields("Pikachu @ Light Ball (fast) Timid Nature\n- Protect", ["nature"])).toBe("Pikachu\n- Protect");
  });

  it("keeps names that contain a nature when natures are hidden", () => {
    const paste = "Brave Boy (Pikachu) @ Adamant Orb\nAbility: Static\n- Calm Mind\n- Brave Bird\n- Nature Power\n- Nature's Madness\n\nTimid (Raichu) @ Lax Incense\n- Protect";
    expect(redactPasteFields(paste, ["nature"])).toBe(paste);
  });

  it("leaves one Pokemon, with nothing hidden showing, when blank lines split its set", () => {
    const paste = GARCHOMP_BLOCK.split("\n").join("\n\n");
    const redacted = redactPasteFields(paste, ALL);
    expect(redacted).not.toMatch(SECRET);
    expect(parseShowdownPaste(redacted).pokemon).toHaveLength(1);
  });

  it("does not join separate Pokemon or drop public lines", () => {
    const paste = "Pikachu\nEVs:\n\nRaichu @ Light Ball\nEVs: 252 Spe\n\n3 Stooges (Dugtrio)\nAbility: Arena Trap\n- Protect\u2028\u2028Garchomp @ Life Orb\n- Protect";
    expect(extractSpecies(paste)).toEqual(["Pikachu", "Raichu", "Dugtrio", "Garchomp"]);
    expect(redactPasteFields(paste, ["evs"])).toBe(
      "Pikachu\n\nRaichu @ Light Ball\n\n3 Stooges (Dugtrio)\nAbility: Arena Trap\n- Protect\n\nGarchomp @ Life Orb\n- Protect",
    );
  });

  // Review 5: an item note that names a species made the item read as a nickname.
  it.each([
    ["Pikachu @\nLi\u200bght Ball (Pikachu)", "Pikachu"],
    ["Pikachu @\nLight Ball (Pikachu)", "Pikachu"],
    ["Pikachu (M)@Light Ball (Pikachu)", "Pikachu (M)"],
    ["Pikachu @\n\nLight Ball (Pikachu)", "Pikachu"],
    ["Pikachu\n@\nLight Ball (Pikachu)", "Pikachu"],
    ["Pikachu @\u2028Light Ball (Pikachu)", "Pikachu"],
    ["Pikachu @ Light\nBall (Pikachu)", "Pikachu"],
    ["Pikachu @ Light\n\nBall (Pikachu)", "Pikachu"],
    ["Pikachu (fast)@Light Ball (Raichu)", "Pikachu"],
    ["Pikachu (M)@Some New Item (Pikachu)", "Pikachu (M)"],
    ["Ace (Pikachu) (M)@Light Ball (Raichu)", "Ace (Pikachu) (M)"],
    ["S@sh (Pikachu)@Light Ball (Raichu)", "S@sh (Pikachu)"],
    ["S@sh (Pikachu) (M)", "S@sh (Pikachu) (M)"],
    ["Mew@Two (Mewtwo)", "Mewtwo"],
    // Nothing proves that these are nicknames, so only the species stays.
    ["Ace@Light Ball (Pikachu)", "Pikachu"],
    ["Light Ball (Pikachu)", "Pikachu"],
  ])("hides the item in %j", (header, expected) => {
    expect(redactPasteFields(`${header}\n- Protect`, ["item"])).toBe(`${expected}\n- Protect`);
  });

  it.each([
    ["Item: Light Ball (Pikachu)", ""],
    ["\nItem: Light Ball (Pikachu)", ""],
    ["Item:\n\nLight Ball (Pikachu)", ""],
    ["Light Ball (Pikachu)", ""],
    ["Ability: Static Item: Light Ball", "Ability: Static\n"],
    ["Ability: Static\u2028Light Ball", "Ability: Static\n"],
    ["Ability: Static Light\u2028Ball (Pikachu)", "Ability: Static\n"],
    ["Tera Type: Fire\u2028Light Ball", "Tera Type: Fire\n"],
    ["Tera Type: Fire @ Light\n\nBall (Pikachu)", "Tera Type: Fire\n"],
    ["- Metronome (Light Ball)", "- Metronome\n"],
  ])("hides an item outside the first line: %j", (line, expected) => {
    expect(redactPasteFields(`Pikachu\n${line}\n- Protect`, ["item"])).toBe(`Pikachu\n${expected}- Protect`);
  });

  // Review 6: a list line below an open item marker was read as a move and shown.
  it.each([
    "\nItem:\n- Light Ball",
    " @\n- Light Ball",
    " @ \n- Li\u200bght Ball (fast)",
    "\nItem:\n\n- Light Ball (Pikachu)",
    " @\u2028- Light Ball",
    " @\n\n- Light Ball",
    "\nItem\n- Light Ball",
    "\nItem -\n- Light Ball",
    "\nItem:\n-\nLight Ball",
    "\nItem:\n- - Light Ball",
    "\nItem:\n\u2022 Light Ball",
    " @\n- Light\n- Ball",
    "\n- Light Ball",
    "\nAbility: Light Ball",
    // These open with a move, or are one.
    "\nItem:\n- Toxic Orb",
    " @\n- Psychic Memory (fast)",
    "\nItem:\n- Metronome",
    " @\n- Metronome (Pikachu)",
  ])("hides an item in a list line: %j", (text) => {
    expect(redactPasteFields(`Pikachu${text}\n- Protect`, ["item"])).toBe("Pikachu\n- Protect");
  });

  it("keeps moves and abilities that share a name with an item", () => {
    const paste = "Pikachu\nAbility: Magnet Pull\n- Metronome\n- Magnet Rise\n- Toxic\n- Psychic";
    expect(redactPasteFields(paste, ["item"])).toBe(paste);
    expect(redactPasteFields("Pikachu @\n- Magnet Rise\n- Metronome", ["item"])).toBe("Pikachu\n- Magnet Rise\n- Metronome");
  });

  it.each([
    ["Nature:\n- Timid", ["nature"]],
    ["Nature:\n\n- Timid (fast)", ["nature"]],
    ["EVs:\n- 252 Spe", ["evs"]],
    ["EVs:\n- full speed", ["evs"]],
    ["SP:\n- max\n- speed", ["evs"]],
    ["IVs:\n\u2022 0 Atk", ["ivs"]],
  ] as const)("hides the value below an open field: %j", (text, fields) => {
    expect(redactPasteFields(`Pikachu\n${text}\n- Protect`, [...fields])).toBe("Pikachu\n- Protect");
  });

  it("keeps the next Pokemon, and nothing else, below an open field and a blank line", () => {
    expect(redactPasteFields("Pikachu\nEVs:\n\nmax speed\n- Protect", ["evs"])).not.toContain("max");
    expect(redactPasteFields("Pikachu\nEVs:\n\nmax speed (Raichu) (F) @ Light Ball\n- Protect", ["evs"])).toBe("Pikachu\n\nRaichu (F) @ Light Ball\n- Protect");
  });

  it("shows no hidden EVs, IVs or nature next to a Tera Type", () => {
    const paste = "Pikachu\nTera Type: Fire\u2028252 Spe\nTera Type: Fire\u2028Timid Nature (fast)\n- Protect";
    expect(redactPasteFields(paste, ["evs", "ivs", "nature"])).toBe("Pikachu\nTera Type: Fire\nTera Type: Fire\n- Protect");
  });

  it("does not take the next Pokemon for an item", () => {
    const paste = "Pikachu @\n\nRaichu @ Light Ball\n- Stored Power\n\nHerb (Garchomp)\n- Protect";
    expect(extractSpecies(paste)).toEqual(["Pikachu", "Raichu", "Garchomp"]);
    expect(extractSpecies(redactPasteFields(paste, ["item"]))).toEqual(["Pikachu", "Raichu", "Garchomp"]);
  });

  // Review 7: an open item took the header of the next Pokemon, and its moves went to the one above.
  const REST = "Ability: Static\n- Protect\n\nDitto\n\nMew\n\nAbra\n\nGengar";
  it.each([
    ["Raichu (F)", "Raichu (F)"],
    ["Raichu", "Raichu"],
    ["Raichu (F) @ Sitrus Berry", "Raichu (F)"],
    ["Ace (Raichu) (F)", "Raichu (F)"],
    ["Raichu (fast)", "Raichu"],
    ["Ace (Raichu) (fast)", "Raichu"],
    ["Ace\v(Raichu)", "Raichu"],
    // The nickname can be the item that is hidden, so only the species stays.
    ["Leftovers (Snorlax) @ Sitrus Berry", "Snorlax"],
    ["Leftovers (Snorlax)", "Snorlax"],
    ["- Leftovers (Snorlax)", "Snorlax"],
    ["Leftovers (Snorlax) (fast)", "Snorlax"],
  ])("keeps the next Pokemon and its moves below an empty Item: %j", (header, shown) => {
    const redacted = redactPasteFields(`Pikachu\nAbility: Lightning Rod\n- Fake Out\nItem:\n\n${header}\n${REST}`, ["item"]);
    expect(redacted).toBe(`Pikachu\nAbility: Lightning Rod\n- Fake Out\n\n${shown}\n${REST}`);
    const team = parseShowdownPaste(redacted).pokemon;
    expect(team).toHaveLength(6);
    expect(team.slice(0, 2).map((mon) => mon.moves)).toEqual([["Fake Out"], ["Protect"]]);
  });

  it.each([
    ["Pikachu @ Focus\n\nSash (Raichu)", "Pikachu\n\nRaichu"],
    ["Pikachu\nItem: Focus\n\nSash (Raichu) @ Leftovers", "Pikachu\n\nRaichu"],
    ["Pikachu\nAbility: Static Light\n\nBall (Raichu)", "Pikachu\nAbility: Static\n\nRaichu"],
    ["Pikachu\nTera Type: Fire Light\n\nBall (Raichu) (M)", "Pikachu\nTera Type: Fire\n\nRaichu (M)"],
  ])("hides both halves of an item that end up on two Pokemon: %j", (paste, expected) => {
    expect(redactPasteFields(`${paste}\n- Protect`, ["item"])).toBe(`${expected}\n- Protect`);
  });

  it("keeps a Tera Type, a move and a species that only look like half an item", () => {
    const paste = "Golem\nTera Type: Fire\n\nStone (Raichu)\n- Thunder\n\nStone (Pikachu)\n- Protect";
    expect(redactPasteFields(paste, ["item"])).toBe("Golem\nTera Type: Fire\n\nRaichu\n- Thunder\n\nPikachu\n- Protect");
  });

  it("reads the item note the same after a blank line above the item", () => {
    const paste = "Pikachu [fast] @ Raichunite X (Pikachu)\n\nItem:\n\nRaichunite X (Pikachu)\nEVs: 252 Spe\n- Protect";
    expect(parseShowdownPaste(paste).pokemon).toHaveLength(1);
    expect(parseShowdownPaste(redactPasteFields(paste, ["evs"])).pokemon).toHaveLength(1);
  });

  it("keeps the first Pokemon when a numbered item below an open @ names another", () => {
    expect(redactPasteFields("Pikachu@\n1. Never-Melt Ice (Raichu)\n- Protect", ["item"])).toBe("Pikachu\n- Protect");
  });

  // Review 8: a nickname that is a move gave its whole set to the Pokemon above.
  const MOVE_TEAM = (header: string) => `Pikachu\n- Fake Out\n\n${header}\nAbility: Static\n- Thunderbolt\n\nDitto\n\nMew\n\nAbra\n\nGengar`;
  it.each([
    ["- Protect (Raichu) (F) @ Life Orb", "- Protect (Raichu) (F)"],
    ["- Protect (Raichu) (F)", "- Protect (Raichu) (F)"],
    // Without its item, "- Protect (Raichu)" would read as a move again.
    ["- Protect (Raichu) @ Life Orb", "Raichu"],
    ["- Protect (Raichu) @", "Raichu"],
    // Metronome is an item too.
    ["- Metronome (Raichu) (F) @ Life Orb", "Raichu (F)"],
  ])("keeps a Pokemon whose nickname is a move: %j", (header, shown) => {
    const paste = MOVE_TEAM(header);
    expect(redactPasteFields(paste, ["item"])).toBe(MOVE_TEAM(shown));
    const views: PrivateField[][] = [[], ["item"], ["evs"], ["nature"], ["evs", "nature", "item"], [...ALL]];
    for (const fields of views) {
      const team = parseShowdownPaste(redactPasteFields(paste, fields)).pokemon;
      expect(team.map((mon) => mon.species)).toEqual(["Pikachu", "Raichu", "Ditto", "Mew", "Abra", "Gengar"]);
      expect(team.slice(0, 2).map((mon) => [mon.ability, mon.moves])).toEqual([[null, ["Fake Out"]], ["Static", ["Thunderbolt"]]]);
    }
  });

  // Review 9: a gender or an item after the species wins over every shape of nickname.
  const LINE_NICKNAMES = [
    "252 HP Atk", "- HP Atk", "EVs: 4 HP / 252 Atk", "- 252 HP / 4 Def", "Item: Berry", "Item: Light Ball", "- Item: Berry", "Ability: As One", "Ability: Static",
    "Timid Nature", "Nature: Timid", "- Timid", "1. Timid", "HP Atk Timid", "252 Timid", "Timid Ability:", "Timid [x] Nature", "1. HP Atk", "2) 252 HP Atk", "- 1. Protect", "- Protect", "Tera Type: Fire", "Level: 50",
  ];
  const SUFFIXES = ["(F) @ Life Orb", "@ Life Orb", "(F)", "@"];
  it.each(LINE_NICKNAMES.flatMap((name) => SUFFIXES.map((suffix) => `${name} (Raichu) ${suffix}`)))("keeps a Pokemon whose nickname is a set line: %j", (header) => {
    const paste = MOVE_TEAM(header);
    const views: PrivateField[][] = [[], ["item"], ["evs"], ["ivs"], ["nature"], ["evs", "nature", "item"], [...ALL]];
    for (const fields of views) {
      const shown = redactPasteFields(paste, fields);
      const team = parseShowdownPaste(shown).pokemon;
      expect(team.map((mon) => mon.species)).toEqual(["Pikachu", "Raichu", "Ditto", "Mew", "Abra", "Gengar"]);
      expect(team.slice(0, 2).map((mon) => [mon.ability, mon.moves])).toEqual([[null, ["Fake Out"]], ["Static", ["Thunderbolt"]]]);
      expect(team[1].gender).toBe(header.includes("(F)") ? "F" : null);
      if (fields.includes("evs")) expect(shown).not.toMatch(/252/);
      if (fields.includes("nature")) expect(shown).not.toMatch(/Timid/);
      if (fields.includes("item")) expect(shown).not.toMatch(/Berry|Light Ball|Life Orb/);
    }
  });

  // Review 10: the @ after the species in brackets is the item's, whatever @ the nickname has.
  const AT_NICKNAMES = ["Mew@home", "@Ace", "@Mew", "Mew@Life Orb", "Mew@Ditto", "Mew (F)@home", "S@sh", "a@b@c", "@@Ace", "- @Ace", "Mew@", "@Life Orb",
    // Review 11: the last species in brackets counts, also when an @ follows an earlier one.
    "A (Mew)@B", "A (Mew)@", "A (Mew) (F)@B", "A (Mew) @B", "(Mew)@B (Ditto)@C", "- Protect (Mew)@B", "A (Mew)@Life Orb"];
  it.each([
    ...AT_NICKNAMES.flatMap((name) => ["(F) @ Life Orb", "@ Life Orb", "@Life Orb", "(F)@Life Orb", "(F)", "@"].map((suffix) => `${name} (Raichu) ${suffix}`)),
    ...["Mew@home", "@Ace", "@Mew", "Mew@Ditto", "Mew (F)@home", "A (Mew)@B", "- Protect (Mew) @B"].map((name) => `${name} (Raichu)`),
    ...["Mew @ home", "@ Ace", "@ Life Orb", "a @ b @ c", "A (Mew) @ B"].flatMap((name) => ["(F) @ Life Orb", "@ Life Orb", "@"].map((suffix) => `${name} (Raichu) ${suffix}`)),
  ])("keeps the species of a nickname with an @: %j", (header) => {
    const paste = MOVE_TEAM(header);
    const views: PrivateField[][] = [[], ["item"], ["evs"], ["nature"], ["evs", "nature", "item"], [...ALL]];
    for (const fields of views) {
      const shown = redactPasteFields(paste, fields);
      const team = parseShowdownPaste(shown).pokemon;
      expect(team.map((mon) => mon.species)).toEqual(["Pikachu", "Raichu", "Ditto", "Mew", "Abra", "Gengar"]);
      expect(team.slice(0, 2).map((mon) => [mon.ability, mon.moves])).toEqual([[null, ["Fake Out"]], ["Static", ["Thunderbolt"]]]);
      expect(team[1].gender).toBe(/\(Raichu\) ?\(F\)/.test(header) ? "F" : null);
      expect(team[1].item).toBe(/\) (?:\(F\))? ?@ ?Life Orb$/.test(header) && !fields.includes("item") ? "Life Orb" : null);
      if (fields.includes("item")) expect(shown).not.toMatch(/Life Orb|home/);
    }
  });

  it.each([
    ["Pikachu@Light Ball", "Pikachu"],
    ["Pikachu (M)@Light Ball (Pikachu)", "Pikachu (M)"],
    ["Pikachu(M)@Light Ball", "Pikachu(M)"],
    ["Pikachu @ Light Ball (Raichu)", "Pikachu"],
    ["Ace (Pikachu)@Light Ball (Raichu)", "Ace (Pikachu)"],
    ["Ace (Pikachu)@New Item (Pikachu)", "Ace (Pikachu)"],
    ["Ace (Pikachu) @ Light Ball (Raichu) @ x", "Ace (Pikachu)"],
    ["Pikachu\n\n@ Light Ball (Pikachu)", "Pikachu"],
  ])("still reads the item of %j", (header, shown) => {
    const [mon, ...rest] = parseShowdownPaste(`${header}\n- Protect`).pokemon;
    expect(rest).toEqual([]);
    expect(mon).toMatchObject({ species: "Pikachu", gender: header.includes("(M)") ? "M" : null, item: expect.stringMatching(/^(?:Light Ball|New Item)/), moves: ["Protect"] });
    expect(redactPasteFields(`${header}\n- Protect`, ["item"])).toBe(`${shown}\n- Protect`);
  });

  it.each(["- Light Ball", "1. Light Ball", "Light Ball"])("reads the item %j below an open @, also with a species and a gender in its note", (item) => {
    const paste = `Garchomp\n- Dig\n\nPikachu@\n${item} (Raichu) (M)\n- Protect`;
    expect(parseShowdownPaste(paste).pokemon.map((mon) => mon.species)).toEqual(["Garchomp", "Pikachu"]);
    expect(redactPasteFields(paste, ["item"])).toBe("Garchomp\n- Dig\n\nPikachu\n- Protect");
  });

  it("hides a nature word next to an @ in a nickname", () => {
    expect(redactPasteFields("@Timid (Raichu) (F) @ Life Orb\n- Protect", ["nature"])).toBe("Raichu (F) @ Life Orb\n- Protect");
  });

  it("starts the next Pokemon at an item nickname with a gender, also below an open item", () => {
    const paste = "Pikachu\nItem:\n\nLight Ball (Pikachu) (F)\n- Protect";
    expect(parseShowdownPaste(paste).pokemon.map((mon) => mon.moves)).toEqual([[], ["Protect"]]);
    expect(redactPasteFields(paste, ["item"])).toBe("Pikachu\n\nPikachu (F)\n- Protect");
  });

  // Review 11: the block itself shows that its first line is a nickname, without a gender or an item.
  const NOTED = ["- Protect", "252 HP Atk", "Item: Berry", "- HP Atk", "EVs: 252 HP / 4 Atk", "Ability: As One"];
  const LAST_FOUR = "\n\nMew\n\nAbra\n\nGengar\n\nRaichu";
  const FULL = "Pikachu @ Light Ball\nAbility: Static\n- Fake Out\n- Thunderbolt\n- Encore\n- Protect";
  it.each(NOTED.flatMap((name) => [
    ["a full set", FULL, `${name} (Ditto)\nAbility: Imposter\n- Transform`],
    ["four moves", "Pikachu\n- Fake Out\n- Thunderbolt\n- Encore\n- Surf", `${name} (Ditto)\n- Transform`],
    ["an ability and a move", "Pikachu\nAbility: Static\n- Fake Out", `${name} (Ditto)\nAbility: Imposter\n- Transform`],
    ["a move", "Pikachu\n- Fake Out", `${name} (Ditto)\nAbility: Imposter\n- Transform`],
    ["an empty field", "Pikachu\n- Fake Out\nEVs:", `${name} (Ditto)\nAbility: Imposter\n- Transform`],
    ["a stray blank line", FULL, `${name} (Ditto)\n\nAbility: Imposter\n- Transform`],
  ].map(([where, above, block]) => [name, where, above, block])))("reads the block of %j (Ditto) below %s as a Pokemon", (_name, _where, above, block) => {
    for (const fields of [[], ["item"], ["evs"], ["ivs"], ["nature"], ["evs", "nature", "item"], [...ALL]] as PrivateField[][]) {
      const team = parseShowdownPaste(redactPasteFields(`${above}\n\n${block}${LAST_FOUR}`, fields)).pokemon;
      expect(team.map((mon) => mon.species)).toEqual(["Pikachu", "Ditto", "Mew", "Abra", "Gengar", "Raichu"]);
      expect([team[1].ability, team[1].moves]).toEqual([block.includes("Imposter") ? "Imposter" : null, ["Transform"]]);
      expect(team[0].moves).not.toContain("Transform");
    }
  });

  it("reads such a block as a Pokemon at the start of the paste, and below a second item or spread", () => {
    const species = (paste: string) => parseShowdownPaste(paste).pokemon.map((mon) => mon.species);
    expect(species("- Protect (Ditto)\nAbility: Imposter\n- Transform\n\nMew")).toEqual(["Ditto", "Mew"]);
    expect(species("Pikachu @ Light Ball\n- Fake Out\n\nItem: Berry (Ditto)\n- Transform")).toEqual(["Pikachu", "Ditto"]);
    expect(species("Pikachu\nEVs: 252 Spe\n- Fake Out\n\n252 HP Atk (Ditto)\n- Transform")).toEqual(["Pikachu", "Ditto"]);
  });

  // Review 12: a field that the set above already has, in any place, or any field below a move, shows another set.
  const HELD = {
    item: [["Pikachu @ Light Ball", "Pikachu\nItem: Light Ball", "Pikachu\n@ Light Ball"], ["Item: Choice Scarf", "@ Choice Scarf"]],
    ability: [["Pikachu\nAbility: Static", "Pikachu Ability: Static"], ["Ability: Imposter"]],
    spread: [["Pikachu\nEVs: 252 Spe", "Pikachu\nSP: 32 Spe", "Pikachu\n252 HP / 4 Atk"], ["EVs: 252 HP", "SP: 32 HP", "252 HP / 4 Atk"]],
    nature: [["Pikachu\nTimid Nature", "Pikachu\nNature: Timid", "Pikachu\nTimid"], ["Bold Nature", "Nature: Bold", "Bold"]],
  };
  const VIEWS: PrivateField[][] = [[], ["item"], ["evs"], ["nature"], ["evs", "nature", "item"], [...ALL]];
  const REPEATS = Object.values(HELD).flatMap(([above, below]) => above.flatMap((set) => below.map((line) => [set, line])));
  it.each(["- Protect", "252 HP Atk", "- HP Atk", "Item: Berry", "Item: Leftovers", "Item: Lucky"].flatMap((name) => REPEATS.map(([set, line]) => [name, set, line])))(
    "reads %j (Ditto) as a Pokemon when %j is followed by a second %j",
    (name, set, line) => {
      for (const above of [set, `${set}\n- Fake Out`]) {
        for (const gap of ["\n", "\n\n"]) {
          const paste = `${above}\n\n${name} (Ditto)${gap}${line}\n- Transform${LAST_FOUR}`;
          for (const fields of VIEWS) {
            const team = parseShowdownPaste(redactPasteFields(paste, fields)).pokemon;
            expect(team).toHaveLength(6);
            expect(team[1]).toMatchObject({ species: "Ditto", moves: ["Transform"] });
            expect(team[0].moves).toEqual(above === set ? [] : ["Fake Out"]);
          }
        }
      }
    },
  );

  it.each(["Item: Choice Scarf", "@ Choice Scarf", "Ability: Imposter", "EVs: 252 HP", "Bold Nature", "Nature: Bold", "Bold", "Tera Type: Water", "Level: 50"])(
    "reads - Protect (Ditto) above %j as a Pokemon, because no field stands below a move",
    (line) => {
      for (const fields of VIEWS) {
        const team = parseShowdownPaste(redactPasteFields(`Pikachu\n- Fake Out\n\n- Protect (Ditto)\n${line}\n- Transform`, fields)).pokemon;
        expect(team.map((mon) => [mon.species, mon.moves])).toEqual([["Pikachu", ["Fake Out"]], ["Ditto", ["Transform"]]]);
      }
    },
  );

  it.each(["Item: Choice Scarf", "Ability: Imposter", "Bold Nature", "Level: 50"])("reads - HP Atk (Ditto) above %j as a Pokemon, also below a set without fields", (line) => {
    const { pokemon } = parseShowdownPaste(`Pikachu\n\n- HP Atk (Ditto)\n${line}\n- Transform`);
    expect(pokemon.map((mon) => [mon.species, mon.moves])).toEqual([["Pikachu", []], ["Ditto", ["Transform"]]]);
  });

  // Review 13: any field below the nickname shows another set, also one that the set above does not have.
  const ABOVE = ["Pikachu", "Pikachu @ Light Ball", "Pikachu\nItem: Light Ball", "Pikachu\nAbility: Static", "Pikachu\nEVs: 252 Spe", "Pikachu\nTimid Nature", "Pikachu\nLevel: 50", "Pikachu @ Light Ball\nAbility: Static\nEVs: 252 Spe\nTimid Nature"];
  const FIELDS = ["Item: Choice Scarf", "@ Choice Scarf", "Ability: Imposter", "EVs: 252 HP", "252 HP / 4 Atk", "Bold Nature", "Bold", "Tera Type: Water", "Level: 50"];
  it.each(["- Protect", "252 HP Atk", "- HP Atk", "Item: Berry", "Item: Leftovers", "EVs: 252 HP / 4 Atk", "Ability: As One"].flatMap((name) => ABOVE.map((above) => [name, above])))(
    "reads %j (Ditto) below %j as a Pokemon, whatever field it has",
    (name, above) => {
      for (const field of FIELDS) {
        for (const fields of VIEWS) {
          const team = parseShowdownPaste(redactPasteFields(`${above}\n\n${name} (Ditto)\n${field}\n- Transform${LAST_FOUR}`, fields)).pokemon;
          expect(team.map((mon) => mon.species)).toEqual(["Pikachu", "Ditto", "Mew", "Abra", "Gengar", "Raichu"]);
          expect(team.slice(0, 2).map((mon) => mon.moves)).toEqual([[], ["Transform"]]);
        }
      }
    },
  );

  it("keeps a note about the set above with that set, also when more fields follow", () => {
    const team = (paste: string) => parseShowdownPaste(paste).pokemon.map((mon) => [mon.species, mon.moves]);
    expect(team("Calyrex-Ice @ Leftovers\n\nAbility: As One (Glastrier)\nEVs: 252 HP\nAdamant Nature\n- Protect")).toEqual([["Calyrex-Ice", ["Protect"]]]);
    expect(team("Calyrex-Ice @ Leftovers\n\nAbility: As One (Ditto)\nEVs: 252 HP\n- Transform")).toEqual([["Calyrex-Ice", []], ["Ditto", ["Transform"]]]);
    expect(team("Pikachu\n\nItem: Light Ball (Pikachu)\nAbility: Static\n- Surf")).toEqual([["Pikachu", ["Surf"]]]);
    expect(team("Pikachu\n- 252 HP / 4 Atk (Raichu)\nEVs: 4 HP\n- Surf")).toEqual([["Pikachu", ["252 HP / 4 Atk (Raichu)", "Surf"]]]);
  });

  it("keeps a move with a note, and a note about the set above, with that set", () => {
    const moves = (paste: string) => parseShowdownPaste(paste).pokemon.map((mon) => mon.moves);
    expect(moves("Pikachu @ Light Ball\nAbility: Static\nEVs: 252 Spe\nTimid Nature\n- Fake Out\n\n- Protect (Miraidon)\n- Surf")).toEqual([["Fake Out", "Protect (Miraidon)", "Surf"]]);
    expect(moves("Pikachu @ Light Ball\nItem: Light Ball\n- Fake Out\n\n- Protect (Miraidon)\n- Surf")).toEqual([["Fake Out", "Protect (Miraidon)", "Surf"]]);
    expect(moves("Pikachu @ Light Ball\n\nItem: Light Ball (Pikachu)\n- Surf")).toEqual([["Surf"]]);
    expect(moves("Pikachu @ Light Ball\nAbility: Static\n\nEVs: 252 HP / 4 Atk (Pikachu)\n- Surf")).toEqual([["Surf"]]);
    expect(moves("EVs: lol (Pikachu)\n\nEVs: 252 HP / 4 Atk (Pikachu)\n- Surf")).toEqual([["Surf"]]);
    expect(moves("Pikachu\n- Fake Out\n\n- Protect (Miraidon)\n\n- Thunderbolt")).toEqual([["Fake Out", "Protect (Miraidon)", "Thunderbolt"]]);
  });

  it("still ends an open spread with numbers that have a species in their note", () => {
    const paste = "Pikachu\nEVs:\n\n252 HP / 4 Atk (Pikachu)\n- Protect";
    expect(parseShowdownPaste(paste).pokemon).toEqual([expect.objectContaining({ species: "Pikachu", moves: ["Protect"], evs: expect.objectContaining({ hp: 252 }) })]);
    expect(redactPasteFields(paste, ["evs"])).toBe("Pikachu\n- Protect");
  });

  it("keeps a set line with a species in its note part of the set, unless a blank line stands above it", () => {
    const species = (line: string, gap: string) => parseShowdownPaste(`Pikachu\n- Fake Out${gap}${line}\n- Thunderbolt`).pokemon.map((mon) => mon.species);
    for (const line of ["EVs: 252 HP / 4 Atk (Miraidon)", "Item: Light Ball (Pikachu)", "Ability: As One (Glastrier)", "- 252 HP / 4 Atk (Raichu)", "- Protect (Miraidon)"]) {
      expect(species(line, "\n")).toEqual(["Pikachu"]);
    }
    // Below a blank line, only a known move or a note about Pikachu itself is no nickname.
    for (const line of ["Item: Light Ball (Pikachu)", "EVs: 252 HP / 4 Atk (Pikachu)", "- Protect (Miraidon)"]) expect(species(line, "\n\n")).toEqual(["Pikachu"]);
    expect(species("EVs: 252 HP / 4 Atk (Miraidon)", "\n\n")).toEqual(["Pikachu", "Miraidon"]);
    expect(species("Ability: As One (Glastrier)", "\n\n")).toEqual(["Pikachu", "Glastrier"]);
    expect(species("- 252 HP / 4 Atk (Raichu)", "\n\n")).toEqual(["Pikachu", "Raichu"]);
  });

  // Review 15 and 16: a nickname that opens with a move, or has other punctuation than the move, is no move.
  it.each(
    ["- F.L.Y", "- R.A.G.E", "- F---ly", "- F'ly", "- F_ly", "- F ly", "- Fake.Out", "- Fake-Out", "- FakeOut", "- U.turn", "- U turn", "- Kings Shield", "- Will O Wisp", "- Fly / Ace", "- Fly [Ace]", "- Fly (Ace)", "- Fly/Ace", "- Fly / Protect", "- Fly (Mew)", "- Fly /", "- Fly []", "- Fly!", "- Fly:", "- Fly -", "- Fly - Ace", "- Fly, Ace", "- Fly | Ace", "- Hidden Power [Ice]"].flatMap((name) =>
      ["Pikachu", "Pikachu @ Light Ball", "Pikachu\nAbility: Static", "Pikachu @ Light Ball\nAbility: Static\nEVs: 252 Spe\nTimid Nature", "Pikachu\nItem:"].flatMap((above) => [above, `${above}\n- Fake Out`]).map((above) => [name, above]),
    ),
  )("reads %j (Ditto) below %j as a Pokemon with its own moves", (name, above) => {
    for (const own of [["Transform"], ["Transform", "Protect", "Encore", "Surf"], []]) {
      const paste = `${above}\n\n${[`${name} (Ditto)`, ...own.map((move) => `- ${move}`)].join("\n")}${LAST_FOUR}`;
      for (const fields of VIEWS) {
        const team = parseShowdownPaste(redactPasteFields(paste, fields)).pokemon;
        expect(team.map((mon) => mon.species)).toEqual(["Pikachu", "Ditto", "Mew", "Abra", "Gengar", "Raichu"]);
        expect(team.slice(0, 2).map((mon) => mon.moves)).toEqual([above.endsWith("- Fake Out") ? ["Fake Out"] : [], own]);
      }
    }
  });

  it.each(["Protect", "protect", "U-turn", "u-TURN", "V-create", "Double-Edge", "Fake  Out", "Will-O-Wisp", "King's Shield", "King\u2019s Shield", "Forest's Curse", "Baby-Doll Eyes"])(
    "keeps - %s (Miraidon) above another move with the set above, also below a blank line",
    (move) => {
      for (const gap of ["\n", "\n\n"]) {
        for (const fields of VIEWS) {
          const team = parseShowdownPaste(redactPasteFields(`Pikachu\n- Fake Out${gap}- ${move} (Miraidon)\n- Thunderbolt`, fields)).pokemon;
          expect(team.map((mon) => mon.moves)).toEqual([["Fake Out", `${move} (Miraidon)`, "Thunderbolt"]]);
        }
      }
    },
  );

  it("keeps a move with two notes in the set when no blank line stands above it", () => {
    for (const move of ["Protect / Detect", "Protect [fast]", "Protect (fast)", "Hidden Power [Ice]"]) {
      for (const fields of VIEWS) {
        const team = parseShowdownPaste(redactPasteFields(`Pikachu\n- Fake Out\n- ${move} (Miraidon)\n- Thunderbolt`, fields)).pokemon;
        expect(team.map((mon) => mon.moves)).toEqual([["Fake Out", `${move} (Miraidon)`, "Thunderbolt"]]);
      }
    }
  });

  it("reads a Z-move with a species in brackets below a blank line as a nickname, because no set holds one", () => {
    const { pokemon } = parseShowdownPaste("Pikachu\n- Fake Out\n\n- 10,000,000 Volt Thunderbolt (Ditto)\n- Transform");
    expect(pokemon.map((mon) => [mon.species, mon.moves])).toEqual([["Pikachu", ["Fake Out"]], ["Ditto", ["Transform"]]]);
  });

  // Review 14: a nickname that looks like a field starts a Pokemon, also with nothing but moves below it.
  it.each(
    ["252 HP Atk", "- HP Atk", "HP Atk", "Item: Berry", "Item: Leftovers", "EVs: 252 HP / 4 Atk", "- 252 HP / 4 Atk", "Ability: As One", "- Ace"].flatMap((name) =>
      [...ABOVE, "Pikachu\nEVs:", "Pikachu\nItem:"].flatMap((above) => [above, `${above}\n- Fake Out`]).map((above) => [name, above]),
    ),
  )("reads %j (Ditto) below %j as a Pokemon with only moves below it", (name, above) => {
    for (const own of [["Transform"], ["Transform", "Protect", "Encore", "Surf"], []]) {
      const paste = `${above}\n\n${[`${name} (Ditto)`, ...own.map((move) => `- ${move}`)].join("\n")}${LAST_FOUR}`;
      for (const fields of VIEWS) {
        const team = parseShowdownPaste(redactPasteFields(paste, fields)).pokemon;
        expect(team.map((mon) => mon.species)).toEqual(["Pikachu", "Ditto", "Mew", "Abra", "Gengar", "Raichu"]);
        expect(team.slice(0, 2).map((mon) => mon.moves)).toEqual([above.endsWith("- Fake Out") ? ["Fake Out"] : [], own]);
      }
    }
  });

  it("writes a gender the parser can read when it drops a nickname", () => {
    expect(redactPasteFields("- Metronome (Raichu)(F)\n- Protect", ["item"])).toBe("Raichu (F)\n- Protect");
  });

  it("hides a nature below a long line that ends in an open Nature:", () => {
    const paste = `Pikachu\nNature: ${"a ".repeat(200)}Nature:\n\nTimid (Raichu)\n- Protect`;
    expect(redactPasteFields(paste, ["nature"])).toBe("Pikachu\n\nRaichu\n- Protect");
  });

  it("keeps a move with a species in its note a move, whatever is hidden", () => {
    const paste = "Pikachu\n- Fake Out\n\n- Protect (Miraidon)\n- Thunderbolt";
    for (const fields of [[], ["item"], [...ALL]] as PrivateField[][]) {
      expect(parseShowdownPaste(redactPasteFields(paste, fields)).pokemon.map((mon) => mon.moves)).toEqual([["Fake Out", "Protect (Miraidon)", "Thunderbolt"]]);
    }
  });

  it("keeps a complete ability above a nickname that would make an item with it", () => {
    const paste = "Arcanine\nAbility: Flash Fire\n\nStone (Golem) @ Life Orb\n- Hidden Power [Fire]\n\nStone (Raichu)\n- Protect";
    expect(redactPasteFields(paste, ["item"])).toBe("Arcanine\nAbility: Flash Fire\n\nGolem\n- Hidden Power [Fire]\n\nRaichu\n- Protect");
    expect(redactPasteFields("Pikachu\nAbility: Flash Fire Light\n\nBall (Golem)\n- Protect", ["item"])).toBe("Pikachu\nAbility: Flash Fire\n\nGolem\n- Protect");
  });

  it("keeps an @ in the team title", () => {
    expect(redactPasteFields(`=== Team @ Worlds ===\n\n${GARCHOMP_BLOCK}`, ["item"])).toContain("=== Team @ Worlds ===\n\nGarchomp\n");
  });
});

/** Regression (critic pass 4): pages redacted and parsed reports from before the paste limit in full. */
describe("publicPaste", () => {
  const LONG = `Pikachu @ Light Ball\n- Protect\n${"- Fake Out\n".repeat(2_000)}`;

  it("is the redacted paste within the limit", () => {
    const paste = "Pikachu @ Light Ball\n- Protect".padEnd(16_000, "\n");
    expect(publicPaste({ paste })).toBe(paste);
    expect(publicPaste({ paste, privateFields: ["item"] })).toBe(redactPasteFields(paste, ["item"]));
  });

  it("is the Pokemon that end within the limit of a longer paste", () => {
    expect(publicPaste({ paste: LONG })).toBe("");
    expect(publicPaste({ paste: `Raichu\n- Fake Out\n\n${LONG}` })).toBe("Raichu\n- Fake Out\n");
  });

  it("is empty for a longer paste with hidden fields, and for a paste that is not text", () => {
    expect(publicPaste({ paste: LONG, privateFields: ["item"] })).toBe("");
    expect(publicPaste({ paste: LONG, privateFields: "item" })).toBe("");
    expect(publicPaste({ paste: 5 })).toBe("");
    expect(publicPaste({})).toBe("");
  });
});
