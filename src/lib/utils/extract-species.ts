import { pokemonBlocks, splitItem } from "@/lib/parser/paste-lines";
import { withinPasteLimit } from "@/lib/sharing/paste-limit";

/** The species in the name part of a header: `Ace (Raichu) (F)` is Raichu. */
export function speciesOfName(name: string): string {
  const text = name.replace(/(?<!\s)\s*\([MF]\)\s*$/, "");
  // The last bracket with text in it. A regex tries every bracket up to the end of the line.
  const open = text.length > 2 && text.endsWith(")") ? text.lastIndexOf("(", text.length - 3) : -1;
  return open < 0 ? text : text.slice(open + 1, -1).trim();
}

/**
 * Extract species names from a Showdown paste string.
 *
 * Public pages show this list, so a set line must never pass as a species: a
 * stray blank line above `EVs: 252 Spe` would publish a spread. The list also
 * feeds `isDifferentTeam`, where a missing first entry would drop the user's
 * draft, so a title directly above the first Pokemon must not hide it.
 *
 * Lists read many stored pastes in one request, so it stops at the paste limit.
 */
export function extractSpecies(paste: string): string[] {
  return speciesOf(withinPasteLimit(paste));
}

function speciesOf(paste: string): string[] {
  return pokemonBlocks(paste).slice(0, 6).map(([firstLine]) => speciesOfName(splitItem(firstLine).name));
}

/**
 * True when the new paste shares no species with the previous team — i.e. the
 * user is starting a different team, not editing the current one. Used to
 * decide whether the auto-draft should keep updating the active draft or
 * start a fresh one (overwriting the old draft would be silent data loss).
 * It reads the whole paste: the user can shorten one over the limit later, and
 * by then it must not belong to the draft of the previous team.
 * With `minKept`, it is also true when less than that part of the smaller team stays.
 */
export function isDifferentTeam(prevSpecies: string[], nextPaste: string, minKept = 0): boolean {
  if (prevSpecies.length === 0) return false;
  const next = speciesOf(nextPaste);
  if (next.length === 0) return false;
  const prev = new Set(prevSpecies);
  const kept = next.filter((s) => prev.has(s)).length;
  return kept === 0 || kept < minKept * Math.min(prevSpecies.length, next.length);
}
