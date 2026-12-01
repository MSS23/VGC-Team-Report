"use client";

import Link from "next/link";
import { useTranslation } from "@/lib/i18n";

export function ExploreHero() {
  const { t } = useTranslation();

  return (
    <div className="pt-3 sm:pt-10 pb-2 sm:pb-6 text-center">
      <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight">
        Best <span className="text-accent">VGC Teams</span> 2026
      </h1>
      <p className="mt-1 text-text-secondary text-xs sm:text-sm max-w-md mx-auto hidden sm:block">
        {t.exploreSubtitle}
      </p>
      <Link
        href="/explore/spreads"
        className="mt-2 inline-flex min-h-11 items-center rounded-lg px-3 text-xs sm:text-sm font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        See the most-used Pokémon
      </Link>
    </div>
  );
}
