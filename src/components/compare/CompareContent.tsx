"use client";

import { Card } from "@/components/ui/Card";
import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { useAuth } from "@clerk/nextjs";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import {
  calculateAllStats,
  calculateChampionsStat,
  convertToChampionsSp,
  CHAMPIONS_MAX_SP_PER_STAT,
  CHAMPIONS_TOTAL_SP,
} from "@/lib/analysis/stat-calculator";
import { getItemStatBoost } from "@/lib/analysis/item-boosts";
import { getDefensiveProfile } from "@/lib/data/type-chart";
import { PokemonSprite } from "@/components/report/PokemonSprite";
import { TypeBadge } from "@/components/report/TypeBadge";
import { PageFooter } from "@/components/layout/PageFooter";
import { parseTeamLink, fetchTeamLink } from "@/lib/utils/team-links";
import type { AnalyzedPokemon } from "@/lib/types/analysis";
import type { PokemonType } from "@/lib/types/pokemon";

interface UserReport {
  id: string;
  species: string[];
  tournamentName?: string;
  creatorName?: string;
  placement?: string;
  teamSummary?: string;
}

function useMyReports() {
  const { isSignedIn } = useAuth();
  const [reports, setReports] = useState<UserReport[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset/loading flag for the fetch this effect starts
    if (!isSignedIn) { setReports([]); return; }
    setLoading(true);
    fetch("/api/user/reports")
      .then((r) => r.ok ? r.json() : Promise.reject())
      .then((d) => setReports(d.reports ?? []))
      .catch(() => setReports([]))
      .finally(() => setLoading(false));
  }, [isSignedIn]);

  return { reports, loading, isSignedIn };
}

function getReportLabel(r: UserReport): string {
  const parts: string[] = [];
  if (r.tournamentName) parts.push(r.tournamentName);
  if (r.creatorName) parts.push(r.creatorName);
  if (r.placement) parts.push(r.placement);
  if (parts.length === 0 && r.species.length > 0) {
    parts.push(r.species.slice(0, 3).join(" / "));
  }
  if (parts.length === 0) parts.push(r.id);
  return parts.join(" — ");
}

function ReportDropdown({
  reports,
  loading,
  onSelect,
  variant,
  disabledId,
}: {
  reports: UserReport[];
  loading: boolean;
  onSelect: (shareId: string) => void;
  variant: "blue" | "orange";
  disabledId?: string | null;
}) {
  const focusClasses = variant === "blue"
    ? "focus:ring-blue-500/40 focus:border-blue-500"
    : "focus:ring-orange-500/40 focus:border-orange-500";

  return (
    <div className="mb-2">
      <select
        className={`w-full min-h-11 px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 ${focusClasses} cursor-pointer`}
        aria-label={`My reports for ${variant === "blue" ? "Team A" : "Team B"}`}
        defaultValue=""
        onChange={(e) => {
          if (e.target.value) onSelect(e.target.value);
          e.target.value = "";
        }}
        disabled={loading || reports.length === 0}
      >
        <option value="" disabled>
          {loading ? "Loading reports..." : reports.length === 0 ? "No reports yet" : "Select from my reports..."}
        </option>
        {reports.map((r) => (
          <option key={r.id} value={r.id} disabled={r.id === disabledId}>
            {getReportLabel(r)}{r.id === disabledId ? " (already selected)" : ""}
          </option>
        ))}
      </select>
    </div>
  );
}

const ALL_TYPES: PokemonType[] = [
  "Normal", "Fire", "Water", "Electric", "Grass", "Ice",
  "Fighting", "Poison", "Ground", "Flying", "Psychic", "Bug",
  "Rock", "Ghost", "Dragon", "Dark", "Steel", "Fairy",
];

interface CompareAnalyzedPokemon extends AnalyzedPokemon {
  /** Resolved display name (mega name if applicable) */
  displaySpecies: string;
  /** Resolved types (mega types if applicable) */
  displayTypes: string[];
  /** Sprite key (mega data key if applicable) */
  spriteSpecies: string;
  /**
   * Resolved ability (mega ability if applicable). A Mega Evolution changes
   * its ability, so this — not `parsed.ability` — is what drives the
   * defensive profile.
   */
  displayAbility: string | null;
}

