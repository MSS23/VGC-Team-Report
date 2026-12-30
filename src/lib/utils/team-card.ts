import type { AnalyzedPokemon } from "@/lib/types/analysis";
import { isChampionsFormat } from "@/lib/data/tags";
import { lookupPokemon } from "@/lib/data/pokemon";
import { detectMegaFromItem, getMegaEntryFromSpecies, isMegaForm } from "./mega-detect";
import { resolveSpeedTierForm } from "./speed-tier-form";

/** The pictures of a team are light in both modes: the brand's cream page and ink, as in globals.css. */
export const CARD_COLORS = { ground: "#FAF9F6", ink: "#1A1A2E", quiet: "#4A4A5E", rose: "#BE123C" } as const;

export interface TeamCardSource {
  pokemon: AnalyzedPokemon[];
  regulation?: string;
  /** Mega on or off per slot, as the report shows it now. */
  megaStates?: Record<number, boolean>;
  /** Battle form per Pokémon, as the report shows it now (Palafin-Hero). */
  formChoices?: ReadonlyMap<AnalyzedPokemon, string>;
  /** The author hides items: no item on the picture, and no Mega that would give its stone away. A pasted Mega species stays. */
  hideItems?: boolean;
}

export interface TeamCardMember {
  /** Species or form for the sprite. */
  species: string;
  name: string;
  types: readonly string[];
  /** Ability of the form shown. */
  ability: string | null;
  item: string | null;
}

const letters = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "");

/**
 * The pasted ability of a Pokémon in its base form. Next to a Mega Stone, an ability that this form cannot
 * have belongs to the Mega, so it is left out. When the author hides items, every such ability is left out,
 * because it gives the stone away.
 */
function baseAbility(mon: AnalyzedPokemon, hideItems: boolean): string | null {
  const { ability } = mon.parsed;
  if (!ability || !(hideItems || detectMegaFromItem(mon.parsed.item, mon.parsed.species))) return ability;
  return mon.data?.abilities.some((own) => letters(own) === letters(ability)) ? ability : null;
}

/** What the pictures of a team show for each Pokémon: the form on screen, and nothing the author hides. */
export function teamCardMembers({ pokemon, regulation, megaStates, formChoices, hideItems = false }: TeamCardSource): TeamCardMember[] {
  return pokemon.slice(0, 6).map((mon, i) => {
    const item = hideItems ? null : mon.parsed.item;
    const choice = formChoices?.get(mon);
    const battle = choice && choice !== "mega" && choice !== "base" ? lookupPokemon(choice) : null;
    if (battle) {
      const pasted = choice!.toLowerCase() === mon.parsed.species.toLowerCase();
      const ability = pasted ? baseAbility(mon, hideItems) : battle.abilities[0] ?? null;
      return { species: battle.name, name: battle.name.replace(/-/g, " "), types: battle.types, ability, item };
    }

    // As on the report card: only a held stone can switch the form, a pasted Mega without one stays Mega.
    const canSwitch = (!regulation || isChampionsFormat(regulation)) && !!detectMegaFromItem(item, mon.parsed.species);
    const pastedMega = isMegaForm(mon.parsed.species);
    const showMega = canSwitch ? (megaStates?.[i] ?? true) : pastedMega;
    const form = resolveSpeedTierForm({ data: mon.data, parsed: { ...mon.parsed, item } }, mon.parsed.species, showMega);
    const mega = form.isMega ? getMegaEntryFromSpecies(form.speciesKey) : null;
    return {
      species: form.isMega ? form.speciesKey : form.species,
      name: mega?.displayName ?? form.species.replace(/-/g, " "),
      types: form.data?.types ?? [],
      // A pasted Mega names the ability of the Mega, so its base form takes its own first one, as on the report card.
      ability: mega ? mega.ability || mon.parsed.ability : pastedMega ? form.data?.abilities[0] ?? null : baseAbility(mon, hideItems),
      item,
    };
  });
}

/** The title of a picture and the line below it. The tournament or the player stands in for a missing title. */
export function teamCardHeader({ teamName, playerName, tournamentName }: { teamName?: string; playerName?: string; tournamentName?: string }) {
  const title = teamName || tournamentName || playerName || "VGC team";
  const credits = [playerName && playerName !== title && `by ${playerName}`, tournamentName !== title && tournamentName].filter(Boolean).join("  \u00b7  ");
  return { title, credits };
}

/** The length of a text in Latin letters. Chinese, Japanese and Korean letters are wider. */
export const latinLength = (text: string) => [...text].reduce((sum, letter) => sum + (letter > "\u2e7f" ? 1.8 : 1), 0);
