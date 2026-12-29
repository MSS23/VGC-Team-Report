import { describe, expect, it } from "vitest";
import { applyPrivateFieldRedaction } from "../redact-paste";
import { hashQuickToken, newQuickToken, ownsQuickShare, quickOwnerToken, validateQuickPaste } from "../quick-share";
describe("guest share ownership and input", () => {
  it("uses an unguessable creator cookie rather than the public URL to claim", () => {
    const token = newQuickToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(ownsQuickShare(token, hashQuickToken(token))).toBe(true);
    expect(ownsQuickShare(newQuickToken(), hashQuickToken(token))).toBe(false);
    expect(ownsQuickShare(null, hashQuickToken(token))).toBe(false);
    expect(ownsQuickShare(token, "bad")).toBe(false);
  });
  it("ignores malformed owner cookies", () => {
    expect(quickOwnerToken(new Request("https://example.test", { headers: { cookie: "vgc-quick-owner=abc" } }))).toBeNull();
  });
  it("rejects oversized, unknown, or moveless teams", () => {
    for (const paste of ["", "a".repeat(16001), "DefinitelyNotAPokemon\n- Protect", "Incineroar"]) expect(() => validateQuickPaste(paste)).toThrow();
    expect(validateQuickPaste("Incineroar\n- Protect")).toBe("Incineroar\n- Protect");
    expect(() => validateQuickPaste(Array(7).fill("Incineroar\n- Protect").join("\n\n"))).toThrow();
  });
});

it.each(["Timid Nature (fast)", "Timid Nature # fast", "Timid\u2028Nature\u2028(fast)", "Timid\u200bNature (fast)", "Timid\u2060Nature (fast)", "Timid\ufeffNature (fast)", "Timid\u200bNature # fast", "TimidNature (fast)"])("stores no hidden nature on a guest link: %j", (nature) => {
  const { data } = applyPrivateFieldRedaction({ paste: `Pikachu\n${nature}\n- Protect`, privateFields: ["nature"] });
  expect(validateQuickPaste(data.paste)).toBe("Pikachu\n- Protect");
});

it.each([
  ["Pikachu @\nLi\u200bght Ball (Pikachu)", "Pikachu"],
  ["Pikachu @\nLight Ball (Pikachu)", "Pikachu"],
  ["Pikachu (M)@Light Ball (Pikachu)", "Pikachu (M)"],
  ["Pikachu\nItem:\n- Light Ball", "Pikachu"],
  ["Pikachu @\n- Light Ball", "Pikachu"],
  ["Pikachu\n- Metronome", "Pikachu\n- Metronome"],
  ["S@sh (Pikachu)", "S@sh (Pikachu)"],
])("stores no hidden item on a guest link: %j", (header, expected) => {
  const { data } = applyPrivateFieldRedaction({ paste: `${header}\n- Protect`, privateFields: ["item"] });
  expect(validateQuickPaste(data.paste)).toBe(`${expected}\n- Protect`);
});