/**
 * Champions-format detection for a parsed team.
 *
 * The Compare page receives raw pastes without regulation metadata, so we
 * infer the format from the spread shape. Champions (Reg M-A) pastes carry
 * SP values in the EV line — total ≤ 66, no stat > 32 — which is
 * unambiguous vs. Reg G (total up to 508). Applied team-wide so every
 * Pokemon in the same paste is read consistently.
 */
function looksLikeChampionsTeam(pokemon: { evs: import("@/lib/types/pokemon").StatSpread }[]): boolean {
  if (pokemon.length === 0) return false;
  for (const p of pokemon) {
    const stats = ["hp", "atk", "def", "spa", "spd", "spe"] as const;
    const total = stats.reduce((sum, s) => sum + p.evs[s], 0);
    if (total === 0) continue; // uninvested — inconclusive
    if (total > CHAMPIONS_TOTAL_SP) return false;
    if (stats.some((s) => p.evs[s] > CHAMPIONS_MAX_SP_PER_STAT)) return false;
  }
  return true;
}

/**
 * `resolveEffectiveForm`, loaded lazily.
 *
 * VGC-293 moved the Compare page's dex lookups behind
 * `@/lib/utils/effective-form`, but kept importing it statically — and that
 * module's first two lines pull in `@/lib/data/pokemon` and
 * `@/lib/utils/mega-detect`, so the dex tables (`pokemon.ts` +
 * `dex-subset.json` + `mega-pokemon.ts`, 357 KB raw / 81 KB gzipped) stayed in
 * /compare's First Load JS. The route opens with two empty textareas and only
 * needs the dex once a team is actually compared, so the import is dynamic and
 * the tables land in an async chunk instead.
 *
 * The promise is memoised at module scope so every compare shares one chunk,
 * and `CompareContent` warms it as soon as either box has content — the dex is
 * already resolved by the time Compare is pressed, so the click never waits on
 * it, while a visitor who never pastes anything downloads none of it.
 */
type ResolveEffectiveForm = typeof import("@/lib/utils/effective-form").resolveEffectiveForm;

let effectiveFormPromise: Promise<ResolveEffectiveForm> | null = null;

function loadResolveEffectiveForm(): Promise<ResolveEffectiveForm> {
  if (!effectiveFormPromise) {
    effectiveFormPromise = import("@/lib/utils/effective-form").then(
      (m) => m.resolveEffectiveForm,
    );
  }
  return effectiveFormPromise;
}

