import { withoutLastPokemon } from "@/lib/parser/paste-lines";

/** Longest team paste the server stores. Six full sets take about 1,500 characters. */
export const MAX_PASTE_LENGTH = 16_000;

export const isPasteTooLong = (paste: unknown): boolean => typeof paste === "string" && paste.length > MAX_PASTE_LENGTH;

/**
 * What pages read of a stored paste. Reports saved before the limit can be longer:
 * only the Pokemon that end within it count. The one that crosses it is left out,
 * because the text after the cut can be part of its name.
 */
export function withinPasteLimit(paste: string): string {
  if (!isPasteTooLong(paste)) return paste;
  const wholeLines = /^[^]*[\n\r\v\f\u0085\u2028\u2029]/.exec(paste.slice(0, MAX_PASTE_LENGTH))?.[0] ?? "";
  return withoutLastPokemon(wholeLines);
}

const TOO_LONG = "is too long to save. The limit is 16,000 characters. Shorten it and try again.";
export const PASTE_TOO_LONG = `This team paste ${TOO_LONG}`;

/** Every paste in a report: its own team, and the opponent of each matchup. Names the first one over the limit. */
export function pasteLengthError(report: unknown): string | null {
  const { paste, matchupPlans } = (report ?? {}) as { paste?: unknown; matchupPlans?: unknown };
  if (isPasteTooLong(paste)) return PASTE_TOO_LONG;
  const plans: ({ opponentPaste?: unknown; opponentLabel?: unknown } | null)[] = Array.isArray(matchupPlans) ? matchupPlans : [];
  const index = plans.findIndex((plan) => isPasteTooLong(plan?.opponentPaste));
  if (index < 0) return null;
  const label = plans[index]?.opponentLabel;
  const name = typeof label === "string" && label.trim() ? ` (${label.trim().slice(0, 40)})` : "";
  return `The opponent paste of matchup ${index + 1}${name} ${TOO_LONG}`;
}

/** True for a message of `pasteLengthError`. It stays true until the author shortens the paste. */
export const isPasteLengthError = (message: string | null | undefined): message is string => !!message?.endsWith(TOO_LONG);
