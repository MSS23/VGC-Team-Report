import { isItemName, startsWithItem } from "@/lib/data/item-ids";
import { isMoveName, isMoveSpelling } from "@/lib/data/move-ids";
import { getNature, NATURES } from "@/lib/data/natures";
import { isSpeciesName } from "@/lib/data/species-names";
import { withoutInvisible } from "@/lib/parser/invisible-characters";

/**
 * The line rules of a Showdown paste, in one place.
 *
 * The parser, the hidden-field redactor, the species list and the team graphic
 * all read pastes. When each had its own copy of these rules, a line one of
 * them accepted and another missed became a leak of a field the author hid.
 */

/**
 * Lines with every line ending, Unicode space and invisible character
 * normalised, trimmed. Blank lines are kept, because they separate Pokemon.
 *
 * A field that was split over several lines comes back as one line. Otherwise
 * its label is hidden and its value is left behind, where a blank line in
 * between even turns the value into the name of a Pokemon. For the same reason
 * a stray blank line inside a set is dropped (`joinSplitSets`).
 */
export function pasteLines(paste: string): string[] {
  const rows = withoutInvisible(paste)
    .replace(/\r\n?/g, "\n")
    .replace(/[\t\p{Zs}]/gu, " ")
    .split("\n");

  const lines: string[] = [];
  let last = -1; // the last line that is not blank
  let header = 0; // the last line above `last` that names a Pokemon
  for (const row of rows) {
    const parts = row.split(/[\v\f\u0085\u2028\u2029]/).map((part) => part.trim());
    const texts = parts.filter(Boolean);
    let seen = 0;
    for (const part of parts) {
      // Only the first text of a row follows a real newline. No label has more
      // than three words, so three texts are enough to look ahead.
      const rest = texts.slice(seen, seen + 3);
      const joins =
        part !== "" &&
        last >= 0 &&
        lines[last].length <= LONGEST_LINE &&
        (seen === 0 ? continuesAfterNewline(lines, last, header, rest) : continuesInRow(lines, last, rest));
      if (joins) {
        lines.length = last + 1;
        const nextStat = /[a-z]$/i.test(lines[last]) && /^\d/.test(part) && isSpreadLine(lines[last]);
        lines[last] += (nextStat ? " / " : " ") + part;
      } else {
        if (part && last >= 0) header = headerAt(lines, last, header);
        lines.push(part);
        if (part) last = lines.length - 1;
      }
      if (part) seen++;
    }
  }
  return joinSplitSets(lines);
}

/**
 * No line of a real set is longer. A longer one takes no more text from the
 * lines below it: every join reads the whole line again, so a paste of many
 * short pieces would take quadratic time.
 */
const LONGEST_LINE = 300;

/** Drop the blank lines above the rest of a set, so a blank line always starts a new Pokemon. */
function joinSplitSets(lines: string[]): string[] {
  const out: string[] = [];
  let end = 0; // just after the last line of the current block in `out`
  let header = "";
  let fields: string[] | null = null; // what the block sets below its header, null when it has no header
  let starts = true; // the next text starts a block
  lines.forEach((line, i) => {
    if (isTitleLine(line)) {
      out.push(line);
      end = out.length;
      starts = true;
      return;
    }
    if (line !== "") {
      if (!starts && end < out.length) {
        if (fields && continuesSet(header, fields, out[end - 1], lines, i)) out.length = end;
        else starts = true;
        if (!starts && isNotedHeader(line) && takesValue(out[end - 1], line)) {
          out[end - 1] += ` ${line}`;
          return;
        }
      }
      if (starts) {
        header = line.slice(0, LONGEST_LINE);
        fields = namesPokemon(line) ? [] : null;
      } else if (fields) {
        fields.push(...fieldsOf([line]));
      }
      starts = false;
    }
    out.push(line);
    if (line !== "") end = out.length;
  });
  return out;
}

/**
 * The block at `lines[i]` is the rest of the set below `header`: it starts with
 * a labelled field, spread numbers, a nature or a move, and adds only what the
 * `set` does not have yet. A block that repeats a field or a fifth move is
 * another set that lost its first line.
 *
 * A first line with a species in brackets is the nickname of the next Pokemon,
 * as in `252 HP Atk (Ditto)`. Only two are not: a note about the set above
 * itself, and a known move with nothing but moves below it, up to the next
 * Pokemon, as in `- Protect (Miraidon)` above `- Thunderbolt`.
 */
