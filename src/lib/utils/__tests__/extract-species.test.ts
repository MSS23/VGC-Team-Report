import { describe, it, expect } from "vitest";
import { extractSpecies, isDifferentTeam } from "@/lib/utils/extract-species";

describe("extractSpecies", () => {
  it("extracts species from simple paste", () => {
    const paste = "Garchomp @ Life Orb\nAbility: Rough Skin\n- Earthquake";
    expect(extractSpecies(paste)).toEqual(["Garchomp"]);
  });

  it("extracts species from nicknamed Pokemon", () => {
    const paste = "Big Boy (Garchomp) @ Life Orb\nAbility: Rough Skin\n- Earthquake";
    expect(extractSpecies(paste)).toEqual(["Garchomp"]);
  });

  it("strips gender markers", () => {
    const paste = "Garchomp (F) @ Life Orb\nAbility: Rough Skin\n- Earthquake";
    expect(extractSpecies(paste)).toEqual(["Garchomp"]);
  });

  it("extracts multiple species", () => {
    const paste = [
      "Garchomp @ Life Orb\nAbility: Rough Skin\n- Earthquake",
      "Flutter Mane @ Choice Specs\nAbility: Protosynthesis\n- Moonblast",
    ].join("\n\n");
    expect(extractSpecies(paste)).toEqual(["Garchomp", "Flutter Mane"]);
  });

  it("truncates to 6 Pokemon", () => {
    const blocks = Array.from({ length: 8 }, (_, i) =>
      `Mon${i + 1} @ Leftovers\nAbility: Test\n- Tackle`
    ).join("\n\n");
    expect(extractSpecies(blocks)).toHaveLength(6);
  });

  it("skips '=== Team ===' backup-format headers and keeps the 6th Pokemon", () => {
    const blocks = Array.from({ length: 6 }, (_, i) =>
      `Mon${i + 1} @ Leftovers\nAbility: Test\n- Tackle`
    );
    const paste = `=== [gen9vgc2026] My Team ===\n\n${blocks.join("\n\n")}`;
    const species = extractSpecies(paste);
    expect(species).toHaveLength(6);
    expect(species[0]).toBe("Mon1");
    expect(species[5]).toBe("Mon6");
  });

  it("handles empty paste", () => {
    expect(extractSpecies("")).toEqual([]);
  });

  it("handles species without item", () => {
    const paste = "Garchomp\nAbility: Rough Skin\n- Earthquake";
    expect(extractSpecies(paste)).toEqual(["Garchomp"]);
  });
});

describe("isDifferentTeam", () => {
  const garchomp = "Garchomp @ Life Orb\nAbility: Rough Skin\n- Earthquake";
  const pikachu = "Pikachu @ Light Ball\nAbility: Static\n- Thunderbolt";

  it("no shared species → different team", () => {
    expect(isDifferentTeam(["Garchomp", "Flutter Mane"], pikachu)).toBe(true);
  });

  it("any shared species → same team (iterating on it)", () => {
    expect(isDifferentTeam(["Garchomp", "Flutter Mane"], `${garchomp}\n\n${pikachu}`)).toBe(false);
  });

  it("with a part that must stay, one common Pokemon is not enough", () => {
    const team = ["Garchomp", "Flutter Mane", "Incineroar", "Rillaboom", "Urshifu", "Amoonguss"];
    const paste = (...species: string[]) => species.join("\n- Protect\n\n");
    const others = ["Pikachu", "Raichu", "Ditto", "Mew", "Eevee"];
    expect(isDifferentTeam(team, paste("Garchomp", ...others), 0.5)).toBe(true);
    expect(isDifferentTeam(team, paste(...team.slice(0, 3), ...others.slice(0, 3)), 0.5)).toBe(false);
    expect(isDifferentTeam(team, paste("Garchomp"), 0.5)).toBe(false); // five removed
    expect(isDifferentTeam(["Garchomp"], paste(...team), 0.5)).toBe(false); // five added
  });

  it("empty previous team or unparseable paste → not different", () => {
    expect(isDifferentTeam([], pikachu)).toBe(false);
    expect(isDifferentTeam(["Garchomp"], "")).toBe(false);
  });
});