function analyzePaste(
  paste: string,
  resolveEffectiveForm: ResolveEffectiveForm,
): CompareAnalyzedPokemon[] | null {
  if (!paste.trim()) return null;
  const parsed = parseShowdownPaste(paste);
  if (parsed.pokemon.length === 0) return null;
  const isChampions = looksLikeChampionsTeam(parsed.pokemon);
  return parsed.pokemon.map((p) => {
    // Resolve mega evolution — either already mega or has mega stone. A Mega
    // changes types AND ability AND base stats, so all of them come out of
    // one resolver (VGC-293).
    const { data, displaySpecies, spriteSpecies, displayTypes, displayAbility } =
      resolveEffectiveForm(p);

    let calculatedStats = data
      ? calculateAllStats(data.baseStats, p.ivs, p.evs, p.level, p.nature)
      : { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    if (isChampions && data) {
      const sp = convertToChampionsSp(p.evs, p.explicitSp);
      calculatedStats = {
        hp: calculateChampionsStat("hp", data.baseStats.hp, sp.hp, p.nature),
        atk: calculateChampionsStat("atk", data.baseStats.atk, sp.atk, p.nature),
        def: calculateChampionsStat("def", data.baseStats.def, sp.def, p.nature),
        spa: calculateChampionsStat("spa", data.baseStats.spa, sp.spa, p.nature),
        spd: calculateChampionsStat("spd", data.baseStats.spd, sp.spd, p.nature),
        spe: calculateChampionsStat("spe", data.baseStats.spe, sp.spe, p.nature),
      };
    }
    // Effective ability here too: it is the ability actually in play, which is
    // what Booster Energy checks. Behaviourally identical today (a Mega holds
    // a Mega Stone, not Booster Energy, and no Mega has Protosynthesis or
    // Quark Drive) but it keeps one source of truth for "which ability".
    const itemBoost = getItemStatBoost(p.item, displayAbility, calculatedStats, displaySpecies);
    return { parsed: p, data, calculatedStats, itemBoost, displaySpecies, displayTypes, spriteSpecies, displayAbility };
  });
}

function getTeamWeaknesses(pokemon: CompareAnalyzedPokemon[]) {
  const weakMap: Record<string, number> = {};
  const resistMap: Record<string, number> = {};
  for (const mon of pokemon) {
    const types = mon.displayTypes;
    if (types.length === 0) continue;
    const profile = getDefensiveProfile(types as PokemonType[], mon.displayAbility);
    for (const [t, mult] of Object.entries(profile)) {
      if (mult >= 2) weakMap[t] = (weakMap[t] ?? 0) + 1;
      if (mult <= 0.5) resistMap[t] = (resistMap[t] ?? 0) + 1;
    }
  }
  return { weakMap, resistMap };
}

function PokemonRow({ pokemon, shared }: { pokemon: CompareAnalyzedPokemon[]; shared: Set<string> }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {pokemon.map((mon, i) => {
        const isShared = shared.has(mon.parsed.species.toLowerCase());
        return (
          <div key={i} className={`flex flex-col items-center gap-1 p-2 rounded-xl border-2 ${isShared ? "border-accent bg-accent/5" : "border-border bg-surface"}`}>
            <PokemonSprite species={mon.spriteSpecies} size={48} shiny={mon.parsed.shiny} />
            <span className="text-xs font-bold text-text-primary text-center leading-tight w-full wrap-break-word">{mon.displaySpecies}</span>
            <div className="flex flex-wrap justify-center gap-1">
              {mon.displayTypes.map((t) => (
                <TypeBadge key={t} type={t as PokemonType} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TypeWeaknessGrid({ label, weakMap, resistMap, color }: { label: string; weakMap: Record<string, number>; resistMap: Record<string, number>; color: string }) {
  return (
    <div className="flex-1 min-w-0">
      <h4 className={`text-xs font-bold ${color} mb-2`}>{label}</h4>
      <div className="grid grid-cols-4 gap-x-1 gap-y-2 sm:grid-cols-6 md:grid-cols-4 lg:grid-cols-6">
        {ALL_TYPES.map((t) => {
          const weak = weakMap[t] ?? 0;
          const resist = resistMap[t] ?? 0;
          return (
            <div key={t} className="flex flex-col items-center gap-1">
              <TypeBadge type={t} />
              <div className="flex gap-1 text-xs font-bold">
                {weak > 0 && <span className="text-danger">-{weak}</span>}
                {resist > 0 && <span className="text-success">+{resist}</span>}
                {weak === 0 && resist === 0 && <span className="text-text-tertiary">0</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SpeedComparison({ teamA, teamB }: { teamA: CompareAnalyzedPokemon[]; teamB: CompareAnalyzedPokemon[] }) {
  const effectiveSpeed = (m: CompareAnalyzedPokemon): number => {
    const base = m.calculatedStats.spe;
    return m.itemBoost?.stats.includes("spe")
      ? Math.floor(base * m.itemBoost.multiplier)
      : base;
  };
  const allSpeeds = [
    ...teamA.map((m) => ({ species: m.displaySpecies, speed: effectiveSpeed(m), team: "A" as const })),
    ...teamB.map((m) => ({ species: m.displaySpecies, speed: effectiveSpeed(m), team: "B" as const })),
  ].sort((a, b) => b.speed - a.speed);

  const maxSpeed = allSpeeds[0]?.speed ?? 1;

  return (
    <div className="space-y-2">
      {allSpeeds.map((entry, i) => (
        <div key={`${entry.species}-${entry.team}-${i}`} className="flex items-center gap-2">
          <span className={`text-xs font-bold w-28 sm:w-36 text-right wrap-break-word ${entry.team === "A" ? "text-blue-700 dark:text-blue-300" : "text-orange-700 dark:text-orange-300"}`}>
            {entry.species}
          </span>
          <div className="flex-1 h-4 bg-surface-alt rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${entry.team === "A" ? "bg-blue-500/70" : "bg-orange-500/70"}`}
              style={{ width: `${(entry.speed / maxSpeed) * 100}%` }}
            />
          </div>
          <span className="text-xs font-bold text-text-secondary w-8">{entry.speed}</span>
        </div>
      ))}
    </div>
  );
}

/** Extract share ID from a VGC Team Report URL like /s/AbCdEfGh or full URL */
function extractShareId(input: string): string | null {
  const trimmed = input.trim();
  const match = trimmed.match(/\/s\/([a-zA-Z0-9]{6,12})/);
  return match?.[1] ?? null;
}

function isUrl(input: string): boolean {
  return !!parseTeamLink(input) || !!extractShareId(input);
}

export function CompareContent() {
  const [pasteA, setPasteA] = useState("");
  const [pasteB, setPasteB] = useState("");
  const [compared, setCompared] = useState(false);
  /** Counts the changes to either team, so that a comparison that started before one is dropped. */
  const edits = useRef(0);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [selectedIdA, setSelectedIdA] = useState<string | null>(null);
  const [selectedIdB, setSelectedIdB] = useState<string | null>(null);
  const { reports, loading: reportsLoading, isSignedIn } = useMyReports();
  const [resolveForm, setResolveForm] = useState<ResolveEffectiveForm | null>(null);

  // Warm the lazy dex chunk on the first sign the user intends to compare —
  // any content in either box, typed, pasted or loaded from a saved report.
  // That is always many seconds before the Compare click, so the click itself
  // never waits on the import, and a visitor who only looks at the page never
  // downloads the dex at all. Stored in state (not just the module promise) so
  // the memos below re-run when it lands.
  const dexWanted = pasteA.length > 0 || pasteB.length > 0;
  useEffect(() => {
    if (!dexWanted) return;
    let cancelled = false;
    void loadResolveEffectiveForm().then((fn) => {
      if (!cancelled) setResolveForm(() => fn);
    });
    return () => {
      cancelled = true;
    };
  }, [dexWanted]);

  /** Guarantee the resolver is in state before `compared` flips to true. */
  const ensureResolveForm = useCallback(async (): Promise<ResolveEffectiveForm> => {
    const fn = await loadResolveEffectiveForm();
    setResolveForm(() => fn);
    return fn;
  }, []);

  const handleSelectReport = useCallback(async (shareId: string, setter: (v: string) => void, setSelectedId: (id: string) => void) => {
    setFetchError(null);
    setFetching(true);
    try {
      const res = await fetch(`/api/share/${shareId}`);
      if (!res.ok) throw new Error("Failed to load report");
      const data = await res.json();
      if (!data.paste) throw new Error("Report has no team data");
      edits.current++;
      setter(data.paste);
      setSelectedId(shareId);
      setCompared(false);
    } catch (e) {
      setFetchError(e instanceof Error ? e.message : "Failed to load report");
    } finally {
      setFetching(false);
    }
  }, []);

  const teamA = useMemo<CompareAnalyzedPokemon[] | null>(() => compared && resolveForm ? analyzePaste(pasteA, resolveForm) : null, [pasteA, compared, resolveForm]);
  const teamB = useMemo<CompareAnalyzedPokemon[] | null>(() => compared && resolveForm ? analyzePaste(pasteB, resolveForm) : null, [pasteB, compared, resolveForm]);

  const sharedSpecies = useMemo(() => {
    if (!teamA || !teamB) return new Set<string>();
    const speciesA = new Set(teamA.map((m) => m.parsed.species.toLowerCase()));
    return new Set([...speciesA].filter((s) => teamB.some((m) => m.parsed.species.toLowerCase() === s)));
  }, [teamA, teamB]);

  const weakA = useMemo(() => teamA ? getTeamWeaknesses(teamA) : null, [teamA]);
  const weakB = useMemo(() => teamB ? getTeamWeaknesses(teamB) : null, [teamB]);

  /** Resolve a paste input — if it's a PokePaste, PokeBin or share URL, fetch it; otherwise return as-is */
  async function resolvePaste(input: string): Promise<string> {
    const trimmed = input.trim();

    // PokePaste or PokeBin URL
    if (parseTeamLink(trimmed)) {
      const result = await fetchTeamLink(trimmed);
      return result.paste;
    }

    // Share URL (/s/ID)
    const shareId = extractShareId(trimmed);
    if (shareId) {
      const res = await fetch(`/api/share/${shareId}`);
      if (!res.ok) throw new Error("Failed to load shared report");
      const data = await res.json();
      if (!data.paste) throw new Error("Shared report has no team data");
      return data.paste;
    }

    return trimmed;
  }

  const handleCompare = async () => {
    setFetchError(null);
    setFetching(isUrl(pasteA) || isUrl(pasteB));
    const started = edits.current;
    try {
      const [resolvedA, resolvedB, resolve] = await Promise.all([
        resolvePaste(pasteA),
        resolvePaste(pasteB),
        ensureResolveForm(),
      ]);
      if (started !== edits.current) return;
      // The parser takes any line of text as a Pokémon, so ask the dex if it knows one of them.
      const readable = (paste: string) => analyzePaste(paste, resolve)?.some((mon) => mon.data);
      const unreadable = !readable(resolvedA) ? "Team A" : !readable(resolvedB) ? "Team B" : null;
      if (unreadable) {
        setFetchError(`${unreadable} has no Pokémon we can read. Paste a Showdown export or a team link.`);
        return;
      }
      setPasteA(resolvedA);
      setPasteB(resolvedB);
      setCompared(true);
    } catch (e) {
      if (started !== edits.current) return;
      setFetchError(e instanceof Error ? e.message : "Failed to fetch team data");
    } finally {
      setFetching(false);
    }
  };

  const handleReset = () => {
    setCompared(false);
    setFetchError(null);
    setPasteA("");
    setPasteB("");
    setSelectedIdA(null);
    setSelectedIdB(null);
  };

  return (
    <div className="min-h-screen bg-background text-text-primary">
      <main className="page-container py-8 sm:py-12 pb-8 sm:pb-12">
        {/* Hero */}
        <div className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Compare <span className="text-accent">teams</span>
          </h1>
          <p className="max-w-prose text-base text-text-secondary mt-2">Paste two teams, or links to them, to compare type coverage, speed tiers and shared Pokémon.</p>
        </div>

        {!compared || !teamA || !teamB ? (
          /* Input mode */
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="compare-team-a" className="text-sm font-semibold text-blue-700 dark:text-blue-300 mb-2 block">Team A</label>
                {isSignedIn && (
                  <ReportDropdown
                    reports={reports}
                    loading={reportsLoading}
                    onSelect={(id) => handleSelectReport(id, setPasteA, setSelectedIdA)}
                    variant="blue"
                    disabledId={selectedIdB}
                  />
                )}
                <textarea
                  id="compare-team-a"
                  value={pasteA}
                  onChange={(e) => { edits.current++; setPasteA(e.target.value); setSelectedIdA(null); setCompared(false); setFetchError(null); }}
                  placeholder={"Incineroar @ Sitrus Berry\nAbility: Intimidate\nEVs: 252 HP / 4 Atk / 252 Spe\n- Fake Out\n...\n\nOr paste a URL:\nhttps://pokepast.es/abc123"}
                  className="w-full h-48 p-4 bg-surface border border-border rounded-xl text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 resize-y font-[family-name:var(--font-mono)]"
                  spellCheck={false}
                />
              </div>
              <div>
                <label htmlFor="compare-team-b" className="text-sm font-semibold text-orange-700 dark:text-orange-300 mb-2 block">Team B</label>
                {isSignedIn && (
                  <ReportDropdown
                    reports={reports}
                    loading={reportsLoading}
                    onSelect={(id) => handleSelectReport(id, setPasteB, setSelectedIdB)}
                    variant="orange"
                    disabledId={selectedIdA}
                  />
                )}
                <textarea
                  id="compare-team-b"
                  value={pasteB}
                  onChange={(e) => { edits.current++; setPasteB(e.target.value); setSelectedIdB(null); setCompared(false); setFetchError(null); }}
                  placeholder={"Flutter Mane @ Choice Specs\nAbility: Protosynthesis\nEVs: 252 SpA / 252 Spe\n- Moonblast\n...\n\nOr paste a URL:\nhttps://pokepast.es/xyz789"}
                  className="w-full h-48 p-4 bg-surface border border-border rounded-xl text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500 resize-y font-[family-name:var(--font-mono)]"
                  spellCheck={false}
                />
              </div>
            </div>
            {fetchError && (
              <p role="alert" className="text-sm text-danger font-semibold">{fetchError}</p>
            )}
            <div className="flex">
              <button
                onClick={handleCompare}
                disabled={!pasteA.trim() || !pasteB.trim() || fetching}
                className={buttonClass()}
              >
                {fetching ? (
                  <span className="flex items-center gap-2">
                    <span className="w-3.5 h-3.5 border-2 border-current/30 border-t-current rounded-full animate-spin" aria-hidden="true" />
                    Fetching...
                  </span>
                ) : (
                  "Compare teams"
                )}
              </button>
            </div>
          </div>
        ) : (
          /* Results */
          <div className="space-y-8 animate-fade-in">
            <div className="flex justify-end">
              <Button variant="secondary" onClick={handleReset}>
                New comparison
              </Button>
            </div>

            {/* Pokemon grids */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-base font-semibold text-blue-700 dark:text-blue-300 mb-3">Team A</h3>
                <PokemonRow pokemon={teamA} shared={sharedSpecies} />
              </div>
              <div>
                <h3 className="text-base font-semibold text-orange-700 dark:text-orange-300 mb-3">Team B</h3>
                <PokemonRow pokemon={teamB} shared={sharedSpecies} />
              </div>
            </div>

            {/* Shared Pokemon */}
            {sharedSpecies.size > 0 && (
              <div className="bg-accent/5 border border-accent/20 rounded-xl p-4">
                <h3 className="text-base font-semibold text-accent mb-2">
                  Shared Pokémon ({sharedSpecies.size})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {[...sharedSpecies].map((s) => (
                    <span key={s} className="text-xs font-semibold text-accent bg-accent/10 px-3 py-1 rounded-lg capitalize">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Type coverage comparison */}
            <div>
              <h3 className="text-base font-semibold text-text-primary mb-4">Defensive type coverage</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {weakA && <TypeWeaknessGrid label="Team A" weakMap={weakA.weakMap} resistMap={weakA.resistMap} color="text-blue-700 dark:text-blue-300" />}
                {weakB && <TypeWeaknessGrid label="Team B" weakMap={weakB.weakMap} resistMap={weakB.resistMap} color="text-orange-700 dark:text-orange-300" />}
              </div>
            </div>

            {/* Speed tiers */}
            <div>
              <h3 className="text-base font-semibold text-text-primary mb-4">Speed tiers</h3>
              <Card>
                <div className="flex items-center gap-4 mb-4">
                  <span className="flex items-center gap-2 text-xs font-bold">
                    <span className="w-3 h-3 rounded-lg bg-blue-500/70" /> Team A
                  </span>
                  <span className="flex items-center gap-2 text-xs font-bold">
                    <span className="w-3 h-3 rounded-lg bg-orange-500/70" /> Team B
                  </span>
                </div>
                <SpeedComparison teamA={teamA} teamB={teamB} />
              </Card>
            </div>
          </div>
        )}
      </main>

      <PageFooter />
    </div>
  );
}
