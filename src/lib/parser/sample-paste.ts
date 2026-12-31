import { CHAMPIONS_SAMPLE_TEAMS } from "@/data/champions-sample-teams";
import { RETIRED_SAMPLE_PASTES } from "@/data/retired-sample-pastes";
import { parseEveryPokemon } from "@/lib/parser/showdown-parser";

/** Every parsed field of every Pokemon, in order, also after the sixth. A team title and warnings are not part of the team. */
const team = (paste: string) => JSON.stringify(parseEveryPokemon(paste).pokemon);

const SAMPLE_TEAMS = new Set([...RETIRED_SAMPLE_PASTES, ...CHAMPIONS_SAMPLE_TEAMS.map((sample) => sample.paste)].map(team));

/**
 * True when the paste parses to the same Pokemon as a sample team, however it is written.
 * It loads the parser, so the homepage gets it from the lazy analyze-team chunk.
 */
export function isSamplePaste(paste: string): boolean {
  return SAMPLE_TEAMS.has(team(paste));
}
