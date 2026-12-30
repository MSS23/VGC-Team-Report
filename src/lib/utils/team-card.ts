import type { AnalyzedPokemon } from "@/lib/types/analysis";
import { isChampionsFormat } from "@/lib/data/tags";
import { lookupPokemon } from "@/lib/data/pokemon";
import { detectMegaFromItem, getMegaEntryFromSpecies, isMegaForm } from "./mega-detect";
import { resolveSpeedTierForm } from "./speed-tier-form";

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
  item: string | null;
}

/** What the saved team card shows for each Pokémon: the form on screen, and nothing the author hides. */
export function teamCardMembers({ pokemon, regulation, megaStates, formChoices, hideItems = false }: TeamCardSource): TeamCardMember[] {
  return pokemon.slice(0, 6).map((mon, i) => {
    const item = hideItems ? null : mon.parsed.item;
    const choice = formChoices?.get(mon);
    const battle = choice && choice !== "mega" && choice !== "base" ? lookupPokemon(choice) : null;
    if (battle) return { species: battle.name, name: battle.name.replace(/-/g, " "), types: battle.types, item };

    // As on the report card: only a held stone can switch the form, a pasted Mega without one stays Mega.
    const canSwitch = (!regulation || isChampionsFormat(regulation)) && !!detectMegaFromItem(item, mon.parsed.species);
    const showMega = canSwitch ? (megaStates?.[i] ?? true) : isMegaForm(mon.parsed.species);
    const form = resolveSpeedTierForm({ data: mon.data, parsed: { ...mon.parsed, item } }, mon.parsed.species, showMega);
    const mega = form.isMega ? getMegaEntryFromSpecies(form.speciesKey) : null;
    return {
      species: form.isMega ? form.speciesKey : form.species,
      name: mega?.displayName ?? form.species.replace(/-/g, " "),
      types: form.data?.types ?? [],
      item,
    };
  });
}
