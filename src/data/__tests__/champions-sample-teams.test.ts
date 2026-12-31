import { describe, expect, it } from "vitest";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { CHAMPIONS_SAMPLE_TEAMS } from "@/data/champions-sample-teams";
import { RETIRED_SAMPLE_PASTES } from "@/data/retired-sample-pastes";
import { isSamplePaste } from "@/lib/parser/sample-paste";
import { CHAMPIONS_TOTAL_SP } from "@/lib/analysis/stat-calculator";
import { validateChampionsTeam } from "@/lib/validation/champions-legality";

const [SAMPLE_PASTE] = RETIRED_SAMPLE_PASTES;

const SAMPLES = [...RETIRED_SAMPLE_PASTES.map((paste, i) => [`retired sample ${i + 1}`, paste]), ...CHAMPIONS_SAMPLE_TEAMS.map((team) => [team.name, team.paste])];

const parsed = (paste: string) => JSON.stringify(parseShowdownPaste(paste).pokemon);

describe("isSamplePaste", () => {
  it.each(SAMPLES)("knows %s, also with other line endings and spaces", (_name, paste) => {
    expect(isSamplePaste(paste)).toBe(true);
    expect(isSamplePaste(paste.replace(/\n/g, "\r\n"))).toBe(true);
    expect(isSamplePaste(paste.replace(/\n/g, "\r"))).toBe(true);
    expect(isSamplePaste(paste.replace(/\n/g, "  \n"))).toBe(true);
    expect(isSamplePaste(`\n\n${paste.replace(/\n\n/g, "\n \n\n")}\n\n`)).toBe(true);
  });

  it.each(SAMPLES)("lets an edited copy of %s through", (_name, paste) => {
    expect(isSamplePaste(paste.replace("- Protect", "- Detect"))).toBe(false);
    expect(isSamplePaste(paste.split("\n\n").slice(0, 5).join("\n\n"))).toBe(false);
  });

  // Regression (critic pass 3): the server compared only the first two lines.
  it("lets a real team led by Mega Kangaskhan through", () => {
    expect(isSamplePaste(`Kangaskhan-Mega @ Kangaskhanite
Ability: Parental Bond
Level: 50
EVs: 252 HP / 252 Atk / 4 SpD
Adamant Nature
- Fake Out
- Double-Edge
- Sucker Punch
- Protect`)).toBe(false);
  });
  it("does not take an empty paste for a sample", () => expect(isSamplePaste("")).toBe(false));
  // Regression (critic pass 3, review 1): the parser breaks lines at these too.
  it.each(SAMPLES)("knows %s with every line separator the parser reads", (_name, paste) => {
    for (const separator of ["\u2028", "\u2029", "\u0085", "\v", "\f"]) {
      const copy = paste.replaceAll("\n", separator);
      expect(parseShowdownPaste(copy).pokemon).toEqual(parseShowdownPaste(paste).pokemon);
      expect([JSON.stringify(separator), isSamplePaste(copy)]).toEqual([JSON.stringify(separator), true]);
      expect(isSamplePaste(copy.replace("- Protect", "- Detect"))).toBe(false);
    }
    expect(isSamplePaste(paste.replaceAll(" ", "\u00a0").replaceAll("\n", "\u200b\n"))).toBe(true);
  });

  // The rule itself (critic pass 3, reviews 2 to 4): the same parse is a sample, any other
  // parse is not. A missing blank line joins two Pokemon, and "2 52 HP" is 0 HP.
  it.each(SAMPLES)("takes a changed copy of %s for the sample exactly when it parses to the same team", (_name, paste) => {
    const original = parsed(paste);
    const wrong: string[] = [];
    const seen = { sample: 0, edited: 0 };
    const tryCopy = (copy: string, i: number) => {
      const same = parsed(copy) === original;
      seen[same ? "sample" : "edited"]++;
      if (isSamplePaste(copy) !== same) wrong.push(JSON.stringify(copy.slice(Math.max(0, i - 12), i + 12)));
    };
    for (let i = 0; i <= paste.length; i++) {
      const before = paste.slice(0, i), after = paste.slice(i);
      for (const extra of [" ", "\u200b", "\n", ":", "/", "@"]) tryCopy(before + extra + after, i);
      tryCopy(before + after.slice(1), i);
    }
    expect(wrong).toEqual([]);
    expect(seen.sample).toBeGreaterThan(100);
    expect(seen.edited).toBeGreaterThan(100);
  }, 30_000);

  it.each(SAMPLES)("counts a dropped blank line, another order or a seventh Pokemon in %s as an edit", (_name, paste) => {
    const sets = paste.trim().split("\n\n");
    for (let i = 1; i < sets.length; i++) {
      expect(isSamplePaste([sets.slice(0, i).join("\n\n"), sets.slice(i).join("\n\n")].join("\n"))).toBe(false);
    }
    expect(isSamplePaste([...sets.slice(0, 4), sets[5], sets[4]].join("\n\n"))).toBe(false);
    // The parser keeps six Pokemon, so the parsed team alone would not show the seventh.
    expect(isSamplePaste(`${paste}\n\nPikachu @ Light Ball\n- Protect`)).toBe(false);
  });

  // Regression (critic pass 4): the check counted a block that the parser drops.
  it.each(SAMPLES)("knows %s with a block that the parser drops, and still sees a real seventh Pokemon", (_name, paste) => {
    const sets = paste.trim().split("\n\n");
    for (const dropped of ["Unknown", "Unknown @ Leftovers\n- Protect", "Ace (Unknown)"]) {
      for (const copy of [`${paste}\n\n${dropped}`, `${dropped}\n\n${paste}`, [...sets.slice(0, 3), dropped, ...sets.slice(3)].join("\n\n")]) {
        expect(parsed(copy)).toBe(parsed(paste));
        expect([copy.slice(0, 20), isSamplePaste(copy)]).toEqual([copy.slice(0, 20), true]);
      }
      expect(isSamplePaste(`${paste}\n\n${dropped}\n\nPikachu`)).toBe(false);
      expect(isSamplePaste(`Pikachu\n\n${dropped}\n\n${paste}`)).toBe(false);
    }
  });

  it("counts a gender, a shiny, a nickname or SP instead of EVs as an edit", () => {
    const header = SAMPLE_PASTE.split("\n")[0], [species, item] = header.split(" @ ");
    for (const [from, to] of [[header, `${species} (F) @ ${item}`], [header, `Ace (${species}) @ ${item}`], ["Level: 50", "Shiny: Yes"], ["EVs:", "SP:"]]) {
      expect([to, isSamplePaste(SAMPLE_PASTE.replace(from, to))]).toEqual([to, false]);
    }
  });

  it("counts a title, another level or a line that the parser does not read as the same sample", () => {
    for (const copy of [`=== My team ===\n\n${SAMPLE_PASTE}`, SAMPLE_PASTE.replaceAll("Level: 50", "Level: 100"), SAMPLE_PASTE.replace("Level: 50", "Level: 50\nmy notes")]) {
      expect([isSamplePaste(copy), parsed(copy) === parsed(SAMPLE_PASTE)]).toEqual([true, true]);
    }
  });

  it("stays linear on a long paste that starts like a sample", () => {
    const ms = (size: number) => {
      const start = performance.now();
      for (const part of [" ", "\n", "x( ", "- Protect\n"]) isSamplePaste(SAMPLE_PASTE + part.repeat(size / part.length));
      return performance.now() - start;
    };
    ms(64_000);
    expect(ms(512_000)).toBeLessThan(5000);
  }, 30_000);

  it.each([
    ["252 HP", "2 52 HP"], ["252 HP", "25 2 HP"], ["Jolly Nature", "Jo lly Nature"], ["Jolly Nature", "Jolly Na ture"],
    ["0 Spe\n", "0 S pe\n"], ["- Fake Out", "- FakeOut"], ["- Fake Out", "- Fake  Out"], ["- Protect", "- Pro tect"], ["Intimidate", "Intimi date"],
  ])("a space changed inside a value is an edit: %j to %j", (from, to) => {
    expect(SAMPLE_PASTE).toContain(from);
    const copy = SAMPLE_PASTE.replace(from, to);
    expect(parseShowdownPaste(copy).pokemon).not.toEqual(parseShowdownPaste(SAMPLE_PASTE).pokemon);
    expect(isSamplePaste(copy)).toBe(false);
  });

  it.each([
    ["Ability: ", "Ability:  "], ["Ability: ", "Ability:"], ["EVs: 252 HP / ", "EVs:252  HP/ "], ["Level: 50", "Level:  50"],
    ["Jolly Nature", "Jolly  Nature"], ["- Fake Out", "-   Fake Out"], [" @ ", "  @  "], ["\n\n", "\n\n\n"],
    ["252 HP", "252HP"], ["252 HP", "252  HP"], ["Jolly Nature", "JollyNature"],
  ])("a space that the parser ignores is not an edit: %j to %j", (from, to) => {
    expect(SAMPLE_PASTE).toContain(from);
    const copy = SAMPLE_PASTE.replaceAll(from, to);
    expect(parseShowdownPaste(copy).pokemon).toEqual(parseShowdownPaste(SAMPLE_PASTE).pokemon);
    expect(isSamplePaste(copy)).toBe(true);
  });
});

describe("sample teams shown on the site", () => {
  // Regression: the samples were Primal Groudon and Primal Kyogre teams, banned in every Champions regulation.
  it.each(CHAMPIONS_SAMPLE_TEAMS.map((team) => [team.name, team] as const))("%s is legal in the current regulation, with full SP spreads", (_name, team) => {
    const { pokemon, warnings } = parseShowdownPaste(team.paste);
    expect(warnings).toEqual([]);
    const { legal, issues } = validateChampionsTeam(pokemon);
    expect(issues.filter((issue) => issue.severity !== "info")).toEqual([]);
    expect(legal).toBe(true);
    expect(pokemon.map((mon) => mon.species.toLowerCase())).toEqual(team.pokemon);
    for (const mon of pokemon) expect(Object.values(mon.evs).reduce((sum, sp) => sum + sp, 0), mon.species).toBe(CHAMPIONS_TOTAL_SP);
  });
});
