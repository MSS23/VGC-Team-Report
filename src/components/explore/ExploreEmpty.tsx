"use client";

import { motion } from "motion/react";
import { buttonClass } from "@/components/ui/Button";
import Link from "next/link";
import { useTranslation } from "@/lib/i18n";
import { useMotionSafe } from "@/hooks/useMotionSafe";
import { CURRENT_CHAMPIONS_REG } from "@/lib/data/tags";

const SUBSTITUTE_URL =
  "https://play.pokemonshowdown.com/sprites/gen5/substitute.png";

/** Common in the Reg M-D tournament teams of `src/data/tournament-teams.ts`. */
const POPULAR_PILLS = ["Kingambit", "Sneasler", "Incineroar"];

interface ExploreEmptyProps {
  hasSearch: boolean;
  hasActiveFilters?: boolean;
  /** The regulation filter, if one is set. */
  regulation?: string;
  onSearch?: (query: string) => void;
  onClearFilters?: () => void;
}

export function ExploreEmpty({
  hasSearch,
  hasActiveFilters = false,
  regulation,
  onSearch,
  onClearFilters,
}: ExploreEmptyProps) {
  const { t } = useTranslation();
  const motionSafe = useMotionSafe();

  return (
    <motion.div
      className="flex flex-col items-center justify-center py-16 text-center"
      {...motionSafe({
        initial: { opacity: 0, y: 12 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.4 },
      })}
    >
      <img
        src={SUBSTITUTE_URL}
        alt=""
        width={80}
        height={80}
        className="opacity-30 mb-6"
        style={{ imageRendering: "pixelated" }}
      />
      <h3 className="text-lg font-bold text-text-primary mb-2">
        {hasSearch ? t.noSearchResults
          : regulation ? `No published ${regulation} reports match`
          : hasActiveFilters ? "No published reports match these filters"
          : t.noPublicReports}
      </h3>
      <p className="text-sm text-text-secondary max-w-sm">
        {hasSearch ? t.tryDifferentSearch
          : hasActiveFilters ? "Nobody has published a report like this yet. You can clear the filters, or look at teams from recent tournaments."
          : t.beTheFirst}
      </p>
      <a href="#tournament-teams" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-accent underline-offset-4 hover:underline">
        See recent {CURRENT_CHAMPIONS_REG} tournament teams
      </a>

      {/* Filtered search: clear filters + popular search pills */}
      {(hasSearch || hasActiveFilters) && (
        <div className="mt-6 flex flex-col items-center gap-4">
          {hasActiveFilters && onClearFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="min-h-[44px] px-4 py-3 rounded-xl border border-border bg-surface text-sm font-bold text-text-primary hover:border-accent/40 hover:bg-accent-surface active:scale-[0.97] transition-all cursor-pointer"
            >
              Clear filters
            </button>
          )}
          {onSearch && (
            <div className="flex flex-col items-center gap-2">
              <p className="text-sm text-text-tertiary font-medium">Try a popular search:</p>
              <div className="flex flex-wrap justify-center gap-2">
                {POPULAR_PILLS.map((pill) => (
                  <button
                    key={pill}
                    type="button"
                    onClick={() => onSearch(pill)}
                    className="min-h-[44px] px-4 py-2 rounded-full border border-accent/30 bg-accent/10 text-accent text-sm font-semibold hover:bg-accent/20 active:scale-[0.97] transition-all cursor-pointer"
                  >
                    {pill}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Cold-start (no content at all): build CTA + demo link */}
      {!hasSearch && !hasActiveFilters && (
        <div className="mt-6 flex flex-col items-center gap-3">
          <Link
            href="/"
            className={buttonClass()}
          >
            {t.buildYourOwn}
          </Link>
          <Link
            href="/?sample=sample-charizard-sun"
            className="inline-flex min-h-11 items-center text-sm text-text-tertiary hover:text-accent transition-colors font-medium"
          >
            See how a report looks &rarr;
          </Link>
        </div>
      )}
    </motion.div>
  );
}
