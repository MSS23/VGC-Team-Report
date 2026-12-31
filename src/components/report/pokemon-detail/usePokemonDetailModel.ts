"use client";
import { useFormPreview, type FormSwitch } from "../FormPreview";
import { getItemStatBoost } from "@/lib/analysis/item-boosts";
import { useTranslation } from "@/lib/i18n";
import { isChampionsFormat } from "@/lib/data/tags";
import { NATURES } from "@/lib/data/natures";
import { getRelevantStats } from "@/lib/utils/stat-relevance";
import { detectMegaFromItem, isMegaForm, getMegaEntryFromSpecies } from "@/lib/utils/mega-detect";
import { lookupPokemon } from "@/lib/data/pokemon";
import { calculateAllStats, calculateAllChampionsStats, convertToChampionsSp } from "@/lib/analysis/stat-calculator";
import type { PokemonDetailSlideProps } from "./types";
export function usePokemonDetailModel({ pokemon, regulation, isMega, onToggleMega }: Pick<PokemonDetailSlideProps, "pokemon" | "regulation" | "isMega" | "onToggleMega">) {
  const { t } = useTranslation();
  const { parsed } = pokemon;
  const preview = useFormPreview(pokemon);
  const alreadyMega = isMegaForm(parsed.species);
  const stone = detectMegaFromItem(parsed.item, parsed.species);
  const mega = alreadyMega ? getMegaEntryFromSpecies(parsed.species) : stone;
  const baseName = alreadyMega && mega ? mega.baseName : parsed.species;
  const base = alreadyMega ? lookupPokemon(baseName) : pokemon.data;
  const evolved = mega ? lookupPokemon(mega.dataKey) : null;
  const allowed = !regulation || isChampionsFormat(regulation);
  const canFlip = !!(base && evolved && allowed && stone && stone.dataKey === mega?.dataKey);
  const showMega = !!evolved && (canFlip ? (isMega ?? true) : alreadyMega);
  const form: FormSwitch | null = canFlip && onToggleMega && mega ? {
    choices: [
      { label: "Base", species: "base" },
      { label: "Mega" + (mega.displayName.match(/ [XYZ]$/)?.[0] ?? ""), species: "mega" },
    ],
    selected: showMega ? "mega" : "base",
    select: onToggleMega,
  } : preview;

  const alternate = preview && preview.selected.toLowerCase() !== parsed.species.toLowerCase()
    ? lookupPokemon(preview.selected) : null;
  const displayData = showMega ? evolved : alternate ?? base ?? pokemon.data;
  const displaySpecies = showMega && mega ? mega.displayName : alternate?.name ?? baseName;
  const spriteSpecies = showMega && mega ? mega.dataKey : alternate?.name ?? baseName;
  const displayTypes = displayData?.types ?? [];
  const displayAbility = showMega && mega ? mega.ability
    : alreadyMega && base ? `${base.abilities[0] ?? parsed.ability} *`
    : alternate?.abilities[0] ?? parsed.ability;

  const sp = isChampionsFormat(regulation) ? convertToChampionsSp(parsed.evs, parsed.explicitSp) : null;
  const statsFor = (data: NonNullable<typeof displayData>) => sp
    ? calculateAllChampionsStats(data.baseStats, sp, parsed.nature)
    : calculateAllStats(data.baseStats, parsed.ivs, parsed.evs, parsed.level, parsed.nature);
  const displayStats = displayData ? statsFor(displayData) : pokemon.calculatedStats;
  const itemBoost = getItemStatBoost(parsed.item, displayAbility, displayStats, displaySpecies);
  const baseStatsForComparison = (showMega || alternate) && base ? statsFor(base) : null;
  const types = displayTypes;
  const natureData = NATURES[parsed.nature];
  const relevantStats = getRelevantStats(parsed);
  const statLabels = {
    hp: t.statHp,
    atk: t.statAtk,
    def: t.statDef,
    spa: t.statSpa,
    spd: t.statSpd,
    spe: t.statSpe,
  } as const;

  // Champions (Reg M-A / M-B): no Tera, IVs locked to 31. Gate both displays.
  const isRegMA = isChampionsFormat(regulation);

  // Non-default IVs (not 31) — hidden entirely in Reg M-A since IVs are locked.
  const nonDefaultIvs = isRegMA
    ? []
    : (["hp", "atk", "def", "spa", "spd", "spe"] as const).filter(
        (stat) => parsed.ivs[stat] !== 31
      );

  return { parsed, itemBoost, displaySpecies, displayTypes, displayAbility, displayData, displayStats, spriteSpecies, types, natureData, relevantStats, statLabels, isRegMA, nonDefaultIvs, showMega, form, baseStatsForComparison };
}
export type PokemonDetailModel = ReturnType<typeof usePokemonDetailModel>;