function continuesSet(header: string, set: string[], prev: string, lines: string[], i: number): boolean {
  const line = lines[i];
  if (isNicknamedHeader(line) || !(startsField(line) || isSpreadLine(line) || isSpreadValue(line))) return false;
  const own = isOwnNote(header, line);
  const noted = isNotedHeader(line) && !own;
  if (noted && !isNotedMove(line)) return false;
  let next = i + 1;
  while (next < lines.length && !isTitleLine(lines[next]) && (lines[next] === "" ? noted : !startsBlock(lines, next) || !namesPokemon(lines[next]))) next++;
  const rest = lines.slice(i + 1, next);
  if (noted && !rest.every((text) => text === "" || fieldName(text) === "move")) return false;
  // Loose spread numbers are a spread of their own, unless they end the one above.
  const first = fieldName(line) ?? (own && !takesValue(prev, line) ? "evs" : null);
  const fields = [...set, ...(first ? [first] : []), ...fieldsOf(rest)];
  const labels = fields.filter((field) => field !== "move");
  return new Set(labels).size === labels.length && fields.length - labels.length <= 4;
}

/**
 * The species in the brackets of a set line is the one that `header` names, as in
 * `Item: Light Ball (Pikachu)` below Pikachu. Showdown itself writes the ability
 * of Calyrex as `Ability: As One (Glastrier)`.
 */
const isOwnNote = (header: string, line: string) =>
  isNotedHeader(line) &&
  ((speciesId(line) === speciesId(header) && (!line.startsWith("-") || isNotedMove(line))) ||
    (speciesId(header).startsWith("calyrex") && /^Ability\b.*\((?:Glastrier|Spectrier)\)$/i.test(line)));

/** `prev` is a spread without its last number, and `line` has it. */
const takesValue = (prev: string, line: string) =>
  prev.length <= LONGEST_LINE && isSpreadLine(prev) && isSpreadValue(line) && (/[:/]$/.test(prev) || SPREAD_LABEL.test(prev) || /^[:/]/.test(line));

/** What a set line sets, in lower case. Null when the line has no field. */
const fieldName = (line: string): string | null =>
  spreadField(line) ?? (/^-(?:\s|$)/.test(line) ? "move" : SET_LABEL.exec(line)?.[0].replace(/\s*:$/, "").toLowerCase() ?? null);

const fieldsOf = (lines: string[]) => lines.map(fieldName).filter((field) => field !== null);

const SPREAD_LABEL = /^(?:EVs|IVs|SPs?|Stat(?:\s+Points)?)$/i;
const SET_LABEL = /^(?:Ability|Level|Tera Type|Shiny|Item|Happiness|Pokeball|Hidden Power|Dynamax Level|Gigantamax)\s*:/i;
const ITEM_LABEL = /^Item\s*:/i;
const STAT = "(?:HP|Atk|Def|SpA|SpD|Spe)";
/** Ends in `(Species)` and an optional gender. */
const NAME_END = /\((?![MF]\))([^()]+)\)\s*(?:\([MF]\))?$/;
/** The `(Species)` that ends the name in `line`, and what follows it: a gender or an item, which only a Pokemon has. */
function nicknamed(line: string): { index: number; species: string; suffix: string } | null {
  const end = (line.includes("@") ? NAME_END.exec(splitItem(line).name) : null) ?? NAME_END.exec(line);
  return end && { index: end.index, species: end[1], suffix: line.slice(end.index + end[1].length + 2).trim() };
}
const SPREAD_WORD = new RegExp(`/|(?<![a-z])(?:${STAT}|EVs?|IVs?|SPs?|Sp(?:Atk|Def)|Stat|Speed|Attack|Defen[cs]e|max)(?![a-z])|252`, "i");
const SEVERAL_STATS = new RegExp(`(?<![a-z])${STAT}\\b[^(]*(?<![a-z])${STAT}\\b`, "i");

/** The known move that `line` opens with, as in `- Metronome (fast)`, but not in `- Toxic Orb`. */
const moveIn = (line: string) => {
  if (!line.startsWith("-")) return undefined;
  const text = line.replace(/^\W+/, "");
  const move = openingName(text, isMoveName);
  return (openingName(text, isItemName)?.length ?? 0) > (move?.length ?? 0) ? undefined : move;
};
/** `Pikachu @` or `Item:`, whose item can be on the next line, even as `- Light Ball`. */
const OPEN_ITEM = /(?:@[^\w@]*|(?<!\w)Item\W*)$/i;
const isListedItem = (prev: string, line: string) =>
  OPEN_ITEM.test(prev) && !isMove(prev) && line.startsWith("-") && moveIn(line) === undefined && startsWithItem(line);

const isMove = (line: string) => line.startsWith("- ") && !isNicknamedHeader(line);
const isLabelledSpread = (line: string) => spreadField(line) === "evs" || spreadField(line) === "ivs";
const isSpreadLine = (line: string) => SPREAD_LABEL.test(line) || (isLabelledSpread(line) && !isNicknamedHeader(line));
/**
 * Text with a number and a word of a spread, or with a number and no words
 * outside brackets. Free text such as `fast 100` passes: it reads as a name.
 */
