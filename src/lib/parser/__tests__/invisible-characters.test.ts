import { describe, expect, it } from "vitest";
import { withoutInvisible } from "@/lib/parser/invisible-characters";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { redactPasteFields } from "@/lib/sharing/redact-paste";

/** Every character the Unicode tables call a format character or ignorable, and control characters that break no line. */
const INVISIBLE = Array.from({ length: 0x110000 }, (_, code) => code)
  .filter((code) => (code < 0xd800 || code > 0xdfff) && !/[\t\n\v\f\r\u0085]/.test(String.fromCodePoint(code)))
  .map((code) => String.fromCodePoint(code))
  .filter((char) => /[\p{Cf}\p{Cc}\p{Default_Ignorable_Code_Point}\u2800]/u.test(char));
/** `|` is where the character goes. */
const put = (text: string, char: string) => text.replaceAll("|", char);

describe("invisible characters", () => {
  it("covers the whole class", () => {
    expect(INVISIBLE.length).toBeGreaterThan(4000);
    for (const char of ["\u200b", "\u200c", "\u200d", "\u2060", "\ufeff", "\u00ad", "\u034f", "\u3164", "\0"]) expect(INVISIBLE).toContain(char);
  });

  it.each([
    ["nature", "Pikachu\nTimid|Nature (fast)\n- Protect", "Pikachu\n- Protect"],
    ["nature", "Pikachu\nTi|mid|Na|ture|# fast\n- Protect", "Pikachu\n- Protect"],
    ["nature", "Pikachu\nfast|Timid|(fast)\n- Protect", "Pikachu\n- Protect"],
    ["nature", "Pikachu\nRe|laxed|Nature|(fast)\n- Protect", "Pikachu\n- Protect"],
    ["evs", "Pikachu\nE|Vs|:|25|2|Spe\n- Protect", "Pikachu\n- Protect"],
    ["evs", "Pikachu\nfast|252|Spe|fast\n- Protect", "Pikachu\n- Protect"],
    ["evs", "Pikachu\nS|P: 3|2|Spe\n- Protect", "Pikachu\n- Protect"],
    ["evs", "Pikachu\nStat|Points: 20\n- Protect", "Pikachu\n- Protect"],
    ["ivs", "Pikachu\nI|Vs|: 0|Atk\n- Protect", "Pikachu\n- Protect"],
    ["item", "Pikachu|@|Light|Ball|(fast)\n- Protect", "Pikachu\n- Protect"],
    ["item", "Ace|(Pikachu)|@|Light Ball|(Raichu)\n- Protect", "Ace (Pikachu)\n- Protect"],
    ["item", "Pikachu\n|@|Light|Ball\n- Protect", "Pikachu\n- Protect"],
  ] as const)("hides the %s in %j for every one of them", (field, paste, expected) => {
    expect(INVISIBLE.filter((char) => redactPasteFields(put(paste, char), [field]) !== expected)).toEqual([]);
  });

  it("reads a set with them between and inside its words as the clean set", () => {
    const set = "Ace|(Pika|chu)|@ Light| Ball\nAbility: Sta|tic\nEVs:| 25|2| SpA |/ 4|HP\nTimid|Nature\n- Icicle C|rash\n- Thr|ash\n- Pro|tect";
    const clean = parseShowdownPaste("Ace (Pikachu) @ Light Ball\nAbility: Static\nEVs: 252 SpA / 4 HP\nTimid Nature\n- Icicle Crash\n- Thrash\n- Protect");
    for (const char of ["\u200b", "\u00ad", "\u2060"]) expect(parseShowdownPaste(put(set, char))).toEqual(clean);
  });

  it("does not split a real name", () => {
    for (const name of ["Snorlax", "Porygon2", "Burmy-Trash", "- Brave Bird", "Relaxed Nature", "Ability: Defiant"]) {
      for (let i = 1; i < name.length; i++) if (name[i] !== " " && name[i - 1] !== " ") expect(withoutInvisible(`${name.slice(0, i)}\u00ad${name.slice(i)}`)).toBe(name);
    }
  });

  it("keeps an emoji in a nickname whole", () => {
    for (const nickname of ["❤️", "👩‍👧"]) expect(withoutInvisible(`${nickname} (Pikachu)`)).toBe(`${nickname} (Pikachu)`);
  });

  it("stays fast on a paste full of them", () => {
    const started = performance.now();
    withoutInvisible("T\u200bi\u200b".repeat(50_000));
    expect(performance.now() - started).toBeLessThan(3000);
  });
});
