"use client";

import { useEffect, useRef, useState } from "react";
import type { ParsedPokemon } from "@/lib/types/pokemon";
import { CheckIcon, CopyIcon, WarningTriangleIcon } from "@/components/ui/icons";
import { useIsPrintMode } from "@/components/ui/print-context";
import { useTranslation } from "@/lib/i18n";
import { applyPrivateFieldRedaction } from "@/lib/sharing/redact-paste";
import { teamToShowdown } from "@/lib/utils/export-paste";

type CopyStatus = "idle" | "copied" | "error";

/**
 * Copies the team as a Showdown import paste. For viewers the server has already
 * stripped the hidden fields, but the parser back-fills defaults for them
 * ("Serious" nature), so `redactedFields` drops those made-up lines again.
 */
export function CopyShowdownButton({ pokemon, redactedFields }: { pokemon: ParsedPokemon[]; redactedFields?: string[] }) {
  const { t } = useTranslation();
  const isPrint = useIsPrintMode();
  const [status, setStatus] = useState<CopyStatus>("idle");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  if (isPrint || pokemon.length === 0) return null;

  const handleCopy = async () => {
    clearTimeout(resetTimer.current);
    const { data } = applyPrivateFieldRedaction({
      paste: teamToShowdown(pokemon),
      privateFields: redactedFields,
    });
    try {
      // Also throws when navigator.clipboard is missing (non-HTTPS, old browsers).
      await navigator.clipboard.writeText(data.paste as string);
      setStatus("copied");
      clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(() => setStatus("idle"), 2000);
    } catch {
      // Stays until the next attempt so the reader has time to act on it.
      setStatus("error");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 print:hidden">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={t.copyForShowdown}
        className="inline-flex min-h-11 min-w-11 items-center gap-2 px-3 py-2 bg-surface border-2 border-border rounded-lg text-sm font-bold text-text-primary hover:bg-surface-alt hover:border-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent transition-colors cursor-pointer"
      >
        <CopyIcon className="w-4 h-4 shrink-0" />
        {t.copyForShowdown}
      </button>
      {/* Always mounted: a live region added together with its text is not announced. */}
      <span
        aria-live="polite"
        className={`inline-flex items-center gap-1.5 text-sm font-semibold ${status === "error" ? "text-danger" : "text-text-primary"}`}
      >
        {status === "copied" && <><CheckIcon className="w-4 h-4 shrink-0 text-success" />{t.copyForShowdownCopied}</>}
        {status === "error" && <><WarningTriangleIcon className="w-4 h-4 shrink-0" />{t.copyForShowdownFailed}</>}
      </span>
    </div>
  );
}
