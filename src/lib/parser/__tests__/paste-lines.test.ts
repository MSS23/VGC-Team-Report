import { Dex } from "@pkmn/dex";
import { describe, expect, it } from "vitest";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { redactPasteFields } from "@/lib/sharing/redact-paste";

const id = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

describe("complete abilities (review 8)", () => {
  // An ability missing in KNOWN_VALUE loses its last word when items are hidden.
  it("keeps every ability in the dex above a nickname that would complete an item", () => {
    const items = Object.values(Dex.data.Items).flatMap((item) => (item.name ? [id(item.name)] : []));
    const abilities = Object.values(Dex.data.Abilities).flatMap((ability) => (ability.name ? [ability.name] : []));
    expect(abilities.length).toBeGreaterThan(300);
    const cut: string[] = [];
    for (const ability of abilities) {
      const words = ability.split(" ");
      for (let at = 0; at < words.length; at++) {
        const half = id(words.slice(at).join(""));
        const item = items.find((name) => name.startsWith(half) && name !== half);
        if (!item) continue;
        const redacted = redactPasteFields(`Arcanine\nAbility: ${ability}\n\n${item.slice(half.length)} (Golem)\n- Protect`, ["item"]);
        if (!redacted.startsWith(`Arcanine\nAbility: ${ability}\n`)) cut.push(ability);
      }
    }
    expect(cut).toEqual([]);
  });
});

describe("time on hostile pastes (review 8)", () => {
  const fill = (piece: string, size: number) => piece.repeat(Math.ceil(size / piece.length));
  const SHAPES: Record<string, (size: number) => string> = {
    "a move with many words": (n) => "Pikachu\n- Protect " + fill("a ", n),
    "a header with many words": (n) => "Pikachu " + fill("a ", n),
    "a long gap": (n) => "Pikachu\n- Protect" + fill(" ", n) + "x",
    "many @": (n) => "a" + fill("@a", n) + " (Raichu)",
    "many brackets": (n) => "Ace 252 " + fill("(Raichu) ", n) + "x",
    "many marks": (n) => "Pikachu\n- " + fill("_ ", n) + "x",
    "many pieces in one row": (n) => "Pikachu" + fill("\va", n),
    "many lines below an item": (n) => "Pikachu @ x" + fill("\na", n),
    "many loose blocks": (n) => "Pikachu" + fill("\n\n252", n),
    "many @ without an item": (n) => "Pikachu\nAbility: Static " + fill("@", n),
    "many @ and marks below a nickname": (n) => "Pikachu\n\n252 HP Atk (Ditto)\nAbility: Static " + fill("@. ", n),
    "many nicknames with a field": (n) => "Pikachu" + fill("\n\n252 HP Atk (Ditto)\nTimid", n),
    "many open items": (n) => "Pikachu\n" + fill("@\n\nLight Ball (Pikachu)\n\n", n),
  };
  const time = (paste: string) => {
    const start = performance.now();
    redactPasteFields(paste, ["nature"]);
    redactPasteFields(paste, ["evs", "ivs", "nature", "item"]);
    parseShowdownPaste(paste);
    return performance.now() - start;
  };
  // Four times the text takes four times as long when linear and 16 times when
  // quadratic. The floor keeps a busy machine from failing a fast run, and only a
  // slow run is timed again.
  it.each(Object.keys(SHAPES))("grows with the size of the paste, not its square: %s", (name) => {
    const [small, large] = [SHAPES[name](4_000), SHAPES[name](16_000)];
    const limit = Math.max(10 * Math.min(...[1, 2, 3].map(() => time(small))), 150);
    let took = time(large);
    if (took >= limit) took = Math.min(took, time(large));
    expect(took).toBeLessThan(limit);
  }, 30_000);
});
