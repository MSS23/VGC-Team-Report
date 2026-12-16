/**
 * Auto-detect the competitive regulation from a parsed team.
 *
 * Detection works on *positive* signals — we only tag a regulation when
 * the team carries a species (or item) whose presence narrows the format
 * to a small, unambiguous set. Absence of a signal is treated as
 * genuinely ambiguous and we return null so the user picks manually.
 *
 * Signal hierarchy (highest priority first):
 *
 *   1. Mega / Primal / Champions-exclusive form → "Reg M-A" | "M-B" | "M-C" | "M-D"
 *      Pokémon Champions format. Catches Mega Stone held, Mega species,
 *      Primal Orb held, Primal species suffix, and event-only forms
 *      like Floette-Eternal that only exist in the Champions dex. Picks
 *      the earliest Champions reg whose dex fits the whole team.
 *
 *   2. Restricted Legendary present → "Reg G"
 *      Reg G and Reg I are the only Gen 9 regs that permit Restricted
 *      Legendaries. We default to Reg G; user overrides to Reg I when
 *      the event uses the 2-restricted ruleset.
 *
 *   3. Clean of Paradox / Sub-Legendary / Mythical + has DLC species → "Reg H"
 *      Reg H bans every Legendary, Paradox, and Mythical. A team clean
 *      of those banned categories with at least one non-Paldea species
 *      (Ursaluna, Archaludon, Incineroar, any Hisuian form) positively
 *      distinguishes Reg H from the Paldea-only Reg A.
 *
 *   4. Paradox or Sub-Legendary present + no Restricted → "Reg F"
 *      Reg F is the "everything but Restricted" open format. Paradox
 *      and Sub-Legendaries are legal, cover legendaries are not. This
 *      path tags the team Reg F because it's the longest-running active
 *      non-restricted paradox format; users can downshift manually to
 *      C/D/E for older metagames.
 *
 *   5. Otherwise → null
 *      A Paldea-only team with no Legendary/Paradox/Mega/DLC signals
 *      could be Reg A or a Reg H team that happens to be all-native.
 *      Falls through — the caller tags it "Custom".
 *
 * Authoritative sources cross-referenced in
 * lib/data/gen9-regulation-signals.ts.
 */

import type { AnalyzedPokemon } from "@/lib/types/analysis";
import { detectMegaFromItem, isMegaForm } from "@/lib/utils/mega-detect";
import { getChampionsDex } from "@/lib/data/champions-dex";
import {
  RESTRICTED_LEGENDARIES,
  PARADOX_POKEMON,
  SUB_LEGENDARIES,
  DLC_ERA_SPECIES,
  MYTHICAL_POKEMON,
  CHAMPIONS_EXCLUSIVE_SPECIES,
  getRegulationLookupKey,
} from "@/lib/data/gen9-regulation-signals";

const PRIMAL_ORB_ITEMS = new Set(["red orb", "blue orb"]);

const CHAMPIONS_REGS = ["Reg M-A", "Reg M-B", "Reg M-C", "Reg M-D"] as const;

/** Every species (or its Mega) and every held Mega Stone's Mega is in `dex`.
 *  Restricted legends aren't dex-listed but don't vary between M-regs. */
function teamFitsDex(pokemon: AnalyzedPokemon[], dex: Set<string>): boolean {
  return pokemon.every((p) => {
    const key = getRegulationLookupKey(p.parsed.species);
    const raw = p.parsed.species.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    const speciesOk =
      dex.has(raw) || dex.has(key) || dex.has(`${raw}-mega`) ||
      RESTRICTED_LEGENDARIES.has(key);
    const stone = detectMegaFromItem(p.parsed.item, p.parsed.species);
    return speciesOk && (!stone || dex.has(stone.dataKey));
  });
}

/**
 * Detection result. Callers can use `regulation` for the tag and
 * `signals` for diagnostic display (e.g. "detected because Calyrex is
 * a Restricted Legendary").
 */
interface RegulationDetection {
  regulation: string | null;
  signals: string[];
}

/**
 * Detect regulation with full signal diagnostics. Most callers only
 * need {@link detectRegulation} which returns the tag string.
 */
