/**
 * Strip private fields from a Showdown paste so non-owner viewers of a
 * shared report see only what the creator marked public (VGC-142).
 *
 * Each Pokemon block in a paste is a sequence of lines. We rewrite the
 * lines that match a known private field and leave everything else alone:
 *
 *   `Garchomp @ Life Orb`     → `Garchomp` when "item" is private
 *   `EVs: 252 Atk / 4 SpD ...` → drop the line entirely when "evs" is private
 *   `IVs: 0 Spe`              → drop the line entirely when "ivs" is private
 *   `Adamant Nature`          → drop the line entirely when "nature" is private
 *
 * Moves, ability, tera type, level, shiny and the other labelled lines are
 * preserved — those are the "public shell" the ticket calls for. A line the
 * parser does not read is dropped, because it can hold a hidden value.
 *
 * The line rules are the parser's own (`paste-lines.ts`). Do not add a pattern
 * here: anything the parser reads that this misses is a leak.
 */

import { isNotedHeader, isReadLine, isTitleLine, mayHoldNature, mayHoldSpread, namesPokemon, openFieldValues, pasteLines, spreadField, startsBlock, withoutHidden, withoutItem, withoutItemHalf } from "@/lib/parser/paste-lines";
import { isPasteTooLong, withinPasteLimit } from "@/lib/sharing/paste-limit";
import { extractSpecies } from "@/lib/utils/extract-species";

export type PrivateField = "evs" | "ivs" | "nature" | "item";

const ALL_PRIVATE_FIELDS: readonly PrivateField[] = ["evs", "ivs", "nature", "item"];

const VALID_FIELDS: ReadonlySet<string> = new Set(ALL_PRIVATE_FIELDS);

/**
 * Filter user input to known fields and dedupe — defends against URL-injected
 * garbage.
 *
 * `input` is typed `unknown` on purpose: it arrives from a JSONB column and
 * from URL state, so it can be anything. Absent/empty means "nothing private".
 * A present-but-malformed value (a string, a number, an object) must NOT
 * degrade to "nothing is private" — that silently disabled redaction for the
 * whole report, leaking exactly what the creator chose to hide. We fail closed
 * instead and treat every redactable field as private.
 */
export function normalizePrivateFields(input: unknown): PrivateField[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) return [...ALL_PRIVATE_FIELDS];
  if (input.length === 0) return [];
  const out = new Set<PrivateField>();
  for (const f of input) {
    if (typeof f === "string" && VALID_FIELDS.has(f)) out.add(f as PrivateField);
  }
  return Array.from(out);
}

/** True when `stored` hides a field that `next` shows. Both are raw `privateFields`. */
export function hidesMoreThan(stored: unknown, next: unknown): boolean {
  const kept = normalizePrivateFields(next);
  return normalizePrivateFields(stored).some((field) => !kept.includes(field));
}

export function redactPasteFields(paste: string,fields: readonly PrivateField[]): string {
  if (!paste || fields.length === 0) return paste;
  const hidden = new Set(fields);
  const spread = hidden.has("evs") || hidden.has("ivs");
  const nature = hidden.has("nature");
  const item = hidden.has("item");

  // Every line is checked, whatever its position: a missing or stray blank line
  // must not let a hidden field through.
  const all = pasteLines(paste);
  const openValues = openFieldValues(all, { spread, nature, item });
  return all
    .flatMap((text, i, lines) => {
      if (text === "" || isTitleLine(text)) return text;
      const line = item ? withoutItemHalf(lines, i) : text;
      if (line === "") return [];
      const first = startsBlock(lines, i);
      const field = spreadField(line);
      // Fail closed: numbers with no label could be from either spread.
      const secret = (field && hidden.has(field)) || (spread && mayHoldSpread(line)) || (nature && mayHoldNature(line, first));
      const open = openValues[i];
      if (first && namesPokemon(line)) return (secret || item || open || isNotedHeader(line) ? withoutHidden(line, { spread, nature, item }, open) : line) ?? [];
      // Fail closed: text the parser does not read can be a hidden value without its label.
      if (secret || !isReadLine(line) || (open && line.startsWith("-"))) return [];
      return (item ? withoutItem(line) : line) || [];
    })
    .join("\n");
}

/** The first line that the spread builder writes into a note: `SP: 2 HP / 32 ATK / …`. */
const SPREAD_BUILDER_NOTE = /^(?:SP|EVs): \d+ HP \/ \d+ ATK \/ /;

/** The notes without the paragraphs of the spread builder. Text that the author typed is their choice. */
function withoutBuilderNotes(notes: unknown): unknown {
  if (!notes || typeof notes !== "object" || Array.isArray(notes)) return notes;
  return Object.fromEntries(Object.entries(notes).map(([key, note]) => [
    key,
    typeof note === "string" ? note.split("\n\n").filter((part) => !SPREAD_BUILDER_NOTE.test(part)).join("\n\n") : note,
  ]));
}

/**
 * Apply tiered-publishing redaction (VGC-142) to a report's data object.
 * If the data declares `privateFields`, strip those fields from the paste so
 * callers who are not entitled to the full report never see hidden spreads or
 * items. Saved calcs are left out as a whole: their text names the spread, the
 * nature and the item, and the damage follows from them. The rental code is left
 * out too: it opens the whole team in the game. Returns the (copied, never mutated) data plus the list of fields that
 * were redacted, so the caller can show a "Some fields hidden by creator"
 * banner.
 *
 * This lives here rather than in a route so every reader of a report goes
 * through one call shape — the share GET, the `/s/[id]` hero, the team graphic
 * and the fork route each have to honour the same promise.
 *
 * VGC-358: this is the ONLY entry point share-data readers should use.
 * `normalizePrivateFields` + `redactPasteFields` are the lower-level pair it is
 * built from; calling them directly from a reader is how the fork route ended
 * up with its own (missing) copy of the control. A reader that needs just the
 * paste reads it back off the returned `data`.
 */
export function applyPrivateFieldRedaction(data: Record<string, unknown>): {
  data: Record<string, unknown>;
  redactedFields: PrivateField[];
} {
  const fields = normalizePrivateFields(data.privateFields);
  if (fields.length === 0) return { data, redactedFields: [] };
  // `paste` comes out of a JSONB column, so it can be anything. A non-string
  // used to reach `redactPasteFields` as a bogus cast and throw; fail closed to
  // an empty paste instead — a reader must never serve an unredactable paste.
  const paste = typeof data.paste === "string" ? data.paste : "";
  const redacted = redactPasteFields(paste, fields);
  return {
    data: {
      ...data,
      paste: redacted,
      ...(data.calcs !== undefined && { calcs: {} }),
      ...(data.rentalCode !== undefined && { rentalCode: undefined }),
      ...(data.notes !== undefined && { notes: withoutBuilderNotes(data.notes) }),
    },
    redactedFields: fields,
  };
}

/**
 * The paste that a public page or image reads on the server: without the hidden
 * fields, and never more than the paste limit. A longer paste with hidden fields
 * gives nothing, because the text after the cut can be what marks a line as hidden.
 */
export function publicPaste(data: Record<string, unknown>): string {
  if (isPasteTooLong(data.paste) && normalizePrivateFields(data.privateFields).length > 0) return "";
  const { paste } = applyPrivateFieldRedaction(data).data;
  return typeof paste === "string" ? withinPasteLimit(paste) : "";
}

/** The species that lists and pages show of a stored report. Never call `extractSpecies` on a stored paste: a header can hold a hidden item. */
export const publicSpecies = (data: Record<string, unknown>): string[] => extractSpecies(publicPaste(data));
