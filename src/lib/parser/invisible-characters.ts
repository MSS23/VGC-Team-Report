import { isMoveName } from "@/lib/data/move-ids";
import { NATURES } from "@/lib/data/natures";
import { isSpeciesName } from "@/lib/data/species-names";

/**
 * Everything a reader cannot see: format characters, default ignorables, control
 * characters and the empty Braille cell. Line breaks and tabs are not included,
 * and an emoji keeps the characters that hold it together.
 */
const INVISIBLE = /(?:(?!(?<=\p{Extended_Pictographic})\uFE0F|(?<=\p{Extended_Pictographic}\uFE0F?)\u200D(?=\p{Extended_Pictographic}))[\p{Cf}\p{Default_Ignorable_Code_Point}\u2800\0-\x08\x0E-\x1F\x7F-\x84\x86-\x9F])+/gu;
const MARK = "\0";
/** The longest text looked at on each side of a mark. No name or word of a set is longer. */
const REACH = 64;

const NATURE_PART = `(?:${Object.keys(NATURES).join("|")}|nature)`;
const SPREAD_PART = "(?:EVs?|IVs?|Speed|Attack|Defen[cs]e|SpA|SpD|Spe|SPs?|Stat|Points|HP|Atk|Def|max)";
const ENDS_NATURE = new RegExp(`${NATURE_PART}$`, "i");
const STARTS_NATURE = new RegExp(`^${NATURE_PART}`, "i");
const ENDS_SPREAD = new RegExp(`(?:${SPREAD_PART}|\\d)$`, "i");
const STARTS_SPREAD = new RegExp(`^(?:${SPREAD_PART}|\\d)`, "i");
/** Whole words, longest first. Two real words end in a nature: `Icicle Crash` and `Burmy-Trash`. */
const WORD = new RegExp(`(?<![a-z])[CT]rash(?![a-z])|${NATURE_PART}|${SPREAD_PART}`, "gi");

/**
 * Remove invisible characters. Inside a word one is nothing: `Ti|mid` is
 * `Timid`. Between two parts of a set it was the only separator, so it becomes a
 * space: `Timid|Nature` is `Timid Nature`. Joined parts match no line rule, and
 * a field no rule matches is not hidden.
 */
export function withoutInvisible(paste: string): string {
  const marked = paste.replace(INVISIBLE, MARK);
  if (!marked.includes(MARK)) return paste;
  return marked.replace(/\0/g, (_, at: number) => {
    const before = marked.slice(Math.max(0, at - REACH), at).replaceAll(MARK, "").split(/[\n\r]/).pop()!;
    const after = marked.slice(at + 1, at + 1 + REACH).replaceAll(MARK, "").split(/[\n\r]/, 1)[0];
    return separates(before, after) ? " " : "";
  });
}

function separates(before: string, after: string): boolean {
  if (/[@)]$/.test(before) || /^[@(]/.test(after)) return true;
  const left = /[\p{L}\p{N}]+$/u.exec(before)?.[0];
  const right = /^[\p{L}\p{N}]+/u.exec(after)?.[0];
  if (!left || !right) return false;
  // `25|2` is one number, and `Snor|lax` one name.
  if (/\d$/.test(left) && /^\d/.test(right)) return false;
  // Inside a longer word, as in `Re|laxed`, a shorter one such as Lax does not count.
  if ([...(left + right).matchAll(WORD)].some(({ index, 0: word }) => index < left.length && index + word.length > left.length)) return false;
  if ([left + right, left + /^\d*/.exec(right)![0]].some((word) => word !== left && (isSpeciesName(word) || isMoveName(word)))) return false;
  if (ENDS_NATURE.test(left) || STARTS_NATURE.test(right)) return true;
  return /\d/.test(before + after) && (ENDS_SPREAD.test(left) || STARTS_SPREAD.test(right));
}