const hasSpreadNumbers = (text: string) =>
  /\d/.test(text) && (SPREAD_WORD.test(text) || !/[a-z]/i.test(text.replace(/\([^()]*\)|\[[^[\]]*\]|@.*/g, "")));
/** `text` begins a labelled field, a move or a nature. */
const startsField = (text: string) =>
  SET_LABEL.test(text) ||
  /^(?:EVs|IVs|SPs?|Stat\s+Points)\s*:/i.test(text) ||
  /^-(?:\s|$)/.test(text) ||
  startsWithNature(text) ||
  ONLY_NATURE.test(text);
/** `Timid Nature`, with or without a note after it, as in `Timid Nature (fast)`. */
const startsWithNature = (text: string) => getNature(/^(\S+?)\s*Nature(?!\w)/i.exec(text)?.[1]) !== undefined;

/** The first line of a block names the Pokemon, whatever it looks like. */
export const startsBlock = (lines: string[], i: number) => i === 0 || lines[i - 1] === "" || isTitleLine(lines[i - 1]);

/**
 * Inside one row, where a Unicode separator is the only break. It is read as a
 * space unless a new field or Pokemon clearly starts, because a value cut off
 * from its label is no longer hidden with it. `rest` holds the next texts of
 * the row.
 */
function continuesInRow(lines: string[], last: number, rest: string[]): boolean {
  const prev = lines[last];
  const [part, next = ""] = rest;
  if (isTitleLine(prev) || isTitleLine(part)) return false;
  const first = startsBlock(lines, last);
  // A nickname can hold a dash, as in `Mr - X (Pikachu)`.
  const named = isNicknamedHeader(part) || ((part === "-" || next.startsWith("(")) && isNicknamedHeader(`${part} ${next}`));
  if (isListedItem(prev, rest.join(" "))) return true;
  if (first && named && !hasSpreadNumbers(part) && !isNicknamedHeader(prev)) return true;
  if (startsField(rest.join(" ")) || (startsLooseNature(rest.join(" ")) && !named) || (spreadField(prev) === "nature" && !/^[(#]/.test(part))) return false;
  if (completesItem(prev, part)) return true;
  // One digit can be the end of a name, as in `Porygon 2`.
  if (hasSpreadNumbers(part) && !/^\d$/.test(part) && !isSpreadLine(prev)) return false;
  if (isMove(prev)) return first || part.startsWith("(");
  const complete = SET_LABEL.test(prev) || (isSpreadLine(prev) && !/^[\d:/]/.test(part) && /\d/.test(prev));
  return first || !complete || !(part.includes("@") || isNicknamedHeader(part));
}

/** True when `prev` ends in half an item and `line` has the rest, as in `Pikachu @ Focus` above `Sash`. */
const completesItem = (prev: string, line: string) => itemHalf(prev, line) !== undefined;
/** Where the half item starts in `prev` that `line` completes. */
function itemHalf(prev: string, line: string, from = 0): number | undefined {
  const starts = [...prev.matchAll(/[^\s:@]+/g)].slice(-3).map(({ index }) => index);
  return starts.find((at) => at >= from && !startsWithItem(prev.slice(at)) && startsWithItem(`${prev.slice(at)} ${line}`));
}

/**
 * A complete Tera Type, or a complete ability whose last words can start an item,
 * as in `Flash Fire` and `Fire Stone`. `paste-lines.test.ts` fails when one is missing.
 */
const KNOWN_VALUE = new RegExp(
  "^(?:Tera Type\\W*(?:Normal|Fire|Water|Electric|Grass|Ice|Fighting|Poison|Ground|Flying|Psychic|Bug|Rock|Ghost|Dragon|Dark|Steel|Fairy|Stellar)" +
    "|Ability\\W*(?:No Ability|Anger Shell|Battle Armor|Beast Boost|Berserk|Damp|Dragon['\u2019]?s Maw|Embody Aspect \\((?:Cornerstone|Hearthflame|Wellspring)\\)" +
    "|Flare Boost|Flash Fire|Good as Gold|Heavy Metal|Huge Power|Inner Focus|Iron Fist|Light Metal|Magma Armor|Mirror Armor|Poison Heal|Primordial Sea|Prism Armor" +
    "|Punk Rock|Pure Power|Shell Armor|Solar Power|Solid Rock|Speed Boost|Strong Jaw|Super Luck|Supersweet Syrup|Tera Shell|Toxic Boost|Unseen Fist|Victory Star" +
    "|Volt Absorb|Water Absorb|Weak Armor|Wind Power))(?![a-z])",
  "i",
);
/** Where the part of `line` ends that is known not to be an item: a species, a move with its type, a Tera Type or an ability. */
function knownEnd(line: string): number {
  const move = moveIn(line);
  if (move === undefined) return (KNOWN_VALUE.exec(line)?.[0] ?? openingName(line, isSpeciesName) ?? "").length;
  const end = /^\W*/.exec(line)![0].length + move.length;
  return end + (/^\s*\[\w+\]/.exec(line.slice(end))?.[0].length ?? 0);
}
/**
 * `lines[i]` without the half item that the next Pokemon's nickname completes,
 * as in `Ability: Static Light` above `Ball (Raichu)`. A real `Ability: Flash Fire`
 * can stand above `Stone (Golem)`, so known names stay whole.
 */
export function withoutItemHalf(lines: string[], i: number): string {
  const line = lines[i];
  let next = i + 1;
  while (lines[next] === "") next++;
  if (next >= lines.length || isTitleLine(lines[next]) || !opensLikePokemon(lines[next])) return line;
  return line.slice(0, itemHalf(line, lines[next], knownEnd(line))).trimEnd();
}

/**
 * True for a line that names a Pokemon of its own: a known species, with or
 * without a gender, note, nickname or item. Below a blank line, such a line
 * always starts the next Pokemon, even when the set above still waits for an
 * item. The one exception is an item with a note about the Pokemon it belongs
 * to, as in `Pikachu @` above `Light Ball (Pikachu)`.
 */
function opensPokemon(line: string, lines: string[], last: number, header: number): boolean {
  if (!opensLikePokemon(line) || !isWholeName(splitItem(line).name)) return false;
  if (isSureHeader(line)) return true;
  // `@ Light Ball (Pikachu)` is the item of the set above, `@Ace (Raichu)` is a nickname.
  if (line.startsWith("@") && startsWithItem(line)) return false;
  if (!line.startsWith("@") && (line.includes("@") || !(startsWithItem(line) || completesItem(lines[last], line)))) return true;
  return speciesId(line) !== speciesId(lines[headerAt(lines, last, header)].slice(0, LONGEST_LINE));
}
/** `last` when it names a Pokemon, or else the `header` above it. */
const headerAt = (lines: string[], last: number, header: number) => (startsBlock(lines, last) && opensLikePokemon(lines[last]) ? last : header);
const speciesId = (header: string) => nameId(splitItem(header).name);
/** The species of a header without its item, in lower case, letters and digits only. */
const nameId = (name: string) => toId(NAME_END.exec(name)?.[1] ?? name.replace(NOTES, ""));
const toId = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** After a real newline, only what cannot stand on its own belongs to `prev`. */
function continuesAfterNewline(lines: string[], last: number, header: number, rest: string[]): boolean {
  const prev = lines[last];
  const [line, next = ""] = rest;
  if (isTitleLine(prev) || isTitleLine(line)) return false;
  const blank = lines.length > last + 1;
  const whole = next.startsWith("(") ? `${line} ${next}` : line;
  // `joinSplitSets` sees the rest of the block, and decides if `- Protect (Ditto)` is a nickname.
  if (blank && (isNotedHeader(whole) || opensPokemon(whole, lines, last, header))) return false;
  // `EVs: 252 HP / 4 Atk (Raichu)` is complete, so numbers below it are another spread.
  if (isSpreadLine(prev) && (/^[:/]/.test(line) || !isNotedHeader(prev))) {
    if ((isSpreadValue(line) && !isNicknamedHeader(line)) || /^Points\s*:/i.test(line)) return true;
    if (!blank && /^\d[^@]*$/.test(line)) return true;
  }
  if (/^Nature(?!\w)/i.test(line)) return getNature(prev) !== undefined;
  if (isListedItem(prev, rest.join(" "))) return true;
  if (startsField(rest.join(" "))) return false;
  const named = isNicknamedHeader(line) || line.includes("@");
  // Only a Pokemon has an @, so `- Protect (Raichu)` above `@ Light Ball` is a nickname.
  if (line.startsWith("@")) return (startsBlock(lines, last) && namesPokemon(prev)) || !(spreadField(prev) || SET_LABEL.test(prev) || isMove(prev) || ONLY_NATURE.test(prev));
  // An open @ takes the next line as its item. Below `Item:` and a blank line, only a known item belongs to it.
  if (/@$|^Item\s*:$/i.test(prev)) return !blank || startsWithItem(line) || (prev.endsWith("@") && !named);
  // Half an item, as in `Pikachu @ Focus` above `Sash`, even with a blank line between.
  // Below a move and a blank line, a nickname is a new Pokemon.
  if (completesItem(prev, line) && !(blank && named && isMove(prev) && !prev.includes("@"))) return true;
  if (named || blank) return false;
  // Directly below a header with an item, plain text is the rest of its name.
  const itemOpen = startsBlock(lines, last) && splitItem(prev).item !== null && !line.includes(":") && !getNature(line) && !hasSpreadNumbers(line);
  return itemOpen || (isSpreadLine(prev) && prev.endsWith(":"));
}

/**
 * True for spread numbers without their label, such as `252 Spe` or `/ 4 SpD`.
 * No species starts like this. A nickname can, as in `252 HP (Pikachu)`, so ask
 * `isNicknamedHeader` first where a block can start.
 */
export function isSpreadValue(line: string): boolean {
  return new RegExp(`^[:/]|^\\d[^@]*$|^\\d+\\s*${STAT}\\b|^${STAT}\\s*(?:/|$)`, "i").test(line);
}

/**
 * True for a header with a nickname, even one that looks like a set line, as in
 * `EVs: lol (Pikachu)`. The brackets must hold a known species. A gender or an
 * item after them, or any other @, settles it, whatever the nickname looks like:
 * `- Protect (Raichu) (F)`, `252 HP Atk (Raichu) @ Life Orb`. Without them, a set
 * line with a note has the same shape (`isNotedHeader`).
 */
export function isNicknamedHeader(line: string): boolean {
  const header = nicknamed(line);
  return header !== null && isSpeciesName(header.species) && (header.suffix !== "" || line.includes("@") || !isNotedLine(line));
}

/**
 * True for `- Protect (Raichu)`, which is a set line with a note or a nickname.
 * Only the lines around it tell. `joinSplitSets` adds it to the set above when
 * that set can hold its block. Where it still starts a block, it names a Pokemon.
 */
export const isNotedHeader = (line: string) => !isNicknamedHeader(line) && isSpeciesName(nicknamed(line)?.species ?? "");

/** True for a header that no set line can be: `Ace (Raichu) (F)`, `Ace (Raichu) @ Life Orb`. */
const isSureHeader = (line: string) => isNicknamedHeader(line) && nicknamed(line)!.suffix !== "";

/**
 * The whole text in front of the last brackets is a move as the game spells it: `- Protect (Miraidon)`.
 * `- Fly / Ace (Ditto)`, `- Fly! (Ditto)` and `- F.L.Y (Ditto)` are nicknames.
 */
const isNotedMove = (line: string) => line.startsWith("-") && isMoveSpelling(line.slice(1, nicknamed(line)?.index).trim());

/**
 * A set line whose note names a species: a known item, a known move as in
 * `- Protect (Miraidon)` (`- Ace (Miraidon)` is a nickname), a spread of several
 * stats, or one of the two abilities with a species in brackets.
 */
const isNotedLine = (line: string) =>
  (ITEM_LABEL.test(line) && startsWithItem(line.replace(ITEM_LABEL, ""))) ||
  isNotedMove(line) ||
  SEVERAL_STATS.test(line) ||
  /^Ability\s*:\s*(?:As One|Embody Aspect)\b/i.test(line);

/** True for a line that can hold hidden EVs or IVs: spread numbers in any place, with no label of their own. */
export const mayHoldSpread = (line: string) => !isLabelledSpread(line) && (isSpreadValue(line) || hasSpreadNumbers(line));

const NATURE = `(?:${Object.keys(NATURES).join("|")})`;
/** Nothing but a nature and a note: `Timid (fast)`, `Nature: Timid`. */
const ONLY_NATURE = new RegExp(`^(?:nature\\W+)?${NATURE}\\s*(?:[^\\w\\s@].*)?$`, "i");
const NATURE_WORD = new RegExp(`(?<![a-z])${NATURE}(?![a-z])`, "i");
const NATURE_FIELD = new RegExp(`${NATURE}\\W*nature|nature\\W*${NATURE}`, "i");
/** The moves and items with a nature in their name. */
const NOT_A_NATURE = /(?<![a-z])(?:calm\W*mind|brave\W*bird|adamant\W*(?:orb|crystal)|lax\W*incense)(?![a-z])/gi;
const holdsNatureWord = (text: string) => NATURE_WORD.test(text.replace(NOT_A_NATURE, ""));
/** A nature without the word Nature, or with it in front: `Timid (fast)`, `Nature: Timid`. */
const STARTS_NATURE = new RegExp(`^(?:nature\\W+)?${NATURE}(?![a-z])`, "i");
const startsLooseNature = (text: string) => STARTS_NATURE.test(text.replace(NOT_A_NATURE, ""));

/**
 * True for text that gives a nature away. A nickname can be the same word, as in
 * `Timid (Pikachu)`, but not when it is in a list, has a number, a label, an @, a word of a
 * spread or the word Nature in it, or opens with a species: `Raichu Timid (Pikachu)` is two
 * lines that lost their line break.
 */
const hasNature = (text: string) => {
  const end = isNicknamedHeader(text) ? nicknamed(text)!.index : 0;
  const nickname = text.slice(0, end);
  const isName = !/^-|[\d:@]|(?<![a-z])nature(?![a-z])/i.test(nickname) && !SPREAD_WORD.test(nickname) && !openingName(text, isSpeciesName);
  return NATURE_FIELD.test(text) || holdsNatureWord(isName ? text.slice(end) : text);
};

/** The longest start of `text`, in whole words, that is a name. */
const openingName = (text: string, isName: (start: string) => boolean): string | undefined => {
  let name: string | undefined;
  let words = 0;
  for (const { index, 0: word } of text.matchAll(/\S+/g)) {
    const start = text.slice(0, index + word.length);
    if (isName(start)) name = start;
    if (++words === MOST_WORDS) break;
  }
  return name;
};
/** More than any name has, also with a dash or a dot apart from its words. */
const MOST_WORDS = 12;
/** The longest start of `text` that is a nickname with its species and fits. Only the first few brackets are tried. */
const openingHeader = (text: string, fits: (start: string) => boolean): string | undefined =>
  [...text.matchAll(/\(([^()]+)\)(?:\s*\([MF]\))?/g)]
    .filter(([, species]) => isSpeciesName(species))
    .slice(0, MOST_TRIES)
    .map(({ index, 0: brackets }) => text.slice(0, index + brackets.length))
    .reverse()
    .find((start) => isNicknamedHeader(start) && fits(start));
/** How many brackets or @ of one line are looked at. Each look reads the line again. */
const MOST_TRIES = 8;

/** True for a line that can hold a hidden nature, in any place and with any note. `first` is for the first line of a block. */
export function mayHoldNature(line: string, first: boolean): boolean {
  if (!first) return spreadField(line) === "nature" || NATURE_FIELD.test(line) || holdsNatureWord(line);
  const { name, item } = splitItem(line);
  return hasNature(name) || (item !== null && holdsNatureWord(item));
}

/**
 * The first line of a block without its hidden values, or null if it names no
 * Pokemon: `EVs: 252 Spe (Pikachu) @ Light Ball` becomes `Pikachu @ Light Ball`.
 * That text is a nickname or a spread with a note, and nothing in the paste
 * proves which, so the numbers always go. The same holds for a nature, and for
 * an item in `Ace@Light Ball (Pikachu)`. With `open`, the line stands below a
 * hidden field that has no value yet, so only a known species can stay.
 */
export function withoutHidden(line: string, hidden: { spread: boolean; nature: boolean; item: boolean }, open = false): string | null {
  if (!namesPokemon(line)) return null;
  const isSecret = (text: string) => (hidden.spread && hasSpreadNumbers(text)) || (hidden.nature && mayHoldNature(text, false));
  const { name, item } = splitItem(line);
  let shown: string | undefined = name;
  const end = NAME_END.exec(name); // `name` has no item any more, so its last brackets hold the species
  if (isNotedHeader(name)) {
    // `- Protect (Raichu)` or `252 HP Atk (Raichu)` can read as part of the set above, without its item or the fields below it.
    shown = speciesAndGender(name);
  } else if (end && isSpeciesName(end[1])) {
    const nickname = name.slice(0, end.index);
    const spreadShows = hidden.spread && hasSpreadNumbers(nickname);
    const itemShows = hidden.item && nicknameHoldsItem(nickname);
    if (open || spreadShows || itemShows || (hidden.nature && hasNature(name))) shown = speciesAndGender(name);
  } else if (open || isSecret(name)) {
    shown = openingHeader(name, (text) => !isSecret(text)) ?? openingName(name, (text) => isSpeciesName(text.replace(GENDER, "")));
  } else if (hidden.item && !isSpeciesName(name.replace(GENDER, ""))) {
    // Text after the species can be the item without its @.
    shown = openingHeader(name, () => true) ?? openingName(name, (text) => isSpeciesName(text.replace(GENDER, ""))) ?? (startsWithItem(name) ? undefined : name.replace(/@.*/, "").trim());
  }
  // What is left of `Light Ball (Raichu) (fast)` is a nickname that can hold a secret itself.
  if (shown && shown !== name && isNicknamedHeader(shown)) shown = withoutHidden(shown, hidden, open) ?? undefined;
  if (!shown) return null;
  // Without its last @, `Mew @ home (Raichu) @` would name Mew.
  if (!item || hidden.item || isSecret(item)) return splitItem(shown).item === null ? shown : speciesAndGender(shown);
  // Without its nickname, `Raichu @ Light Ball (Pikachu) @ x` would name Pikachu.
  return `${shown} @ ${shown === name ? item : item.replace(/(?<!\s)\s*@.*/, "")}`;
}

/** `Raichu (F)` for `Ace (Raichu) (F)`. */
const speciesAndGender = (name: string) => {
  const end = NAME_END.exec(name);
  return end ? `${end[1].trim()} ${/\([MF]\)$/.exec(end[0])?.[0] ?? ""}`.trim() : splitItem(name).name;
};
const GENDER = /(?<!\s)\s*\([MF]\)$/;
/** Where an item starts in `text`, at any word from `from` on. */
const itemAt = (text: string, from = 0) => [...text.matchAll(/[a-z0-9\u0130\u212a]+/gi)].find(({ index }) => index >= from && startsWithItem(text.slice(index)))?.index;
/** `Ace@Light Ball`, `Light Ball`, `Pikachu@anything`, `Ace @ anything` and `@anything`, but not `S@sh`. */
const nicknameHoldsItem = (nickname: string) =>
  /^@|\s@\s/.test(nickname) ||
  /(?<!\w)Item\s*:/i.test(nickname) ||
  itemAt(nickname) !== undefined ||
  [...nickname.matchAll(/@/g)].some(({ index }, i) => i === MOST_TRIES || isWholeName(nickname.slice(0, index)));

/** True for text that names its Pokemon without what follows: `Pikachu`, `Pikachu (M)`, `Ace (Pikachu) (fast)`. */
const isWholeName = (text: string) => isSpeciesName(text.replace(NOTES, "")) || speciesInBrackets(text);
const NOTES = /\([^()]*\)|\[[^[\]]*\]/g;
const namesInBrackets = (text: string) => [...text.matchAll(/\(([^()]+)\)/g)].map(([, name]) => toId(name));
const speciesInBrackets = (text: string) => [...text.matchAll(/\(([^()]+)\)/g)].some(([, name]) => isSpeciesName(name));

/**
 * True for a line below the header that the parser reads. Any other text can be
 * a hidden value that lost its label, such as the rest of an item.
 */
export const isReadLine = (line: string) => SET_LABEL.test(line) || spreadField(line) !== null || /^-.*\w/.test(line);

/**
 * A set line without an item in it: after an @, after `Item:`, or loose, as in
 * `Ability: Static Light Ball` or `- Light Ball`. A move or ability that shares
 * its first word with an item stays, as in `- Metronome`.
 */
export function withoutItem(line: string): string {
  const marked = line.replace(/(?<!\s)\s*(?:@|(?<!\w)Item\s*:).*/i, "");
  const label = /^(?:[a-z ]+:|-)?\W*/i.exec(marked)![0];
  const known = moveIn(marked) ?? /^Ability\W*(Magnet Pull)\b/i.exec(marked)?.[1] ?? "";
  const loose = itemAt(marked, label.length + known.length);
  const shown = loose !== undefined ? marked.slice(0, loose).replace(/(?<![^\w)\]])[^\w)\]]+$/, "") : marked;
  return shown.length > label.trimEnd().length ? shown : "";
}

