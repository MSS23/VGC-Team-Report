"use client";

import { createContext, useContext } from "react";
import type { AnalyzedPokemon } from "@/lib/types/analysis";

export type FormChoice = { label: string; species: string };
export type FormSwitch = {
  choices: readonly FormChoice[];
  selected: string;
  select: (species: string) => void;
};

// Keep previews above the keyed slide container, separate from editable team data.
export const FormPreview = createContext<{
  choices: ReadonlyMap<AnalyzedPokemon, string>;
  select: (pokemon: AnalyzedPokemon, species: string) => void;
} | null>(null);

export function useFormPreview(pokemon: AnalyzedPokemon) {
  const preview = useContext(FormPreview);
  const species = pokemon.parsed.species.toLowerCase();
  const choices = formsBySpecies.get(species);
  if (!preview || !choices) return null;
  const selected = preview.choices.get(pokemon) ?? choices.find(c => c.species.toLowerCase() === species)!.species;
  return { choices, selected, select: (next: string) => preview.select(pokemon, next) };
}

const groups: [string, string][][] = [
  [["Zero", "Palafin"], ["Hero", "Palafin-Hero"]],
  [["Shield", "Aegislash"], ["Blade", "Aegislash-Blade"]],
  [["Normal", "Castform"], ["Sun", "Castform-Sunny"], ["Rain", "Castform-Rainy"], ["Snow", "Castform-Snowy"]],
  [["Full Belly", "Morpeko"], ["Hangry", "Morpeko-Hangry"]],
  [["Disguised", "Mimikyu"], ["Busted", "Mimikyu-Busted"]],
  [["Ice Face", "Eiscue"], ["Noice", "Eiscue-Noice"]],
  [["Solo", "Wishiwashi"], ["School", "Wishiwashi-School"]],
  [["Overcast", "Cherrim"], ["Sunshine", "Cherrim-Sunshine"]],
  [["Aria", "Meloetta"], ["Pirouette", "Meloetta-Pirouette"]],
  [["Normal", "Terapagos"], ["Terastal", "Terapagos-Terastal"], ["Stellar", "Terapagos-Stellar"]],
  [["Standard", "Darmanitan"], ["Zen", "Darmanitan-Zen"]],
  [["Standard", "Darmanitan-Galar"], ["Zen", "Darmanitan-Galar-Zen"]],
  [["Meteor", "Minior-Meteor"], ["Core", "Minior"]],
  [["Normal", "Cramorant"], ["Gulping", "Cramorant-Gulping"], ["Gorging", "Cramorant-Gorging"]],
];

const formsBySpecies = new Map<string, FormChoice[]>();
for (const group of groups) {
  const forms = group.map(([label, species]) => ({ label, species }));
  for (const form of forms) formsBySpecies.set(form.species.toLowerCase(), forms);
}

export function FormSelector({ form, name }: { form: FormSwitch | null; name: string }) {
  if (!form) return null;
  return (
    <div role="group" aria-label={`${name} form`} className={`inline-flex self-start max-w-full flex-wrap rounded-xl bg-surface-alt print:hidden ${form.choices.length > 2 ? "gap-1" : ""}`}>
      {form.choices.map(({ label, species }) => (
        <button
          key={species}
          type="button"
          aria-pressed={species === form.selected}
          className="min-h-11 min-w-11 grow px-3 text-xs font-bold text-text-secondary cursor-pointer active:brightness-90 rounded-xl hover:text-text-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onClick={event => {
            event.stopPropagation();
            if (form.selected !== species) form.select(species);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
