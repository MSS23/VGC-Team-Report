"use client";
import { FormSelector } from "../FormPreview";
import { PokemonSprite } from "../PokemonSprite";
import { TypeBadge } from "../TypeBadge";
import { useIsPrintMode } from "@/components/ui/print-context";
import { typeField } from "@/lib/utils/type-colors";
import { useTranslation } from "@/lib/i18n";
import type { PokemonDetailModel } from "./usePokemonDetailModel";
import type { PokemonDetailSlideProps } from "./types";
export function PokemonSlideHeader({ model, isPresentationMode = false, animated = true, shiny = false }: Pick<PokemonDetailSlideProps, "isPresentationMode" | "animated" | "shiny"> & { model: PokemonDetailModel }) {
const { t } = useTranslation();
const { parsed, spriteSpecies, displaySpecies, form, types, isRegMA, displayAbility, nonDefaultIvs, statLabels } = model;
  const isPrint = useIsPrintMode();

  // On stage the set stands on its type colour, as on the team cards. All text is on the flat main colour, never on the seam.
  if (isPresentationMode && !isPrint) {
    const field = typeField(types);
    return (
      <div className="flex min-h-44 overflow-hidden rounded-xl lg:min-h-60" style={{ backgroundColor: field.ground, color: field.ink }}>
        <div className="flex min-w-0 flex-1 flex-col items-start justify-center gap-2 p-4 pr-0 lg:pl-6">
          <h2 className="max-w-full text-2xl lg:text-4xl font-bold leading-tight tracking-tight text-balance" data-species-name>
            {displaySpecies}
            {parsed.gender && <span className="ml-1 text-lg">{parsed.gender === "M" ? "\u2642" : "\u2640"}</span>}
          </h2>
          <div className="flex flex-wrap items-center gap-1">
            {types.map((type) => (
              <span key={type} className="inline-flex rounded-lg bg-surface"><TypeBadge type={type} /></span>
            ))}
            {parsed.teraType && !isRegMA && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-surface pl-2">
                <span className="text-xs font-semibold text-text-secondary">{t.tera}:</span>
                <TypeBadge type={parsed.teraType} />
              </span>
            )}
          </div>
          <div className="text-base leading-snug lg:text-lg">
            {parsed.item && <p className="font-semibold">{parsed.item}</p>}
            {displayAbility && <p>{displayAbility}</p>}
          </div>
          {form && (
            <div className="[&_button:focus-visible]:outline-(--field-ink)" style={{ "--field-ink": field.ink } as React.CSSProperties}>
              <FormSelector form={form} name={parsed.species} />
            </div>
          )}
          {nonDefaultIvs.length > 0 && (
            <p className="text-sm font-semibold">{t.ivs}: {nonDefaultIvs.map((stat) => `${parsed.ivs[stat]} ${statLabels[stat]}`).join(" / ")}</p>
          )}
        </div>
        {/* A fixed width, so nothing moves when the picture loads. */}
        <div className="relative w-32 flex-shrink-0 md:w-36 lg:w-52">
          <div aria-hidden="true" className="absolute inset-0" style={{ backgroundColor: field.seam, clipPath: "polygon(38% 0, 100% 0, 100% 100%, 10% 100%)" }} />
          <PokemonSprite
            species={spriteSpecies}
            size={192}
            className="absolute inset-0 m-auto aspect-square h-auto w-[calc(100%-0.5rem)] object-contain"
            animated={animated}
            shiny={shiny}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3 sm:gap-6">
      <div className="flex-shrink-0 flex flex-col items-center gap-2">
        <PokemonSprite
          species={spriteSpecies}
          size={80}
          className="sm:hidden"
          animated={animated}
          shiny={shiny}
        />
        {/* Smaller on tablet so the name column isn't squeezed to ~120px. */}
        <PokemonSprite
          species={spriteSpecies}
          size={112}
          className="hidden sm:block lg:hidden"
          animated={animated}
          shiny={shiny}
        />
        <PokemonSprite
          species={spriteSpecies}
          size={160}
          className="hidden lg:block"
          animated={animated}
          shiny={shiny}
        />
      </div>
      <div className="flex flex-col gap-2 pt-1 sm:pt-2 min-w-0">
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <h2 className="text-2xl lg:text-3xl font-bold text-text-primary min-w-0 tracking-tight text-balance" data-species-name>
            {displaySpecies}
          </h2>
          {parsed.gender && (
            <span
              className={`text-lg sm:text-xl font-bold ${
                parsed.gender === "M" ? "text-blue-700 dark:text-blue-300" : "text-pink-700 dark:text-pink-300"
              }`}
            >
              {parsed.gender === "M" ? "\u2642" : "\u2640"}
            </span>
          )}
        </div>
        <FormSelector form={form} name={parsed.species} />
        <div className="flex items-center gap-2 flex-wrap">
          {types.map((type) => (
            <TypeBadge key={type} type={type} />
          ))}
          {parsed.teraType && !isRegMA && (
            <span className="flex items-center gap-1 ml-1 sm:ml-2">
              <span className="text-xs text-text-tertiary font-semibold">{t.tera}:</span>
              <TypeBadge type={parsed.teraType} />
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-4 text-base text-text-secondary">
          {displayAbility && <span className="font-medium">{displayAbility}</span>}
          {parsed.item && (
            <span className="text-text-primary font-semibold">
              @ {parsed.item}
            </span>
          )}
        </div>
        {nonDefaultIvs.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-text-tertiary">{t.ivs}:</span>
            {nonDefaultIvs.map((stat) => (
              <span
                key={stat}
                className="text-xs font-[family-name:var(--font-mono)] font-semibold text-text-tertiary bg-surface-alt px-2 py-1 rounded-lg"
              >
                {parsed.ivs[stat]} {statLabels[stat]}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