const OPEN_SPREAD = /(?<!\w)(?:EVs?|IVs?|SPs?|Stat\s+Points)\W*$/i;
const OPEN_NATURE = /(?:^Nature|(?<!\w)Nature\s*:)\W*$/i;

/**
 * For each line, true when it can be the value of a hidden field left open above
 * it, as in `Item:` and then `- Light Ball`. In a list, that goes for every line
 * up to the first known move. `- Metronome` is a move and an item, so directly
 * below an open item it goes too. A header that completes half an item above it,
 * as in `Pikachu @ Focus` and then `Sash (Raichu)`, can hold the other half.
 */
export function openFieldValues(lines: string[], hidden: { spread: boolean; nature: boolean; item: boolean }): boolean[] {
  let open = false;
  let openItem = false;
  let prev = "";
  return lines.map((line) => {
    if (line === "") return false;
    const move = moveIn(line);
    const otherHalf = hidden.item && !line.startsWith("-") && completesItem(prev, line);
    const isValue = otherHalf || (move === undefined ? open : openItem && isItemName(move));
    prev = line;
    openItem = hidden.item && OPEN_ITEM.test(line);
    open =
      openItem ||
      (hidden.spread && OPEN_SPREAD.test(line)) ||
      (hidden.nature && OPEN_NATURE.test(line)) ||
      (open && line.startsWith("-") && move === undefined);
    return isValue;
  });
}

