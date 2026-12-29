"use client";
import type { ParsedPokemon } from "@/lib/types/pokemon";
import { useTranslation } from "@/lib/i18n";
import { getMoveTypeStyle } from "@/lib/utils/move-type-style";
import { translateMove } from "@/lib/utils/translate-move";
export function MovesPanel({ parsed }: { parsed: ParsedPokemon }) {
const { t, language } = useTranslation();
  return (
    <div>
      <h3 className="text-base font-semibold text-text-primary mb-2 sm:mb-3" data-walkthrough="pokemon-moves">
        {t.moves}
      </h3>
      <div className="grid grid-cols-2 gap-2 stagger-moves">
        {parsed.moves.map((move) => {
          const typeStyle = getMoveTypeStyle(move);
          return (
            <div
              key={move}
              className={`flex items-center justify-center px-3 py-3 border rounded-lg text-base font-semibold text-center ${
                typeStyle ? "" : "text-text-primary bg-surface border-border"
              }`}
              style={typeStyle ?? undefined}
            >
              {translateMove(move, language)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
