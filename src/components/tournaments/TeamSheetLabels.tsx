"use client";

import { useTranslation } from "@/lib/i18n";

/** Only these labels need the reader's language. The rosters stay on the server. */
export function TeamSheetIntro() {
  const { t } = useTranslation();
  return <p className="mb-4 mt-1 text-sm text-text-secondary">{t.openTeamSheetsIntro}</p>;
}

export function TeamSheetLabel({ player }: { player: string }) {
  const { t } = useTranslation();
  return <span>{t.openTeamSheetDetails}<span className="sr-only"> ({player})</span></span>;
}
