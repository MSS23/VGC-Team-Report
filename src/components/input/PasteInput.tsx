"use client";

import { useState, useEffect, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { parseTeamLink, fetchTeamLink } from "@/lib/utils/team-links";
import { usePostHog } from "@/components/providers/PostHogProvider";
import { useTranslation } from "@/lib/i18n";

import { SpotlightCard } from "@/components/explore/SpotlightCard";
import type { ExploreReport } from "@/components/explore/ReportCard";
import { FallbackSprite } from "@/components/report/FallbackSprite";
import { useConsentDecided } from "@/hooks/useConsentDecided";
import { readStorage, writeStorage, readSessionStorageJSON, writeSessionStorageJSON, STORAGE_KEYS, SESSION_STORAGE_KEYS } from "@/lib/utils/safe-storage";
import { CHAMPIONS_SAMPLE_TEAMS } from "@/data/champions-sample-teams";
import { QuickShare } from "./QuickShare";
import { HeroEyebrow } from "@/components/home/LandingShell";

const WhatsNewModal = dynamic(
  () => import("@/components/ui/WhatsNewModal").then(m => ({ default: m.WhatsNewModal })),
  { ssr: false }
);


export const SAMPLE_PASTE = `Kangaskhan-Mega @ Kangaskhanite
Ability: Parental Bond
Level: 50
EVs: 4 HP / 252 Atk / 252 Spe
Jolly Nature
- Fake Out
- Return
- Sucker Punch
- Power-Up Punch

Salamence-Mega @ Salamencite
Ability: Aerilate
Level: 50
EVs: 4 Atk / 252 SpA / 252 Spe
Naive Nature
- Hyper Voice
- Double-Edge
- Flamethrower
- Protect

Incineroar @ Assault Vest
Ability: Intimidate
Level: 50
EVs: 252 HP / 4 Atk / 76 Def / 108 SpD / 68 Spe
Careful Nature
- Fake Out
- Knock Off
- Flare Blitz
- U-turn

Tapu Fini @ Leftovers
Ability: Misty Surge
Level: 50
EVs: 252 HP / 4 Def / 68 SpA / 108 SpD / 76 Spe
Calm Nature
- Muddy Water
- Moonblast
- Calm Mind
- Protect

Landorus-Therian @ Choice Scarf
Ability: Intimidate
Level: 50
EVs: 4 HP / 252 Atk / 252 Spe
Jolly Nature
- Earthquake
- Rock Slide
- U-turn
- Superpower

Amoonguss @ Sitrus Berry
Ability: Regenerator
Level: 50
EVs: 252 HP / 148 Def / 108 SpD
Relaxed Nature
IVs: 0 Spe
- Spore
- Rage Powder
- Giga Drain
- Protect`;

interface PasteInputProps {
  preview: ReactNode;
  steps: ReactNode;
  about: ReactNode;
  /** Other import paths (Limitless) shown beside the guest link. */
  extraImports?: ReactNode;
  paste: string;
  onPasteChange: (value: string) => void;
  onAnalyze: (directPaste?: string) => void;
  selectedTemplate?: string;
  onTemplateSelect?: (id: string) => void;
}

function looksLikeShowdownPaste(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const hasAbility = /\bAbility:/i.test(trimmed);
  const hasEVs = /\bEVs:/i.test(trimmed);
  const hasMove = /^- .+/m.test(trimmed);
  return [hasAbility, hasEVs, hasMove].filter(Boolean).length >= 2;
}


function PopularCardSprite({ species }: { species: string }) {
  return <FallbackSprite species={species} size={28} className="w-7 h-7 object-contain" loading="lazy" />;
}

export function PasteInput({ preview, steps, about, extraImports, paste, onPasteChange, onAnalyze }: PasteInputProps) {
  const { t } = useTranslation();
  const posthog = usePostHog();
  const [isFetching, setIsFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [loadWhatsNew, setLoadWhatsNew] = useState(false);
  const consentDecided = useConsentDecided();
  useEffect(() => {
    // Storage can be blocked in private browsing; the helpers swallow that.
    if (!readStorage(STORAGE_KEYS.hasVisited)) {
      // First visit: nothing is new to this person. Marking this release as seen
      // too matters, because this screen remounts within the same visit.
      writeStorage(STORAGE_KEYS.hasVisited, "1");
      writeStorage(STORAGE_KEYS.whatsNewSeen, "1");
    } else if (!readStorage(STORAGE_KEYS.whatsNewSeen)) setLoadWhatsNew(true);
  }, []);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [showPasteHint, setShowPasteHint] = useState(false);
  const [pasteHintSeen, setPasteHintSeen] = useState(false);

  const [isReturningUser, setIsReturningUser] = useState(false);
  useEffect(() => {
    if (readStorage(STORAGE_KEYS.visited)) setIsReturningUser(true);
    else writeStorage(STORAGE_KEYS.visited, "1");
    // Seed hint-seen flag from localStorage
    if (readStorage(STORAGE_KEYS.pasteHintSeen)) setPasteHintSeen(true);
  }, []);

  const [spotlight, setSpotlight] = useState<ExploreReport | null>(null);
  const [latestReports, setLatestReports] = useState<ExploreReport[]>([]);

  // Fetch spotlight report once per session (delayed to avoid blocking render)
  useEffect(() => {
    // Check session cache first
    const cached = readSessionStorageJSON<ExploreReport | null>(SESSION_STORAGE_KEYS.spotlight, null);
    if (cached) {
      setSpotlight(cached);
      return;
    }
    // Delay fetch to avoid blocking initial paint
    const timer = setTimeout(() => {
      fetch("/api/spotlight")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.spotlight) {
            setSpotlight(data.spotlight);
            writeSessionStorageJSON(SESSION_STORAGE_KEYS.spotlight, data.spotlight);
          }
        })
        .catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, []);

  // Fetch the actual newest public reports. This deliberately avoids a
  // session-long cache so returning to the homepage surfaces newly published
  // teams instead of a stale "latest" rail.
  useEffect(() => {
    const timer = setTimeout(() => {
      fetch("/api/explore?limit=6&sort=newest", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const reports = Array.isArray(data?.reports) ? data.reports as ExploreReport[] : [];
          if (reports.length > 0) {
            setLatestReports(reports);
          }
        })
        .catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, []);

  const link = parseTeamLink(paste);
  const isUrl = link !== null;
  const hasContent = paste.trim().length > 0;

  const handleAnalyze = () => {
    if (paste.trim() && !isUrl && !looksLikeShowdownPaste(paste)) {
      setValidationError(t.invalidFormat);
      return;
    }
    setValidationError(null);
    onAnalyze();
    if (hasContent && !isUrl) posthog?.capture("paste_imported", { source: "showdown" });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      if (isUrl) {
        handleFetchPaste();
      } else {
        handleAnalyze();
      }
    }
  };

  const handleFetchPaste = async () => {
    if (!isUrl) return;
    setIsFetching(true);
    setFetchError(null);
    try {
      const result = await fetchTeamLink(paste);
      onPasteChange(result.paste);
      onAnalyze(result.paste);
      posthog?.capture("paste_imported", { source: link?.kind ?? "pokepaste" });
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : "Failed to fetch the team link");
    } finally {
      setIsFetching(false);
    }
  };

  const sourceLabel = link ? (link.kind === "pokebin" ? "PokeBin" : t.pokePaste) : null;

  return (
    <>
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-8 sm:pt-14 pb-8">
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-12">
      <div className="min-w-0">
        {/* Hero — mirrors LandingShell so the server HTML and the hydrated page agree */}
        <HeroEyebrow />
        <h1 className="mt-5 text-[2.5rem] sm:text-5xl font-extrabold text-text-primary tracking-[-0.03em] leading-[1.05]">
          {t.appTitle}
          <span className="text-accent"> {t.appTitleAccent}</span>
        </h1>
        <p className="mt-4 max-w-lg text-base sm:text-lg leading-relaxed text-text-secondary">
          {t.appMission}
        </p>

        {/* Composer: one box, one primary action */}
        <div
          className={`mt-8 rounded-2xl border bg-surface transition-[border-color,box-shadow] duration-200 ${
            isFocused ? "border-accent/60 shadow-[0_0_0_4px_var(--accent-surface)]" : "border-border shadow-sm"
          }`}
        >
          <div className="flex min-h-11 items-center justify-between gap-3 px-4 sm:px-5 pt-4">
            <label htmlFor="team-paste" className="text-sm font-bold text-text-primary">Your team</label>
            {sourceLabel ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-surface px-2.5 py-1 text-[11px] font-bold text-accent">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" /></svg>
                <span>{sourceLabel}</span> link
              </span>
            ) : null}
          </div>
          <div className="pb-3">
          <textarea
            id="team-paste"
            value={paste}
            onChange={(e) => {
              onPasteChange(e.target.value);
              setFetchError(null);
              setValidationError(null);
              // Dismiss hint on first keystroke
              if (showPasteHint) setShowPasteHint(false);
            }}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              setIsFocused(true);
              // Show hint for new users on first focus of empty textarea
              if (!isReturningUser && !paste.trim() && !pasteHintSeen) {
                setShowPasteHint(true);
                setPasteHintSeen(true);
                writeStorage(STORAGE_KEYS.pasteHintSeen, "1");
              }
            }}
            onBlur={() => {
              setIsFocused(false);
              setShowPasteHint(false);
            }}
            placeholder={
              "Incineroar @ Sitrus Berry\nAbility: Intimidate\nEVs: 252 HP / 4 Atk / 252 Spe\nCareful Nature\n- Fake Out\n- Knock Off\n- Flare Blitz\n- Parting Shot"
            }
            aria-label="Paste your Showdown team export, PokéPaste or PokeBin URL, or replay URL"
            aria-describedby="team-paste-help"
            aria-invalid={!!(fetchError || validationError) || undefined}
            className="block w-full h-[10.25rem] sm:h-[12.25rem] px-4 sm:px-5 pt-3 bg-transparent text-[13px] sm:text-sm leading-relaxed font-[family-name:var(--font-mono)] text-text-primary placeholder:text-text-tertiary resize-none focus:outline-none"
            spellCheck={false}
          />
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-border/70 px-4 sm:px-5 py-3">
            <p id="team-paste-help" className="min-w-0 text-xs text-text-tertiary">
              {showPasteHint ? "Paste all six Pokémon, or a PokéPaste or PokeBin link." : ""}
            </p>
            {isUrl ? (
              <button
                type="button"
                onClick={handleFetchPaste}
                disabled={isFetching}
                className="inline-flex flex-none whitespace-nowrap min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-accent-foreground shadow-sm shadow-accent/25 transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {isFetching ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-current/30 border-t-current rounded-full animate-spin" aria-hidden="true" />
                    {t.fetching}
                  </>
                ) : (
                  <>
                    {t.fetchAndAnalyze}
                    <kbd className="hidden sm:inline text-[10px] opacity-70 font-[family-name:var(--font-mono)]">Ctrl+Enter</kbd>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={!hasContent}
                title={hasContent ? undefined : "Paste a team first"}
                className="inline-flex flex-none whitespace-nowrap min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-accent-foreground shadow-sm shadow-accent/25 transition-[filter,transform,opacity] duration-150 hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:active:scale-100 cursor-pointer"
              >
                {t.analyzeTeam}
                <kbd className="hidden sm:inline text-[10px] opacity-70 font-[family-name:var(--font-mono)]">Ctrl+Enter</kbd>
              </button>
            )}
          </div>
        </div>

        {/* Error, next to its source */}
        {(fetchError || validationError) && (
          <p role="alert" className="mt-3 flex items-start gap-2 text-sm font-semibold text-danger">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 flex-none"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
            {fetchError || validationError}
          </p>
        )}
      </div>

      <div className="hidden lg:block lg:pt-2">{preview}</div>
      </div>

      {/* Samples: one click to a full report */}
      {!hasContent && (
        <section aria-labelledby="sample-teams" className="mt-12 sm:mt-16">
          <div className="flex items-end justify-between gap-4">
            <h2 id="sample-teams" className="text-xs font-bold uppercase tracking-wider text-text-tertiary">Sample teams</h2>
          </div>
          <div className="mt-4 -mx-4 px-4 scroll-pl-4 flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory scrollbar-none sm:mx-0 sm:px-0 sm:grid sm:grid-cols-3 sm:overflow-visible">
            {CHAMPIONS_SAMPLE_TEAMS.map((team) => (
              <button
                key={team.id}
                type="button"
                onClick={() => { onPasteChange(team.paste); onAnalyze(team.paste); }}
                className="group flex-none w-[260px] sm:w-auto snap-start rounded-2xl border border-border bg-surface p-4 text-left transition-[border-color,box-shadow,transform] duration-200 hover:border-text-tertiary/40 hover:shadow-md active:scale-[0.99] cursor-pointer"
                aria-label={`Try ${team.name} sample team`}
              >
                <div className="grid grid-cols-6 gap-1">
                  {team.pokemon.map((species) => (
                    <span key={species} className="flex aspect-square items-center justify-center rounded-lg bg-surface-alt/70">
                      <PopularCardSprite species={species} />
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-text-primary">{team.name}</span>
                  <span aria-hidden="true" className="text-text-tertiary transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-accent">&rarr;</span>
                </div>
                <span className="mt-0.5 block text-xs text-text-tertiary">Pokémon {team.regulation}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Other ways in, grouped instead of scattered */}
      <section aria-labelledby="other-ways" className="mt-12 sm:mt-16">
        <h2 id="other-ways" className="text-xs font-bold uppercase tracking-wider text-text-tertiary">Other ways to start</h2>
        <div className="mt-4 grid items-start gap-6 sm:grid-cols-2 sm:gap-8">
          <QuickShare paste={paste} />
          {extraImports}
        </div>
      </section>

      {/* Spotlight report */}
      {spotlight && (
        <section aria-labelledby="featured-report" className="mt-12 sm:mt-16">
          <h2 id="featured-report" className="mb-4 text-xs font-bold uppercase tracking-wider text-text-tertiary">Featured report</h2>
          <SpotlightCard report={spotlight} />
        </section>
      )}

      {/* Latest public reports */}
      {latestReports.length > 0 && (
        <section aria-labelledby="latest-reports" className="mt-12 sm:mt-16">
          <div className="mb-4 flex items-center justify-between">
            <h2 id="latest-reports" className="text-xs font-bold uppercase tracking-wider text-text-tertiary">Latest public reports</h2>
            <Link href="/explore?sort=newest" className="inline-flex min-h-11 items-center text-sm font-semibold text-text-secondary hover:text-text-primary transition-colors">
              View all &rarr;
            </Link>
          </div>
          <ul className="divide-y divide-border border-y border-border">
            {latestReports.map((report) => (
              <li key={report.id}>
                <Link
                  href={`/s/${report.id}`}
                  className="group flex min-h-14 items-center gap-3 sm:gap-4 py-3 transition-colors hover:bg-surface-alt/50 sm:-mx-3 sm:px-3 sm:rounded-lg"
                >
                  <span className="flex flex-none items-center gap-0.5">
                    {report.species.slice(0, 6).map((sp) => (
                      <PopularCardSprite key={sp} species={sp} />
                    ))}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-text-primary">
                      {report.tournamentName || report.species.slice(0, 3).join(" · ")}
                    </span>
                    <span className="block truncate text-xs text-text-tertiary">
                      {[report.placement, report.tags?.regulation, report.creatorName ? `by ${report.creatorName}` : null].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span aria-hidden="true" className="flex-none text-text-tertiary transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-text-primary">&rarr;</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {steps}
      {about}

      {loadWhatsNew && consentDecided && <WhatsNewModal />}
      </div>
    </>
  );
}