function detectRegulationWithSignals(
  pokemon: AnalyzedPokemon[],
): RegulationDetection {
  if (pokemon.length === 0) {
    return { regulation: null, signals: [] };
  }

  const signals: string[] = [];

  // ── Signal 1: Pokémon Champions (Reg M-A / M-B / M-C / M-D) ──────
  // Any Mega Stone, Mega form, Primal Orb, Primal species, or
  // Champions-exclusive event form (e.g. Floette-Eternal) means the team
  // is a Champions team. The regs are nested (M-A ⊂ M-B ⊂ M-C ⊂ M-D), so tag the
  // EARLIEST reg whose dex fits every species and held Mega Stone — a
  // Mega Kangaskhan + Rillaboom team is M-C, not an "illegal" M-A team.
  let championsSignal: string | null = null;
  for (const p of pokemon) {
    const species = p.parsed.species;
    const item = p.parsed.item;
    const rawKey = species.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    if (isMegaForm(species)) championsSignal = `${species} is a Mega Evolution`;
    else if (detectMegaFromItem(item, species)) championsSignal = `${species} holds ${item} (Mega Stone)`;
    else if (item && PRIMAL_ORB_ITEMS.has(item.toLowerCase())) championsSignal = `${species} holds ${item} (Primal Reversion)`;
    else if (/-primal$/i.test(species)) championsSignal = `${species} is a Primal form`;
    else if (CHAMPIONS_EXCLUSIVE_SPECIES.has(rawKey)) championsSignal = `${species} is a Champions-exclusive form`;
    if (championsSignal) break;
  }
  if (championsSignal) {
    const regulation =
      CHAMPIONS_REGS.find((reg) => teamFitsDex(pokemon, getChampionsDex(reg))) ?? "Reg M-D";
    return { regulation, signals: [`${championsSignal} (Pokémon Champions — earliest fitting reg: ${regulation})`] };
  }

  // ── Signal 2: Restricted Legendary ──────────────────────────────
  // Calyrex, Miraidon, Koraidon, etc. are the "cover" legendaries. They
  // are banned in every current Gen 9 regulation EXCEPT Reg G and Reg I.
  // We default to Reg G (the longer-running established format); user
  // can manually override to Reg I when their event uses that ruleset.
  const restrictedHolders: string[] = [];
  for (const p of pokemon) {
    const key = getRegulationLookupKey(p.parsed.species);
    if (RESTRICTED_LEGENDARIES.has(key)) {
      restrictedHolders.push(p.parsed.species);
    }
  }
  if (restrictedHolders.length > 0) {
    signals.push(
      `Restricted Legendary: ${restrictedHolders.join(", ")} (allowed in Reg G / Reg I)`,
    );
    return { regulation: "Reg G", signals };
  }

  // ── Collect disqualifying signals for Reg H detection ───────────
  // Reg H bans Paradox, Sub-Legendary, and Mythical outright. If the
  // team runs any of those we cannot tag Reg H, regardless of DLC
  // species presence. (Restricted Legendaries already short-circuited
  // above into Reg G.)
  const paradoxHolders: string[] = [];
  const subLegendaryHolders: string[] = [];
  const mythicalHolders: string[] = [];
  const dlcEraHolders: string[] = [];
  for (const p of pokemon) {
    const key = getRegulationLookupKey(p.parsed.species);
    if (PARADOX_POKEMON.has(key)) paradoxHolders.push(p.parsed.species);
    if (SUB_LEGENDARIES.has(key)) subLegendaryHolders.push(p.parsed.species);
    if (MYTHICAL_POKEMON.has(key)) mythicalHolders.push(p.parsed.species);
    // DLC lookup intentionally uses the raw normalized key (no form
    // stripping) because entries like "ursaluna-bloodmoon" and
    // "urshifu-rapid-strike" are form-specific and legitimate signals.
    const rawKey = p.parsed.species.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    if (DLC_ERA_SPECIES.has(rawKey) || DLC_ERA_SPECIES.has(key)) {
      dlcEraHolders.push(p.parsed.species);
    }
  }

  // ── Signal 3: Reg H positive detection ──────────────────────────
  // Clean of all Reg-H-banned categories + has a DLC/HOME species that
  // rules out Paldea-only Reg A → confidently Reg H.
  const regHClean =
    paradoxHolders.length === 0 &&
    subLegendaryHolders.length === 0 &&
    mythicalHolders.length === 0;
  if (regHClean && dlcEraHolders.length > 0) {
    return {
      regulation: "Reg H",
      signals: [
        `${dlcEraHolders.join(", ")}: not in Paldea native dex (rules out Reg A)`,
        "No Legendary / Paradox / Mythical on the team (Reg H compatible)",
      ],
    };
  }

  // ── Signal 4: Reg F (Paradox / Sub-Legendary, no Restricted) ────
  // Reg F is the open "everything but Restricted" format — Paradox and
  // Sub-Legendaries are legal, but the cover legendaries are not. A
  // team with Paradox or a Sub-Legendary and no Restricted rules out
  // Reg A (Paldea-only native), Reg G / Reg I (those require Restricted
  // to be a distinguishing signal but those branches already returned
  // above), and Reg H (bans Paradox + Sub-Legendaries). That leaves
  // Reg C / D / E / F, and among those Reg F is the longest-running
  // active ruleset and the most sensible default tag. Users running
  // an older reg can manually override.
  if (paradoxHolders.length > 0 || subLegendaryHolders.length > 0) {
    const reasons: string[] = [];
    if (paradoxHolders.length > 0) {
      reasons.push(`Paradox: ${paradoxHolders.join(", ")}`);
    }
    if (subLegendaryHolders.length > 0) {
      reasons.push(`Sub-Legendary: ${subLegendaryHolders.join(", ")}`);
    }
    reasons.push("No Restricted Legendary (rules out Reg G / Reg I)");
    return { regulation: "Reg F", signals: reasons };
  }

  // ── Signal 5: Mythical diagnostic ───────────────────────────────
  if (mythicalHolders.length > 0) {
    signals.push(
      `Mythical: ${mythicalHolders.join(", ")} (banned in every VGC regulation)`,
    );
  }

  return { regulation: null, signals };
}

/**
 * Convenience wrapper returning just the regulation tag (or null) with
 * no diagnostic info. This is the function the home-page effect calls.
 */
export function detectRegulation(pokemon: AnalyzedPokemon[]): string | null {
  return detectRegulationWithSignals(pokemon).regulation;
}
