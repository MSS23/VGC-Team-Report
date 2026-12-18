"use client";

import Link from "next/link";
import { useTranslation } from "@/lib/i18n";

export function ExploreHero() {
  const { t } = useTranslation();

  return (
    <header className="mb-4 sm:mb-6 sm:flex sm:items-center sm:justify-between sm:gap-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          Best <span className="text-accent">VGC Teams</span> 2026
        </h1>
        <p className="hidden sm:block mt-2 text-text-secondary text-sm">{t.exploreSubtitle}</p>
      </div>
      <Link
        href="/explore/spreads"
        className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl sm:border sm:border-border sm:bg-surface sm:px-4 text-xs font-bold text-text-primary hover:border-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="text-accent" aria-hidden="true">
          <path d="M5 19v-5m7 5V5m7 14V9" />
        </svg>
        See the most-used Pokémon
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M4 12h16m-6-6 6 6-6 6" />
        </svg>
      </Link>
    </header>
  );
}
