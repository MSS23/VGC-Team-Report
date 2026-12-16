/**
 * Detect and handle team import from multiple sources:
 * - PokePaste and PokeBin links
 * - Raw Showdown format text
 */

import { parseTeamLink, type TeamLink } from "./team-links";

export type ImportSource = TeamLink["kind"] | "showdown" | "unknown";

export function detectImportSource(input: string): ImportSource {
  const trimmed = input.trim();

  const link = parseTeamLink(trimmed);
  if (link) return link.kind;

  // Check if it looks like a Showdown paste (has Ability: and moves)
  const hasAbility = /\bAbility:/i.test(trimmed);
  const hasMove = /^- .+/m.test(trimmed);
  if (hasAbility && hasMove) {
    return "showdown";
  }

  return "unknown";
}