/** A team title: `=== [format] Name ===`. */
export const isTitleLine = (line: string) => /^===.*===$/.test(line);

/** Pokemon blocks as non-empty lines. The first line of a block names the Pokemon. */
export function pasteBlocks(paste: string): string[][] {
  const blocks: string[][] = [[]];
  for (const line of pasteLines(paste)) {
    if (line === "" || isTitleLine(line)) blocks.push([]);
    else blocks[blocks.length - 1].push(line);
  }
  return blocks.filter((block) => block.length > 0);
}

/** The blocks that name a Pokemon: block N is Pokemon N of the parsed team. */
export const pokemonBlocks = (paste: string) => pasteBlocks(paste).filter(([line]) => namesPokemon(line));

/**
 * The paste above its last Pokemon, as clean lines. In a paste that was cut, the
 * lines after the cut can change the last Pokemon, even its name: `Light Ball`
 * can be the first half of the nickname in `Light Ball (Raichu)`.
 */
export function withoutLastPokemon(paste: string): string {
  const lines = pasteLines(paste);
  const last = lines.findLastIndex((line, i) => line !== "" && startsBlock(lines, i) && namesPokemon(line));
  return lines.slice(0, Math.max(last, 0)).join("\n");
}

/** Which spread field a line sets, if any. */
export function spreadField(line: string): "evs" | "ivs" | "nature" | null {
  if (/^(?:EVs|SPs?|Stat\s+Points)\s*:/i.test(line)) return "evs";
  if (/^IVs\s*:/i.test(line)) return "ivs";
  if (/^\S+\s*Nature$/i.test(line) || startsWithNature(line)) return "nature";
  return null;
}

