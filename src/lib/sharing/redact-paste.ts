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
 * Moves, ability, tera type, level, shiny, and all other lines are
 * preserved — those are the "public shell" the ticket calls for.
 *
 * The line rules are the parser's own (`paste-lines.ts`). Do not add a pattern
 * here: anything the parser reads that this misses is a leak.
 */

import { isNicknamedHeader, isSpreadValue, isTitleLine, pasteLines, splitItem, spreadField, startsBlock } from "@/lib/parser/paste-lines";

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

export function redactPasteFields(paste: string, fields: readonly PrivateField[]): string {
  if (!paste || fields.length === 0) return paste;
  const hidden = new Set<string | null>(fields);
  const spreadHidden = hidden.has("evs") || hidden.has("ivs");

  // Every line is checked, whatever its position: a missing or stray blank line
  // must not let a hidden field through.
  return pasteLines(paste)
    .flatMap((line, i, lines) => {
      if (line === "" || isTitleLine(line)) return line;
      // Loose numbers have no label to say which spread they belong to.
      const header = startsBlock(lines, i) && isNicknamedHeader(line);
      if (!header && (hidden.has(spreadField(line)) || (spreadHidden && isSpreadValue(line)))) return [];
      return hidden.has("item") ? splitItem(line).name || [] : line;
    })
    .join("\n");
}

/**
 * Apply tiered-publishing redaction (VGC-142) to a report's data object.
 * If the data declares `privateFields`, strip those fields from the paste so
 * callers who are not entitled to the full report never see hidden spreads or
 * items. Returns the (copied, never mutated) data plus the list of fields that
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
    data: { ...data, paste: redacted },
    redactedFields: fields,
  };
}
