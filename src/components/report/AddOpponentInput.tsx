"use client";

import { useState, useMemo } from "react";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { Button } from "@/components/ui/Button";
import { parseTeamLink, fetchTeamLink } from "@/lib/utils/team-links";
import { useTranslation } from "@/lib/i18n";
import { ARCHETYPES } from "@/lib/data/tags";

interface AddOpponentInputProps {
  onAdd: (paste: string, label: string) => void;
  /** Below a list of plans the form is a section of its own. */
  followsPlans: boolean;
}

export function AddOpponentInput({ onAdd, followsPlans }: AddOpponentInputProps) {
  const { t } = useTranslation();
  const [label, setLabel] = useState("");
  const [paste, setPaste] = useState("");
  const [isFetching, setIsFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const link = parseTeamLink(paste);
  const isUrl = link !== null;

  const parsedResult = useMemo(() => {
    if (!paste.trim() || isUrl) return null;
    return parseShowdownPaste(paste);
  }, [paste, isUrl]);

  const parsedCount = parsedResult?.pokemon.length ?? 0;

  // Auto-detect label from paste header if user hasn't typed one
  const effectiveLabel = label.trim() || parsedResult?.teamName || "";
  const canAdd = parsedCount > 0 && effectiveLabel.length > 0;

  const handleFetchPaste = async () => {
    if (!isUrl) return;
    setIsFetching(true);
    setFetchError(null);
    try {
      const result = await fetchTeamLink(paste);
      setPaste(result.paste);
      // Always update label to match the newly fetched paste
      if (result.title) {
        setLabel(result.title);
      } else {
        const parsed = parseShowdownPaste(result.paste);
        if (parsed.teamName) setLabel(parsed.teamName);
      }
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : "Failed to fetch the team link");
    } finally {
      setIsFetching(false);
    }
  };

  const handleAdd = () => {
    if (!canAdd) return;
    onAdd(paste.trim(), effectiveLabel);
    setLabel("");
    setPaste("");
    setFetchError(null);
  };

  return (
    <div className={followsPlans ? "mt-6 pt-6 border-t border-border" : undefined}>
      <h3 className="text-base font-semibold text-text-primary mb-3">
        {t.addMatchupPlan}
      </h3>
      <div className="space-y-3">
        <div className="relative">
          <textarea
            value={paste}
            aria-label={t.pasteOpponentPlaceholder}
            onChange={(e) => { setPaste(e.target.value); setFetchError(null); }}
            placeholder={t.pasteOpponentPlaceholder}
            className="block w-full h-36 sm:h-40 p-4 bg-surface border border-border rounded-xl text-sm font-mono text-text-primary placeholder:text-text-tertiary resize-none focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-shadow"
            spellCheck={false}
          />
          {link && (
            <div className="absolute top-2 right-2 px-2 py-1 bg-accent-surface text-accent text-sm font-semibold rounded-lg">
              {link.kind === "pokebin" ? "PokeBin" : "PokéPaste"} URL
            </div>
          )}
        </div>
        {fetchError && (
          <p className="text-sm text-danger px-1">{fetchError}</p>
        )}
        <input
          type="text"
          value={label}
          aria-label={t.opponentLabelPlaceholder}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={parsedResult?.teamName ? `${t.autoDetected}: ${parsedResult.teamName}` : t.opponentLabelPlaceholder}
          className="w-full px-4 py-3 bg-surface border border-border rounded-xl text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-shadow"
        />
        {/* Quick archetype label buttons */}
        {!label.trim() && (
          <div className="flex flex-wrap gap-2 scrollbar-none max-sm:flex-nowrap max-sm:overflow-x-auto">
            {ARCHETYPES.map((arch) => (
              <button
                key={arch}
                type="button"
                onClick={() => setLabel(arch)}
                className="flex-shrink-0 min-h-11 sm:min-h-9 px-3 py-1 text-sm font-semibold rounded-lg bg-surface text-text-secondary border border-border hover:bg-surface-alt hover:text-text-primary transition-colors cursor-pointer"
              >
                {arch}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-text-tertiary">
            {isUrl
              ? t.fetchPokePasteToContinue
              : parsedCount > 0
                ? `${parsedCount} ${t.pokemonDetected}${parsedResult?.teamName ? ` — "${parsedResult.teamName}"` : ""}`
                : t.pasteTeamToContinue}
          </span>
          {isUrl ? (
            <Button onClick={handleFetchPaste} disabled={isFetching} size="md">
              {isFetching ? t.fetching : t.fetchAndAnalyze}
            </Button>
          ) : (
            <Button onClick={handleAdd} disabled={!canAdd} size="md">
              {t.addPlan}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