/** `(Raichu) (F) @`: a bracketed name, an optional gender and an @. */
const NAME_THEN_AT = /\(([^()]+)\)\s*(?:\([MF]\)\s*)?@/g;
/** Ends in a bracketed name and a gender, as in `Mew@home (Raichu) (F)`. */
const NAME_AND_GENDER = /\(([^()]+)\)\s*\([MF]\)$/;

/**
 * Split `Name @ Item`. The @ right after the last species in brackets is the
 * separator, whatever @ the nickname has: `Mew@home (Raichu) (F) @ Life Orb`,
 * `A (Mew)@B (Raichu) (F) @ Life Orb`. An earlier one is it only with spaces around
 * it and a known item after it, whose note can name a species. Without one, it
 * is the first @ with spaces around it, or with a whole name before it, as in
 * `Pikachu (M)@Light Ball`. Any other @ is part of the name when a species in
 * brackets follows, so `S@sh (Pikachu)` and `@Ace (Raichu)` keep their species.
 */
export function splitItem(line: string): { name: string; item: string | null } {
  const splitAt = (at: number) => ({ name: line.slice(0, at).trim(), item: line.slice(at + 1).replace(/^[\s-]+/, "").trim() || null });
  const last = line.lastIndexOf("@");
  if (last < 0) return { name: line, item: null };
  const isSpaced = (at: number) => /\s/.test(line[at - 1] ?? "") && /\s/.test(line[at + 1] ?? "");
  const named = [...line.matchAll(NAME_THEN_AT)].filter(([, species]) => isSpeciesName(species)).map(({ index, 0: text }) => index + text.length - 1);
  const explicit = named.find((at) => isSpaced(at) && startsWithItem(line.slice(at))) ?? named.at(-1);
  // A species after it, as in `A (Mew)@B (Raichu)`, leaves it to the rules below.
  if (explicit !== undefined && (isSpaced(explicit) || !speciesInBrackets(line.slice(explicit)))) return splitAt(explicit);
  if (line.startsWith("@") && !speciesInBrackets(line)) return splitAt(0);
  const isWhole = isSpeciesName(NAME_AND_GENDER.exec(line)?.[1] ?? "");
  let tries = 0;
  for (let at = line.indexOf("@"); at >= 0; at = line.indexOf("@", at + 1)) {
    if (isSpaced(at)) return splitAt(at);
    if (++tries > MOST_TRIES) continue;
    const before = line.slice(0, at);
    const after = line.slice(at + 1);
    // `Pikachu@` above `- Light Ball (Raichu) (M)` still has an item with a note.
    if (isWhole && !(/^\s/.test(after) && startsWithItem(after.replace(/^\s+\d+\W+/, "")))) continue;
    // `Mew@Two (Mewtwo)` is a nickname. `Mew@Leftovers (Mewtwo)` is not, and
    // neither is `Pikachu (M)@New Item (Pikachu)`, whose note names the same species.
    if (isWholeName(before) && (!speciesInBrackets(after) || itemAt(after.replace(/\(([^()]+)\)/g, (note, name) => (isSpeciesName(name) ? "" : note))) !== undefined || (/[)\]]\s*$/.test(before) && namesInBrackets(after).includes(nameId(before))))) {
      // The note in `Pikachu (fast)@Light Ball` is not a species.
      return { ...splitAt(at), name: speciesInBrackets(before) ? before.trim() : before.replace(/(?<!\s)\s*(?:\((?![MF]\))[^()]*\)|\[[^[\]]*\])/g, "").trim() };
    }
  }
  return speciesInBrackets(line.slice(last)) ? { name: line, item: null } : splitAt(last);
}

/**
 * Ask this of the first line of a block. False for a set line or a loose value, such as
 * a set without its first line. `- Ace (Pikachu)` is a nickname; `- Protect` is a move.
 */
export const namesPokemon = (line: string) => opensLikePokemon(line) || isNotedHeader(line);
/** `namesPokemon` without `- Protect (Raichu)`, for lines that are not yet sorted into blocks. */
function opensLikePokemon(line: string): boolean {
  if (isNicknamedHeader(line)) return true;
  if (spreadField(line) || SET_LABEL.test(line) || isSpreadValue(line) || ONLY_NATURE.test(line) || line.startsWith("@")) return false;
  return !line.startsWith("-");
}
