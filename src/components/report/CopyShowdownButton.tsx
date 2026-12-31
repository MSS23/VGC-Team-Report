"use client";

import type { ParsedPokemon } from "@/lib/types/pokemon";
import { Button } from "@/components/ui/Button";
import { CheckIcon, CopyIcon, WarningTriangleIcon } from "@/components/ui/icons";
import { useIsPrintMode } from "@/components/ui/print-context";
import { useCopy } from "@/hooks/useCopy";
import { useTranslation } from "@/lib/i18n";
import { applyPrivateFieldRedaction } from "@/lib/sharing/redact-paste";
import { teamToShowdown } from "@/lib/utils/export-paste";

/**
 * Copies the team as a Showdown import paste. For viewers the server has already
 * stripped the hidden fields; `redactedFields` makes sure none comes back.
 */
export function CopyShowdownButton({ pokemon, redactedFields }: { pokemon: ParsedPokemon[]; redactedFields?: string[] }) {
  const { t } = useTranslation();
  const isPrint = useIsPrintMode();
  const { status, copy } = useCopy();

  if (isPrint || pokemon.length === 0) return null;

  const handleCopy = () => {
    const { data } = applyPrivateFieldRedaction({
      paste: teamToShowdown(pokemon),
      privateFields: redactedFields,
    });
    void copy(data.paste as string);
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 print:hidden">
      <Button variant="secondary" onClick={handleCopy} aria-label={t.copyForShowdown}>
        <CopyIcon className="w-4 h-4 shrink-0" />
        {t.copyForShowdown}
      </Button>
      {/* Always mounted: a live region added together with its text is not announced. */}
      <span
        aria-live="polite"
        className={`inline-flex items-center gap-2 text-sm font-semibold ${status === "error" ? "text-danger" : "text-text-primary"}`}
      >
        {status === "copied" && <><CheckIcon className="w-4 h-4 shrink-0 text-success" />{t.copyForShowdownCopied}</>}
        {status === "error" && <><WarningTriangleIcon className="w-4 h-4 shrink-0" />{t.copyFailed}</>}
      </span>
    </div>
  );
}
