import { describe, it, expect } from "vitest";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { extractSpecies } from "@/lib/utils/extract-species";
import {
  applyPrivateFieldRedaction,
  normalizePrivateFields,
  redactPasteFields,
} from "@/lib/sharing/redact-paste";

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
  it.each(["252 HP", ":)", "/ 4", "7", "EVs: lol", "SP: 1 HP", "Level: 9", "Timid", "Mr - X", "- Ace"])(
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

  it("does not join separate Pokemon or drop public lines", () => {
    const paste = "Pikachu\nEVs:\n\nRaichu @ Light Ball\nEVs: 252 Spe\n\n3 Stooges (Dugtrio)\nAbility: Arena Trap\n- Protect\u2028\u2028Garchomp @ Life Orb\n- Protect";
    expect(extractSpecies(paste)).toEqual(["Pikachu", "Raichu", "Dugtrio", "Garchomp"]);
    expect(redactPasteFields(paste, ["evs"])).toBe(
      "Pikachu\n\nRaichu @ Light Ball\n\n3 Stooges (Dugtrio)\nAbility: Arena Trap\n- Protect\n\nGarchomp @ Life Orb\n- Protect",
    );
  });

  it("keeps an @ in the team title", () => {
    expect(redactPasteFields(`=== Team @ Worlds ===\n\n${GARCHOMP_BLOCK}`, ["item"])).toContain("=== Team @ Worlds ===\n\nGarchomp\n");
  });
});
