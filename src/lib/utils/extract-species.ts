import { namesPokemon, pasteBlocks, splitItem } from "@/lib/parser/paste-lines";

/**
 * Extract species names from a Showdown paste string.
 *
 * Public pages show this list, so a set line must never pass as a species: a
 * stray blank line above `EVs: 252 Spe` would publish a spread. The list also
 * feeds `isDifferentTeam`, where a missing first entry would drop the user's
 * draft, so a title directly above the first Pokemon must not hide it.
 */
export function extractSpecies(paste: string): string[] {
  const species: string[] = [];
  for (const [firstLine] of pasteBlocks(paste)) {
    if (!namesPokemon(firstLine)) continue;
    const namePart = splitItem(firstLine).name.replace(/\s*\([MF]\)\s*$/, "");
    const nicknameMatch = namePart.match(/^.*\((.+)\)$/);
    species.push(nicknameMatch ? nicknameMatch[1].trim() : namePart);
  }
  return species.slice(0, 6);
}

/**
 * True when the new paste shares no species with the previous team — i.e. the
 * user is starting a different team, not editing the current one. Used to
 * decide whether the auto-draft should keep updating the active draft or
 * start a fresh one (overwriting the old draft would be silent data loss).
 */
export function isDifferentTeam(prevSpecies: string[], nextPaste: string): boolean {
  if (prevSpecies.length === 0) return false;
  const next = extractSpecies(nextPaste);
  if (next.length === 0) return false;
  const prev = new Set(prevSpecies);
  return !next.some((s) => prev.has(s));
}
