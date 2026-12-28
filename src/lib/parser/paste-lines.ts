import { getNature } from "@/lib/data/natures";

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
 * between even turns the value into the name of a Pokemon.
 */
export function pasteLines(paste: string): string[] {
  const rows = paste
    .replace(/\r\n?/g, "\n")
    .replace(/\p{Cf}/gu, "")
    .replace(/\p{Zs}/gu, " ")
    .split("\n");

  const lines: string[] = [];
  let last = -1; // the last line that is not blank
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
        (seen === 0 ? continuesAfterNewline(lines, last, rest) : continuesInRow(lines, last, rest));
      if (joins) {
        lines.length = last + 1;
        const nextStat = /[a-z]$/i.test(lines[last]) && /^\d/.test(part) && isSpreadLine(lines[last]);
        lines[last] += (nextStat ? " / " : " ") + part;
      } else {
        lines.push(part);
        if (part) last = lines.length - 1;
      }
      if (part) seen++;
    }
  }
  return lines;
}

const SPREAD_LABEL = /^(?:EVs|IVs|SPs?|Stat(?:\s+Points)?)$/i;
const SET_LABEL = /^(?:Ability|Level|Tera Type|Shiny|Happiness|Pokeball|Hidden Power|Dynamax Level|Gigantamax)\s*:/i;
const STAT = "(?:HP|Atk|Def|SpA|SpD|Spe)";
/** Ends in `(Species)`, then an optional gender and item. */
const NICKNAMED = /\((?![MF]\))[^()]+\)\s*(?:\([MF]\)\s*)?(?:@.*)?$/;

const isMove = (line: string) => line.startsWith("- ") && !NICKNAMED.test(line);
const isSpreadLine = (line: string) =>
  SPREAD_LABEL.test(line) || spreadField(line) === "evs" || spreadField(line) === "ivs";
/** `text` begins a labelled field, a move or a nature. */
const startsField = (text: string) =>
  SET_LABEL.test(text) ||
  /^(?:EVs|IVs|SPs?|Stat\s+Points)\s*:/i.test(text) ||
  /^-(?:\s|$)/.test(text) ||
  getNature(/^(\S+)\s+Nature(?!\S)/i.exec(text)?.[1]) !== undefined;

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
  const named = NICKNAMED.test(part) || ((part === "-" || next.startsWith("(")) && NICKNAMED.test(`${part} ${next}`));
  if (first && named && !NICKNAMED.test(prev)) return true;
  if (startsField(rest.join(" ")) || spreadField(prev) === "nature") return false;
  if (isMove(prev)) return first || part.startsWith("(");
  const complete = SET_LABEL.test(prev) || (isSpreadLine(prev) && !/^[\d:/]/.test(part) && /\d/.test(prev));
  return first || !complete || !(part.includes("@") || NICKNAMED.test(part));
}

/** After a real newline, only what cannot stand on its own belongs to `prev`. */
function continuesAfterNewline(lines: string[], last: number, rest: string[]): boolean {
  const prev = lines[last];
  const [line] = rest;
  if (isTitleLine(prev) || isTitleLine(line)) return false;
  const blank = lines.length > last + 1;
  if (isSpreadLine(prev)) {
    if (isSpreadValue(line) || /^Points\s*:/i.test(line)) return true;
    if (!blank && /^\d[^@]*$/.test(line)) return true;
  }
  if (/^Nature$/i.test(line)) return getNature(prev) !== undefined;
  if (startsField(rest.join(" "))) return false;
  const named = NICKNAMED.test(line) || line.includes("@");
  if (line.startsWith("@")) return !spreadField(prev) && !SET_LABEL.test(prev) && !isMove(prev);
  if (named) return false;
  if (prev.endsWith("@")) return true;
  if (blank) return false;
  // Directly below a header with an item, plain text is the rest of its name.
  const itemOpen = startsBlock(lines, last) && splitItem(prev).item !== null && !line.includes(":") && !getNature(line);
  return itemOpen || (isSpreadLine(prev) && prev.endsWith(":"));
}

/**
 * True for spread numbers without their label, such as `252 Spe` or `/ 4 SpD`.
 * No species starts like this. A nickname can, but then `(Species)` follows.
 */
export function isSpreadValue(line: string): boolean {
  return !NICKNAMED.test(line) && new RegExp(`^[:/]|^\\d[^@]*$|^\\d+\\s*${STAT}\\b|^${STAT}\\s*(?:/|$)`, "i").test(line);
}

/**
 * True for the first line of a block when a nickname makes it look like a set
 * line, as in `EVs: lol (Pikachu)`. A real spread below a stray blank line can
 * end in brackets too, as in `EVs: 252 Spe (max)`. Species are capitalised.
 */
export function isNicknamedHeader(line: string): boolean {
  return NICKNAMED.test(line) && (!isSpreadLine(line) || !new RegExp(`\\d\\s*${STAT}\\b`, "i").test(line) || /\([A-Z]/.test(line));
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

/** Which spread field a line sets, if any. */
export function spreadField(line: string): "evs" | "ivs" | "nature" | null {
  if (/^(?:EVs|SPs?|Stat\s+Points)\s*:/i.test(line)) return "evs";
  if (/^IVs\s*:/i.test(line)) return "ivs";
  if (/Nature$/i.test(line)) return "nature";
  return null;
}

/**
 * Split `Name @ Item`. Without spaces around it, an @ only starts an item when
 * no species in brackets follows, so the nickname in `S@sh (Pikachu)` survives.
 */
export function splitItem(line: string): { name: string; item: string | null } {
  let at = line.indexOf(" @ ") + 1;
  if (at === 0 && !line.startsWith("@")) {
    at = line.lastIndexOf("@");
    if (at < 0 || line.slice(at).includes("(")) return { name: line, item: null };
  }
  return { name: line.slice(0, at).trim(), item: line.slice(at + 1).trim() || null };
}

/**
 * False for a block that starts with a set line or a loose value, which a stray
 * blank line cut off from its Pokemon. `- Ace (Pikachu)` is a nickname; `- Protect` is a move.
 */
export function namesPokemon(line: string): boolean {
  if (isNicknamedHeader(line)) return true;
  if (spreadField(line) || SET_LABEL.test(line) || isSpreadValue(line) || line.startsWith("@")) return false;
  return !isMove(line);
}
