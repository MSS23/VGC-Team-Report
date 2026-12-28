import { CHAMPIONS_SAMPLE_TEAMS, SAMPLE_PASTE } from "@/data/champions-sample-teams";
import { pokemonBlocks, splitItem } from "@/lib/parser/paste-lines";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";

/** The number of Pokemon and the first header, as the parser reads them. It rules out most real teams before the full parse. */
function outline(paste: string): string {
  const blocks = pokemonBlocks(paste);
  // The parser keeps six Pokemon, so only this count sees a seventh.
  return JSON.stringify([blocks.length, blocks.length > 0 && splitItem(blocks[0][0])]);
}
/** Every parsed field of every Pokemon, in order. A team title and warnings are not part of the team. */
const team = (paste: string) => JSON.stringify(parseShowdownPaste(paste).pokemon);

const SAMPLES = [SAMPLE_PASTE, ...CHAMPIONS_SAMPLE_TEAMS.map((sample) => sample.paste)];
const SAMPLE_OUTLINES = new Set(SAMPLES.map(outline));
const SAMPLE_TEAMS = new Set(SAMPLES.map(team));

/**
 * True when the paste parses to the same Pokemon as a sample team, however it is written.
 * It loads the parser, so the homepage gets it from the lazy analyze-team chunk.
 */
export function isSamplePaste(paste: string): boolean {
  return SAMPLE_OUTLINES.has(outline(paste)) && SAMPLE_TEAMS.has(team(paste));
}