describe("regression: an attached '=== header ===' line ate the first Pokemon", () => {
  // extractSpecies skipped the whole *block* whose first line began with
  // "===", so a header exported with no blank line after it took the first
  // team member down with it: ['Rillaboom'] for a team led by Incineroar.
  // Headers are now stripped before the paste is split, exactly as
  // showdown-parser.ts does it.
  const incineroar = "Incineroar @ Safety Goggles\nAbility: Intimidate\n- Fake Out";
  const rillaboom = "Rillaboom @ Assault Vest\nAbility: Grassy Surge\n- Grassy Glide";

  it("keeps the first Pokemon when the header is attached to it (no blank line)", () => {
    const paste = `=== [gen9vgc2026] Folder/Name ===\n${incineroar}\n\n${rillaboom}`;
    expect(extractSpecies(paste)).toEqual(["Incineroar", "Rillaboom"]);
  });

  it("still keeps both when a blank line follows the header", () => {
    const paste = `=== [gen9vgc2026] Folder/Name ===\n\n${incineroar}\n\n${rillaboom}`;
    expect(extractSpecies(paste)).toEqual(["Incineroar", "Rillaboom"]);
  });

  it("handles a CRLF export with an attached header", () => {
    // Windows line endings would otherwise leave a \r on the header line, so
    // the `=== … ===$` strip would miss it and the first mon would vanish.
    const paste = `=== [gen9vgc2026] Folder/Name ===\n${incineroar}\n\n${rillaboom}`.replace(
      /\n/g,
      "\r\n",
    );
    expect(extractSpecies(paste)).toEqual(["Incineroar", "Rillaboom"]);
  });

  it("handles a header with no [format] tag and trailing whitespace", () => {
    const paste = `=== My Team ===   \n${incineroar}\n\n${rillaboom}`;
    expect(extractSpecies(paste)).toEqual(["Incineroar", "Rillaboom"]);
  });

  it("handles several teams in one backup file without losing a leader", () => {
    const paste = [
      "=== [gen9vgc2026] Team A ===",
      incineroar,
      "",
      rillaboom,
      "",
      "=== [gen9vgc2026] Team B ===",
      "Garchomp @ Life Orb\nAbility: Rough Skin\n- Earthquake",
    ].join("\n");
    expect(extractSpecies(paste)).toEqual(["Incineroar", "Rillaboom", "Garchomp"]);
  });

  it("isDifferentTeam no longer calls an edit of the same team a new team", () => {
    // The draft-loss path: prev species came from a header-less paste, the new
    // paste is the same team re-exported with an attached header.
    const paste = `=== [gen9vgc2026] Folder/Name ===\n${incineroar}\n\n${rillaboom}`;
    expect(isDifferentTeam(["Incineroar"], paste)).toBe(false);
  });
});

/** Regression (critic pass 4): reports saved before the 16,000 character limit were read in full. */
describe("extractSpecies: a paste over the limit", () => {
  const long = (length: number) => "Pikachu\n- Protect\n".padEnd(length - 1, "x") + "\n";

  it("lists every Pokemon of a paste at the limit", () => {
    const end = "\nRaichu";
    expect(extractSpecies(long(16_000 - end.length) + end)).toEqual(["Pikachu", "Raichu"]);
  });

  it("lists only the Pokemon that end within the limit", () => {
    expect(extractSpecies(`${long(9_000)}\nRaichu\n- Protect\n\nPichu\n${"- Protect\n".repeat(1_000)}\nGarchomp`)).toEqual(["Pikachu", "Raichu"]);
  });

  // Regression (critic pass 4, review 2): the cut made a Pokemon of the first half of a nickname, `Light Ball`.
  it.each([
    "Light Ball\u2028(Raichu) @ Light Ball\n- Fake Out",
    "Light\nBall (Raichu)\n- Fake Out",
    "Mr.\nMime\n\n=== Team ===\nLight\n\nBall (Raichu) @ Light Ball",
  ])("never lists a name that is not in the whole paste, wherever the cut is: %j", (end) => {
    const paste = `Pikachu\n- Protect\n\n${end}`;
    const all = extractSpecies(paste);
    for (let cut = 1; cut < paste.length; cut++) {
      const listed = extractSpecies("\n".repeat(16_000 - cut) + paste);
      expect(listed.filter((name) => !all.includes(name))).toEqual([]);
    }
  });

  it("tells a different team by its whole paste, so a paste to shorten does not take over the open draft", () => {
    const tooLong = `Raichu\n${"- Fake Out\n".repeat(2_000)}`;
    expect(isDifferentTeam(["Pikachu"], tooLong)).toBe(true);
    expect(isDifferentTeam(["Raichu"], tooLong)).toBe(false);
  });

  it.each(["\n", "\r\n", "\r", "\u2028", "\u0085"])("does not list a name that the limit cuts in half (line break %j)", (br) => {
    const start = `Pichu\n\nPikachu${br}- Protect${br}`;
    const paste = `${start.padEnd(15_996 - 2 * br.length, "x")}${br}${br}Raichu${br}- Protect`;
    expect(paste.slice(0, 16_000)).toMatch(/Raic$/);
    expect(extractSpecies(paste)).toEqual(["Pichu"]);
  });

  it("lists nothing for one endless line", () => expect(extractSpecies("x".repeat(20_000))).toEqual([]));
});
